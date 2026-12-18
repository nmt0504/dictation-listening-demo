import { lessonData as d } from '../data/lessonData';

const STORAGE_KEY = `dwe_listening_rate_${d.lessonId}`;

/** Remembered playback speed (the only thing persisted between visits). */
export function loadRate(): number {
  try {
    const v = Number(window.localStorage.getItem(STORAGE_KEY));
    return d.audio.playbackRates.includes(v) ? v : 1;
  } catch {
    return 1;
  }
}

export function saveRate(rate: number): void {
  try {
    window.localStorage.setItem(STORAGE_KEY, String(rate));
  } catch {
    /* ignore quota / private mode */
  }
}
