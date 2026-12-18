// ---------- transcript units (words / glossary phrases) ----------

export interface TextUnit {
  /** 'gap' = spaces / punctuation between words. */
  kind: 'word' | 'gap';
  text: string;
  /** Glossary key (lowercase, words joined by one space). */
  key: string;
  /** The individual words of this unit (more than one for a phrase). */
  words: string[];
}

const WORD_RE = /[A-Za-z]+(?:['’-][A-Za-z]+)*/g;

export function glossaryKey(word: string): string {
  return word.replace(/’/g, "'").toLowerCase();
}

/**
 * Splits a sentence into clickable units. Consecutive words separated only by
 * whitespace are grouped when they form a glossary phrase (longest match wins).
 */
export function splitUnits(text: string, glossary: Record<string, unknown>): TextUnit[] {
  // Tokens strictly alternate word / non-word, since adjacent words always have a gap.
  const toks: { text: string; isWord: boolean }[] = [];
  let last = 0;
  for (const m of text.matchAll(WORD_RE)) {
    const at = m.index ?? 0;
    if (at > last) toks.push({ text: text.slice(last, at), isWord: false });
    toks.push({ text: m[0], isWord: true });
    last = at + m[0].length;
  }
  if (last < text.length) toks.push({ text: text.slice(last), isWord: false });

  const maxWords = Math.max(1, ...Object.keys(glossary).map((k) => k.split(' ').length));
  const out: TextUnit[] = [];
  let i = 0;
  while (i < toks.length) {
    const t = toks[i];
    if (!t.isWord) {
      out.push({ kind: 'gap', text: t.text, key: '', words: [] });
      i += 1;
      continue;
    }
    let unit: TextUnit | null = null;
    for (let n = maxWords; n >= 2 && !unit; n--) {
      const end = i + 2 * (n - 1);
      if (end >= toks.length) continue;
      const slice = toks.slice(i, end + 1);
      const gapsOk = slice.every((x, j) => (j % 2 === 0 ? x.isWord : /^\s+$/.test(x.text)));
      if (!gapsOk) continue;
      const words = slice.filter((_, j) => j % 2 === 0).map((x) => x.text);
      const key = words.map(glossaryKey).join(' ');
      if (key in glossary) unit = { kind: 'word', text: slice.map((x) => x.text).join(''), key, words };
    }
    unit ??= { kind: 'word', text: t.text, key: glossaryKey(t.text), words: [t.text] };
    out.push(unit);
    i += unit.words.length * 2 - 1;
  }
  return out;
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
