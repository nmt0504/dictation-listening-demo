import type { TranscriptLine } from '../data/lessonData';

// ---------- normalisation ----------

export function normalizeWord(value: string): string {
  return String(value || '')
    .replace(/[‘’`]/g, "'")
    .replace(/[“”]/g, '"')
    .replace(/^[.,!?;:"()]+|[.,!?;:"()]+$/g, '')
    .replace(/-/g, ' ')
    .replace(/\bo\s+clock\b/gi, "o'clock")
    .replace(/\s+/g, ' ')
    .trim()
    .toLowerCase();
}

interface Token {
  raw: string;
  clean: string;
}

function tokenize(value: string): Token[] {
  const s = String(value || '')
    .replace(/[‘’`]/g, "'")
    .replace(/[“”]/g, '"')
    .replace(/-/g, ' ')
    .replace(/\bo\s+clock\b/gi, "o'clock")
    .trim();
  if (!s) return [];
  const out: Token[] = [];
  for (const raw of s.split(/\s+/)) {
    const clean = raw.replace(/^[.,!?;:"()]+|[.,!?;:"()]+$/g, '').toLowerCase();
    if (clean.length > 0) out.push({ raw, clean });
  }
  return out;
}

// ---------- full-sentence diff (LCS) ----------

export type DiffToken =
  | { type: 'correct'; text: string }
  | { type: 'missing'; target: string }
  | { type: 'extra'; user: string }
  | { type: 'wrong'; expected: string; user: string };

export interface DiffResult {
  aligned: DiffToken[];
  correctCount: number;
  totalTarget: number;
  accuracy: number;
  missingCount: number;
  wrongCount: number;
  extraCount: number;
}

export function diffWords(userInput: string, target: string): DiffResult {
  const t = tokenize(target);
  const u = tokenize(userInput);
  const n = t.length;
  const m = u.length;
  const dp = Array.from({ length: n + 1 }, () => Array<number>(m + 1).fill(0));
  for (let i = n - 1; i >= 0; i--)
    for (let j = m - 1; j >= 0; j--)
      dp[i][j] = t[i].clean === u[j].clean ? 1 + dp[i + 1][j + 1] : Math.max(dp[i + 1][j], dp[i][j + 1]);

  const raw: DiffToken[] = [];
  let i = 0;
  let j = 0;
  while (i < n && j < m) {
    if (t[i].clean === u[j].clean) {
      raw.push({ type: 'correct', text: t[i].raw });
      i++;
      j++;
    } else if (dp[i + 1][j] >= dp[i][j + 1]) {
      raw.push({ type: 'missing', target: t[i].raw });
      i++;
    } else {
      raw.push({ type: 'extra', user: u[j].raw });
      j++;
    }
  }
  for (; i < n; i++) raw.push({ type: 'missing', target: t[i].raw });
  for (; j < m; j++) raw.push({ type: 'extra', user: u[j].raw });

  // merge adjacent missing+extra pairs into "wrong"
  const aligned: DiffToken[] = [];
  for (let k = 0; k < raw.length; k++) {
    const a = raw[k];
    const b = raw[k + 1];
    if (a.type === 'missing' && b && b.type === 'extra') {
      aligned.push({ type: 'wrong', expected: a.target, user: b.user });
      k++;
    } else if (a.type === 'extra' && b && b.type === 'missing') {
      aligned.push({ type: 'wrong', expected: b.target, user: a.user });
      k++;
    } else aligned.push(a);
  }

  const correctCount = aligned.filter((x) => x.type === 'correct').length;
  return {
    aligned,
    correctCount,
    totalTarget: n,
    accuracy: m === 0 ? 0 : Math.round((correctCount / Math.max(n, m, 1)) * 100),
    missingCount: aligned.filter((x) => x.type === 'missing').length,
    wrongCount: aligned.filter((x) => x.type === 'wrong').length,
    extraCount: aligned.filter((x) => x.type === 'extra').length,
  };
}

// ---------- cloze (missing words) ----------

export function firstLetterHint(word: string): string {
  return word ? word.charAt(0) + word.slice(1).replace(/[A-Za-z0-9]/g, '_') : '';
}

export type ClozePart =
  | { kind: 'text'; text: string }
  | {
      kind: 'blank';
      blankIndex: number;
      prefix: string;
      expectedWord: string;
      suffix: string;
      firstLetterHint: string;
    };

export function buildCloze(line: TranscriptLine): ClozePart[] {
  const words = line.text.trim().split(/\s+/);
  const blanks = new Set(line.clozeWordIndices.filter((i) => i >= 0 && i < words.length));
  if (blanks.size === 0 && words.length > 0) blanks.add(words.length - 1);
  const parts: ClozePart[] = [];
  let b = 0;
  words.forEach((w, idx) => {
    if (!blanks.has(idx)) {
      parts.push({ kind: 'text', text: w });
      return;
    }
    const mt = w.match(/^([.,!?;:"()]*)(.+?)([.,!?;:"()]*)$/);
    const prefix = mt ? mt[1] : '';
    const core = mt ? mt[2] : w;
    const suffix = mt ? mt[3] : '';
    parts.push({ kind: 'blank', blankIndex: b, prefix, expectedWord: core, suffix, firstLetterHint: firstLetterHint(core) });
    b++;
  });
  return parts;
}

export interface ClozeResult {
  items: { blankIndex: number; expectedWord: string; userWord: string; isCorrect: boolean }[];
  correctCount: number;
  totalBlanks: number;
  accuracy: number;
}

export function checkCloze(parts: ClozePart[], inputs: string[]): ClozeResult {
  const items = parts
    .filter((p): p is Extract<ClozePart, { kind: 'blank' }> => p.kind === 'blank')
    .map((p) => {
      const userWord = inputs[p.blankIndex] ?? '';
      return {
        blankIndex: p.blankIndex,
        expectedWord: p.expectedWord,
        userWord,
        isCorrect: normalizeWord(userWord) === normalizeWord(p.expectedWord),
      };
    });
  const correctCount = items.filter((x) => x.isCorrect).length;
  const totalBlanks = items.length;
  return { items, correctCount, totalBlanks, accuracy: totalBlanks > 0 ? Math.round((correctCount / totalBlanks) * 100) : 0 };
}

// ---------- progressive ----------

export function splitProgressive(line: TranscriptLine): { before: string; phrase: string; after: string } {
  const text = line.text;
  const phrase = line.progressivePhrase;
  const idx = text.toLowerCase().indexOf(phrase.toLowerCase());
  if (idx === -1) return { before: '', phrase: text, after: '' };
  return { before: text.slice(0, idx), phrase: text.slice(idx, idx + phrase.length), after: text.slice(idx + phrase.length) };
}

// ---------- misc ----------

export function formatTime(sec: number): string {
  if (!sec || !Number.isFinite(sec)) return '0:00';
  const m = Math.floor(sec / 60);
  const s = Math.floor(sec % 60);
  return `${m}:${s < 10 ? '0' : ''}${s}`;
}

export function escapeHtml(value: unknown): string {
  return String(value).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
}
