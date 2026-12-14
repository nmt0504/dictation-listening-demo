import { lessonData as d, type CriterionKey, type DictationMode } from '../data/lessonData';

export type Checks = Record<CriterionKey, boolean>;

export interface DictationSentenceProgress {
  missingDone: boolean;
  missingBestAccuracy: number;
  fullDone: boolean;
  fullBestAccuracy: number;
  progressiveDone: boolean;
  progressiveBestAccuracy: number;
}

export interface Progress {
  version: 1;
  updatedAt: number;
  audio: { playbackRate: number };
  listening: {
    heardOnce: boolean;
    completedKeywords: boolean;
    completedQuiz: boolean;
    bestScore: number;
    bestTask1Score: number;
    bestTask2Score: number;
    totalPossible: number;
  };
  dictation: {
    mode: DictationMode;
    replayLimit: number;
    progressiveUnlockedUpTo: number;
    sentences: Record<string, DictationSentenceProgress>;
  };
  shadowing: { sentences: Record<string, { completed: boolean; checks: Checks }> };
}

const STORAGE_KEY = `anna_unit2_lab_progress_v1_${d.lessonId}`;

export function emptyChecks(): Checks {
  return { pronunciation: false, wordStress: false, rhythm: false, intonation: false, linking: false };
}

export function defaultProgress(): Progress {
  const dict: Progress['dictation']['sentences'] = {};
  const shadow: Progress['shadowing']['sentences'] = {};
  d.transcript.forEach((line) => {
    dict[line.id] = {
      missingDone: false,
      missingBestAccuracy: 0,
      fullDone: false,
      fullBestAccuracy: 0,
      progressiveDone: false,
      progressiveBestAccuracy: 0,
    };
    shadow[line.id] = { completed: false, checks: emptyChecks() };
  });
  return {
    version: 1,
    updatedAt: Date.now(),
    audio: { playbackRate: 1 },
    listening: {
      heardOnce: false,
      completedKeywords: false,
      completedQuiz: false,
      bestScore: 0,
      bestTask1Score: 0,
      bestTask2Score: 0,
      totalPossible: d.task1.length + 1,
    },
    dictation: {
      mode: d.dictationSettings.defaultMode,
      replayLimit: d.dictationSettings.defaultReplayLimit,
      progressiveUnlockedUpTo: 0,
      sentences: dict,
    },
    shadowing: { sentences: shadow },
  };
}

export function loadProgress(): Progress {
  const def = defaultProgress();
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) return def;
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const p: any = JSON.parse(raw);
    if (!p || p.version !== 1) return def;
    const mode = p.dictation?.mode;
    const out: Progress = {
      ...def,
      updatedAt: typeof p.updatedAt === 'number' ? p.updatedAt : def.updatedAt,
      audio: {
        playbackRate:
          typeof p.audio?.playbackRate === 'number' && d.audio.playbackRates.includes(p.audio.playbackRate)
            ? p.audio.playbackRate
            : 1,
      },
      listening: { ...def.listening, ...(p.listening ?? {}), totalPossible: d.task1.length + 1 },
      dictation: {
        ...def.dictation,
        mode: mode === 'missing' || mode === 'full' || mode === 'progressive' ? mode : def.dictation.mode,
        replayLimit: typeof p.dictation?.replayLimit === 'number' ? p.dictation.replayLimit : def.dictation.replayLimit,
        progressiveUnlockedUpTo:
          typeof p.dictation?.progressiveUnlockedUpTo === 'number'
            ? Math.max(0, Math.min(d.transcript.length - 1, p.dictation.progressiveUnlockedUpTo))
            : 0,
        sentences: { ...def.dictation.sentences },
      },
      shadowing: { sentences: { ...def.shadowing.sentences } },
    };
    if (p.dictation?.sentences)
      d.transcript.forEach((line) => {
        const s = p.dictation?.sentences?.[line.id];
        if (s) out.dictation.sentences[line.id] = { ...def.dictation.sentences[line.id], ...s };
      });
    if (p.shadowing?.sentences)
      d.transcript.forEach((line) => {
        const s = p.shadowing?.sentences?.[line.id];
        if (s) out.shadowing.sentences[line.id] = { completed: !!s.completed, checks: { ...emptyChecks(), ...(s.checks ?? {}) } };
      });
    return out;
  } catch {
    return def;
  }
}

export function saveProgress(p: Progress): void {
  try {
    p.updatedAt = Date.now();
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(p));
  } catch {
    /* ignore quota / private mode */
  }
}

export function resetProgress(): Progress {
  const def = defaultProgress();
  try {
    window.localStorage.removeItem(STORAGE_KEY);
  } catch {
    /* ignore */
  }
  return def;
}

export function computeSummary(p: Progress) {
  const total = d.transcript.length;
  let listeningSteps = 0;
  if (p.listening.completedKeywords) listeningSteps += 1;
  if (p.listening.heardOnce) listeningSteps += 1;
  if (p.listening.completedQuiz) listeningSteps += 1;
  const listeningPct = Math.round((listeningSteps / 3) * 100);

  let any = 0;
  let missing = 0;
  let full = 0;
  let progressive = 0;
  const accs: number[] = [];
  d.transcript.forEach((line) => {
    const s = p.dictation.sentences[line.id];
    if (!s) return;
    if (s.missingDone) {
      missing += 1;
      accs.push(s.missingBestAccuracy);
    }
    if (s.fullDone) {
      full += 1;
      accs.push(s.fullBestAccuracy);
    }
    if (s.progressiveDone) {
      progressive += 1;
      accs.push(s.progressiveBestAccuracy);
    }
    if (s.missingDone || s.fullDone || s.progressiveDone) any += 1;
  });
  const avgAcc = accs.length > 0 ? Math.round(accs.reduce((a, b) => a + b, 0) / accs.length) : 0;

  let shadowDone = 0;
  const counts: Record<CriterionKey, number> = { pronunciation: 0, wordStress: 0, rhythm: 0, intonation: 0, linking: 0 };
  d.transcript.forEach((line) => {
    const s = p.shadowing.sentences[line.id];
    if (!s) return;
    if (s.completed) shadowDone += 1;
    d.shadowingChecklist.forEach((c) => {
      if (s.checks[c.key]) counts[c.key] += 1;
    });
  });
  const criteria = d.shadowingChecklist.map((c) => ({
    key: c.key,
    label: c.label,
    vi: c.vi,
    count: counts[c.key],
    pct: total > 0 ? Math.round((counts[c.key] / total) * 100) : 0,
  }));
  const dictPct = total > 0 ? (any / total) * 100 : 0;
  const shadowPct = total > 0 ? (shadowDone / total) * 100 : 0;

  return {
    totalSentences: total,
    listeningPct,
    listeningStepsDone: listeningSteps,
    listeningStepsTotal: 3,
    bestQuizScore: p.listening.bestScore,
    totalQuizPossible: p.listening.totalPossible,
    dictationAnyCompleted: any,
    dictationMissingCompleted: missing,
    dictationFullCompleted: full,
    dictationProgressiveCompleted: progressive,
    dictationAvgAccuracy: avgAcc,
    shadowingCompleted: shadowDone,
    shadowingCriteriaCounts: criteria,
    overallCompletionPct: Math.round((listeningPct + dictPct + shadowPct) / 3),
  };
}
