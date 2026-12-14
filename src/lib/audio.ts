import { lessonData as d, type Track, type TranscriptLine } from '../data/lessonData';

/** Sentences missing a valid start/end timestamp for either track. */
export function findMissingTimestamps(lines: TranscriptLine[] = d.transcript) {
  const out: { sentenceIndex: number; lineId: string; missingTracks: Track[] }[] = [];
  lines.forEach((line, idx) => {
    const missing: Track[] = [];
    const okN =
      Number.isFinite(line.normalStart) && Number.isFinite(line.normalEnd) && line.normalEnd > line.normalStart;
    const okS = Number.isFinite(line.slowStart) && Number.isFinite(line.slowEnd) && line.slowEnd > line.slowStart;
    if (!okN) missing.push('normal');
    if (!okS) missing.push('slow');
    if (missing.length > 0) out.push({ sentenceIndex: idx, lineId: line.id, missingTracks: missing });
  });
  return out;
}

export function getSegment(line: TranscriptLine, track: Track): { start: number; end: number } | null {
  const start = track === 'slow' ? line.slowStart : line.normalStart;
  const end = track === 'slow' ? line.slowEnd : line.normalEnd;
  return Number.isFinite(start) && Number.isFinite(end) && end > start ? { start, end } : null;
}

export function supportsPlaybackRate(): boolean {
  try {
    return typeof new Audio().playbackRate === 'number';
  } catch {
    return false;
  }
}

export function applyRate(el: HTMLAudioElement, rate: number): void {
  if (!supportsPlaybackRate()) return;
  try {
    el.playbackRate = rate;
  } catch {
    /* ignore */
  }
}

export function displayName(src: string): string {
  if (src === d.audio.normal) return d.audio.displayNames.normal;
  if (src === d.audio.slow) return d.audio.displayNames.slow;
  const parts = src.split('/');
  return parts[parts.length - 1] || src;
}

export function trackSrc(track: Track): string {
  return d.audio[track];
}

// ---------- segment player: plays [start, end) of a file ----------

export interface SegmentPlayer {
  el: HTMLAudioElement;
  loadedSrc: string;
  segStart: number;
  segEnd: number;
  pendingMetaHandler: (() => void) | null;
  onEndCb: (() => void) | null;
  onErrorCb: ((name: string) => void) | null;
  onTimeCb: ((t: number, start: number, end: number) => void) | null;
}

export function createSegmentPlayer(): SegmentPlayer {
  const el = new Audio();
  el.preload = 'metadata';
  const p: SegmentPlayer = {
    el,
    loadedSrc: '',
    segStart: 0,
    segEnd: Infinity,
    pendingMetaHandler: null,
    onEndCb: null,
    onErrorCb: null,
    onTimeCb: null,
  };
  el.addEventListener('timeupdate', () => {
    if (!el.paused && el.currentTime >= p.segEnd) {
      el.pause();
      el.currentTime = p.segStart;
      p.onEndCb?.();
    } else {
      p.onTimeCb?.(el.currentTime, p.segStart, p.segEnd);
    }
  });
  el.addEventListener('ended', () => p.onEndCb?.());
  el.addEventListener('error', () => {
    const src = p.loadedSrc;
    p.loadedSrc = '';
    if (p.pendingMetaHandler) {
      el.removeEventListener('loadedmetadata', p.pendingMetaHandler);
      p.pendingMetaHandler = null;
    }
    if (src) p.onErrorCb?.(displayName(src));
  });
  return p;
}

export function playSegment(
  p: SegmentPlayer,
  src: string,
  start: number,
  end: number,
  resume: boolean,
  rate: number,
  onStarted: () => void,
  onError: (name: string) => void,
): void {
  p.segStart = start;
  p.segEnd = end;
  if (p.pendingMetaHandler) {
    p.el.removeEventListener('loadedmetadata', p.pendingMetaHandler);
    p.pendingMetaHandler = null;
  }
  const go = () => {
    p.segEnd = Number.isFinite(p.el.duration) ? Math.min(end, p.el.duration) : end;
    if (!resume) {
      p.el.currentTime = Number.isFinite(p.el.duration) ? Math.min(start, Math.max(0, p.el.duration - 0.2)) : start;
    }
    applyRate(p.el, rate);
    p.el
      .play()
      .then(() => {
        applyRate(p.el, rate);
        onStarted();
      })
      .catch((err: unknown) => {
        if (err && typeof err === 'object' && 'name' in err && (err as { name: string }).name === 'AbortError') return;
        p.loadedSrc = '';
        onError(displayName(src));
      });
  };
  const waitMeta = () => {
    const h = () => {
      p.el.removeEventListener('loadedmetadata', h);
      p.pendingMetaHandler = null;
      go();
    };
    p.pendingMetaHandler = h;
    p.el.addEventListener('loadedmetadata', h);
  };
  if (p.loadedSrc !== src) {
    p.loadedSrc = src;
    p.el.src = src;
    waitMeta();
    p.el.load();
  } else if (p.el.readyState >= 1) {
    go();
  } else {
    waitMeta();
  }
}

export function pauseSegment(p: SegmentPlayer): void {
  p.el.pause();
}
