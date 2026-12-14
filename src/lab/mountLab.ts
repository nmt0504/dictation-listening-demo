import { lessonData as d, type DictationMode, type OrderItem, type Track, type CriterionKey } from '../data/lessonData';
import {
  applyRate,
  createSegmentPlayer,
  displayName,
  findMissingTimestamps,
  getSegment,
  pauseSegment,
  playSegment,
  supportsPlaybackRate,
  trackSrc,
} from '../lib/audio';
import { keywordIcon, optionIcon, starSvg } from '../lib/icons';
import { computeSummary, emptyChecks, loadProgress, resetProgress, saveProgress, type Checks } from '../lib/storage';
import {
  buildCloze,
  checkCloze,
  diffWords,
  escapeHtml as E,
  formatTime as fmt,
  splitProgressive,
  type ClozeResult,
  type DiffResult,
} from '../lib/text';

type Module = 'lesson' | 'dictation' | 'shadowing' | 'progress';
type Stage = 'keywords' | 'listen' | 'task1' | 'task2' | 'results';
type FeedbackType = 'correct' | 'retry' | 'wrong';
interface Feedback {
  type: FeedbackType;
  en: string;
  vi: string;
}

interface DictItem {
  speed: Track;
  playsUsed: Record<Track, number>;
  clozeInputs: string[];
  clozeChecked: boolean;
  clozeResult: ClozeResult | null;
  clozeShowAnswer: boolean;
  userInput: string;
  hasChecked: boolean;
  showAnswer: boolean;
  diffResult: DiffResult | null;
  progStage: 'phrase' | 'sentence';
  progPhraseInput: string;
  progPhraseChecked: boolean;
  progPhraseResult: DiffResult | null;
  progSentenceInput: string;
  progSentenceChecked: boolean;
  progSentenceResult: DiffResult | null;
  progShowAnswer: boolean;
}

interface ShadowItem {
  speed: Track;
  recordingUrl: string | null;
  recordingMime: string;
  checks: Checks;
  completed: boolean;
  hasListenedSample: boolean;
  hasRecorded: boolean;
  hasPlayedRecording: boolean;
  activeStepIndex: number;
}

/**
 * Mounts the whole lab into `root` and returns a cleanup function.
 * Rendering is done with template strings + event delegation per render
 * (same architecture as the original app).
 */
export function mountLab(root: HTMLElement): () => void {
  const total = d.transcript.length;
  const rateSupported = supportsPlaybackRate();
  const missingTs = findMissingTimestamps();
  let progress = loadProgress();

  function newDictItem(idx: number): DictItem {
    const blanks = buildCloze(d.transcript[idx]).filter((p) => p.kind === 'blank').length;
    return {
      speed: 'normal',
      playsUsed: { normal: 0, slow: 0 },
      clozeInputs: Array.from({ length: blanks }, () => ''),
      clozeChecked: false,
      clozeResult: null,
      clozeShowAnswer: false,
      userInput: '',
      hasChecked: false,
      showAnswer: false,
      diffResult: null,
      progStage: 'phrase',
      progPhraseInput: '',
      progPhraseChecked: false,
      progPhraseResult: null,
      progSentenceInput: '',
      progSentenceChecked: false,
      progSentenceResult: null,
      progShowAnswer: false,
    };
  }

  function newShadowItem(idx: number): ShadowItem {
    const saved = progress.shadowing.sentences[d.transcript[idx].id];
    return {
      speed: 'normal',
      recordingUrl: null,
      recordingMime: '',
      checks: saved ? { ...saved.checks } : emptyChecks(),
      completed: !!saved?.completed,
      hasListenedSample: false,
      hasRecorded: false,
      hasPlayedRecording: false,
      activeStepIndex: 0,
    };
  }

  const s = {
    activeModule: 'lesson' as Module,
    playbackRate: progress.audio.playbackRate,
    stage: 'keywords' as Stage,
    playsUsed: 0,
    activeTrack: null as Track | null,
    isPlaying: false,
    isPausedMidTrack: false,
    currentTime: 0,
    duration: 0,
    audioError: '',
    hasHeardOnce: progress.listening.heardOnce,
    showSentenceExplorer: false,
    transcriptTrack: 'normal' as Track,
    transcriptPlayingIdx: null as number | null,
    transcriptError: '',
    qIndex: 0,
    selectedOption: null as number | null,
    attemptCount: 0,
    wrongPicks: [] as number[],
    questionDone: false,
    questionFeedback: null as Feedback | null,
    task1Score: 0,
    orderItems: [] as OrderItem[],
    task2Attempts: 0,
    task2Done: false,
    task2Score: 0,
    task2Feedback: null as Feedback | null,
    draggingIndex: null as number | null,
    showTranscript: false,
    dictation: {
      mode: progress.dictation.mode as DictationMode,
      replayLimit: progress.dictation.replayLimit,
      showFirstLetterHints: false,
      currentIndex: 0,
      progressiveUnlockedUpTo: progress.dictation.progressiveUnlockedUpTo,
      isPlaying: false,
      isPaused: false,
      currentTime: 0,
      duration: 0,
      audioError: '',
      emptyWarning: false,
      items: Array.from({ length: total }, (_, i) => newDictItem(i)),
    },
    shadowing: {
      currentIndex: 0,
      samplePlaying: false,
      samplePaused: false,
      sampleError: '',
      isRecording: false,
      recordSeconds: 0,
      isPlayingRecording: false,
      micError: '',
      feedbackMsg: null as { en: string; vi: string } | null,
      items: Array.from({ length: total }, (_, i) => newShadowItem(i)),
    },
    progressUi: { confirmReset: false, resetSuccess: false },
  };

  root.innerHTML = `
    <div class="app-shell">
      <header class="lesson-header">
        <div class="badge-pill" id="header-badge">
          ${E(d.subtitleEn)}
          <span class="vi-inline">${E(d.subtitleVi)}</span>
        </div>
        <h1 class="lesson-title" id="lesson-title">${E(d.title)}</h1>

        <nav class="module-nav" aria-label="Learning modules">
          <button type="button" class="module-tab" id="tab-lesson" data-module="lesson">
            <span class="tab-title">🎧 Lesson &amp; Quiz</span>
            <span class="tab-vi">Bài nghe &amp; Câu hỏi</span>
          </button>
          <button type="button" class="module-tab" id="tab-dictation" data-module="dictation">
            <span class="tab-title">✍️ Dictation</span>
            <span class="tab-vi">Nghe &amp; Chép chính tả</span>
          </button>
          <button type="button" class="module-tab" id="tab-shadowing" data-module="shadowing">
            <span class="tab-title">🎤 Shadowing</span>
            <span class="tab-vi">Nghe &amp; Nói nhại</span>
          </button>
          <button type="button" class="module-tab" id="tab-progress" data-module="progress">
            <span class="tab-title">📊 Progress</span>
            <span class="tab-vi">Tiến độ học tập</span>
          </button>
        </nav>

        <nav class="stepper" id="lesson-stepper" aria-label="Lesson progress">
          <div class="step-pill" id="step-ind-1">1. Words<span class="step-vi">Từ vựng</span></div>
          <div class="step-pill" id="step-ind-2">2. Listen<span class="step-vi">Nghe</span></div>
          <div class="step-pill" id="step-ind-3">3. Tasks<span class="step-vi">Bài tập</span></div>
          <div class="step-pill" id="step-ind-4">4. Results<span class="step-vi">Kết quả</span></div>
        </nav>
      </header>

      <main id="app" tabindex="-1"></main>
      <div id="live-announcer" class="sr-only" aria-live="polite"></div>
    </div>
  `;

  const app = root.querySelector<HTMLElement>('#app')!;
  const announcer = root.querySelector<HTMLElement>('#live-announcer')!;
  const stepper = root.querySelector<HTMLElement>('#lesson-stepper')!;
  document.title = d.title;

  const $ = <T extends HTMLElement = HTMLElement>(sel: string) => root.querySelector<T>(sel);

  function announce(msg: string) {
    announcer.textContent = '';
    window.setTimeout(() => {
      announcer.textContent = msg;
    }, 30);
  }

  function persist() {
    progress.audio.playbackRate = s.playbackRate;
    progress.dictation.mode = s.dictation.mode;
    progress.dictation.replayLimit = s.dictation.replayLimit;
    progress.dictation.progressiveUnlockedUpTo = s.dictation.progressiveUnlockedUpTo;
    saveProgress(progress);
  }

  // ======================= Audio: full lesson track =======================
  const mainAudio = new Audio();
  mainAudio.preload = 'metadata';
  let mainLoading = false;
  const transcriptPlayer = createSegmentPlayer();
  const dictPlayer = createSegmentPlayer();
  const shadowPlayer = createSegmentPlayer();

  function setRate(rate: number) {
    s.playbackRate = rate;
    applyRate(mainAudio, rate);
    applyRate(transcriptPlayer.el, rate);
    applyRate(dictPlayer.el, rate);
    applyRate(shadowPlayer.el, rate);
    persist();
    announce(`Playback speed set to ${rate}x.`);
    render();
  }

  mainAudio.addEventListener('timeupdate', () => {
    s.currentTime = mainAudio.currentTime || 0;
    s.duration = Number.isFinite(mainAudio.duration) ? mainAudio.duration : 0;
    updateMainProgress();
  });
  mainAudio.addEventListener('loadedmetadata', () => {
    s.duration = Number.isFinite(mainAudio.duration) ? mainAudio.duration : 0;
    applyRate(mainAudio, s.playbackRate);
    updateMainProgress();
  });
  mainAudio.addEventListener('ended', () => {
    s.isPlaying = false;
    s.isPausedMidTrack = false;
    s.currentTime = 0;
    if (s.activeModule === 'lesson') render();
  });
  mainAudio.addEventListener('error', () => {
    if (!s.activeTrack) return;
    const name = displayName(trackSrc(s.activeTrack));
    s.isPlaying = false;
    s.isPausedMidTrack = false;
    s.activeTrack = null;
    s.audioError = name;
    mainLoading = false;
    if (s.activeModule === 'lesson') render();
  });

  function toggleMain(track: Track) {
    if (mainLoading) return;
    const max = d.audio.maxPlays;
    s.audioError = '';
    stopTranscriptLine();
    if (s.activeTrack === track && s.isPlaying) {
      mainAudio.pause();
      s.isPlaying = false;
      s.isPausedMidTrack = true;
      render();
    } else if (s.activeTrack === track && s.isPausedMidTrack) {
      applyRate(mainAudio, s.playbackRate);
      mainAudio
        .play()
        .then(() => {
          applyRate(mainAudio, s.playbackRate);
          s.isPlaying = true;
          s.isPausedMidTrack = false;
          render();
        })
        .catch((e) => onMainPlayError(e, track));
    } else if (s.playsUsed < max) {
      mainLoading = true;
      mainAudio.pause();
      mainAudio.src = trackSrc(track);
      mainAudio.currentTime = 0;
      applyRate(mainAudio, s.playbackRate);
      s.activeTrack = track;
      s.currentTime = 0;
      s.duration = 0;
      mainAudio
        .play()
        .then(() => {
          mainLoading = false;
          applyRate(mainAudio, s.playbackRate);
          s.playsUsed += 1;
          s.hasHeardOnce = true;
          progress.listening.heardOnce = true;
          persist();
          s.isPlaying = true;
          s.isPausedMidTrack = false;
          announce(`Playing ${track} audio. ${max - s.playsUsed} listens left.`);
          render();
        })
        .catch((e) => {
          mainLoading = false;
          onMainPlayError(e, track);
        });
    }
  }

  function onMainPlayError(err: unknown, track: Track) {
    if (err && typeof err === 'object' && 'name' in err && (err as { name: string }).name === 'AbortError') return;
    s.isPlaying = false;
    s.isPausedMidTrack = false;
    s.activeTrack = null;
    s.audioError = displayName(trackSrc(track));
    render();
  }

  function stopMain() {
    mainAudio.pause();
    mainAudio.currentTime = 0;
    s.isPlaying = false;
    s.isPausedMidTrack = false;
    s.activeTrack = null;
    s.currentTime = 0;
  }

  function pauseMain() {
    if (s.isPlaying) {
      mainAudio.pause();
      s.isPlaying = false;
      s.isPausedMidTrack = true;
    }
  }

  function updateMainProgress() {
    const fill = $('#audio-progress-fill');
    const label = $('#audio-time-label');
    if (fill) fill.style.width = `${s.duration > 0 ? Math.min(100, (s.currentTime / s.duration) * 100) : 0}%`;
    if (label) label.textContent = `${fmt(s.currentTime)} / ${fmt(s.duration)}`;
  }

  // ======================= Audio: transcript lines =======================
  transcriptPlayer.onEndCb = () => {
    s.transcriptPlayingIdx = null;
    if (s.activeModule === 'lesson') render();
  };
  transcriptPlayer.onErrorCb = (name) => {
    s.transcriptPlayingIdx = null;
    s.transcriptError = name;
    if (s.activeModule === 'lesson') render();
  };

  function stopTranscriptLine() {
    if (s.transcriptPlayingIdx !== null) {
      pauseSegment(transcriptPlayer);
      s.transcriptPlayingIdx = null;
    }
  }

  function playTranscriptLine(idx: number) {
    const seg = getSegment(d.transcript[idx], s.transcriptTrack);
    if (!seg) {
      s.transcriptError = `Timestamps missing for Sentence ${idx + 1} (${s.transcriptTrack}). Teacher input required.`;
      render();
      return;
    }
    if (s.transcriptPlayingIdx === idx) {
      stopTranscriptLine();
      render();
      return;
    }
    pauseMain();
    s.transcriptError = '';
    playSegment(
      transcriptPlayer,
      trackSrc(s.transcriptTrack),
      seg.start,
      seg.end,
      false,
      s.playbackRate,
      () => {
        s.transcriptPlayingIdx = idx;
        render();
      },
      (name) => {
        s.transcriptPlayingIdx = null;
        s.transcriptError = name;
        render();
      },
    );
  }

  // ======================= Audio: dictation & shadowing =======================
  dictPlayer.onEndCb = () => {
    s.dictation.isPlaying = false;
    s.dictation.isPaused = false;
    s.dictation.currentTime = 0;
    if (s.activeModule === 'dictation') render();
  };
  dictPlayer.onErrorCb = (name) => {
    s.dictation.isPlaying = false;
    s.dictation.isPaused = false;
    s.dictation.audioError = name;
    if (s.activeModule === 'dictation') render();
  };
  dictPlayer.onTimeCb = (t, start, end) => {
    const dur = Math.max(0.1, end - start);
    const cur = Math.max(0, Math.min(dur, t - start));
    s.dictation.currentTime = cur;
    s.dictation.duration = dur;
    const fill = $('#dict-progress-fill');
    const label = $('#dict-time-label');
    if (fill) fill.style.width = `${Math.min(100, (cur / dur) * 100)}%`;
    if (label) label.textContent = `${fmt(cur)} / ${fmt(dur)}`;
  };
  shadowPlayer.onEndCb = () => {
    s.shadowing.samplePlaying = false;
    s.shadowing.samplePaused = false;
    if (s.activeModule === 'shadowing') render();
  };
  shadowPlayer.onErrorCb = (name) => {
    s.shadowing.samplePlaying = false;
    s.shadowing.samplePaused = false;
    s.shadowing.sampleError = name;
    if (s.activeModule === 'shadowing') render();
  };

  // ======================= Recording =======================
  const recAudio = new Audio();
  let recorder: MediaRecorder | null = null;
  let stream: MediaStream | null = null;
  let chunks: Blob[] = [];
  let recTimer: number | null = null;
  let audioCtx: AudioContext | null = null;
  let analyser: AnalyserNode | null = null;
  let rafId: number | null = null;

  recAudio.addEventListener('ended', () => {
    s.shadowing.isPlayingRecording = false;
    if (s.activeModule === 'shadowing') render();
  });
  recAudio.addEventListener('error', () => {
    s.shadowing.isPlayingRecording = false;
    s.shadowing.micError = 'Could not play back your recording. Please try recording again.';
    if (s.activeModule === 'shadowing') render();
  });

  function releaseMic() {
    if (recTimer !== null) {
      window.clearInterval(recTimer);
      recTimer = null;
    }
    if (rafId !== null) {
      window.cancelAnimationFrame(rafId);
      rafId = null;
    }
    if (audioCtx) {
      try {
        void audioCtx.close();
      } catch {
        /* ignore */
      }
      audioCtx = null;
      analyser = null;
    }
    if (stream) {
      stream.getTracks().forEach((t) => t.stop());
      stream = null;
    }
  }

  function pickMime(): string {
    if (typeof MediaRecorder === 'undefined' || !MediaRecorder.isTypeSupported) return '';
    for (const m of ['audio/webm;codecs=opus', 'audio/webm', 'audio/mp4', 'audio/ogg;codecs=opus'])
      if (MediaRecorder.isTypeSupported(m)) return m;
    return '';
  }

  async function startRecording() {
    const sh = s.shadowing;
    const item = sh.items[sh.currentIndex];
    sh.micError = '';
    pauseSegment(shadowPlayer);
    sh.samplePlaying = false;
    sh.samplePaused = false;
    if (sh.isPlayingRecording) {
      recAudio.pause();
      sh.isPlayingRecording = false;
    }
    if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia || typeof MediaRecorder === 'undefined') {
      sh.micError = 'Your browser does not support microphone recording (or this page needs HTTPS / localhost).';
      render();
      return;
    }
    try {
      const st = await navigator.mediaDevices.getUserMedia({ audio: true });
      stream = st;
      chunks = [];
      const mime = pickMime();
      recorder = mime ? new MediaRecorder(st, { mimeType: mime }) : new MediaRecorder(st);
      recorder.ondataavailable = (e) => {
        if (e.data && e.data.size > 0) chunks.push(e.data);
      };
      recorder.onstop = () => {
        const type = recorder?.mimeType || mime || 'audio/webm';
        const blob = new Blob(chunks, { type });
        if (item.recordingUrl) URL.revokeObjectURL(item.recordingUrl);
        item.recordingUrl = URL.createObjectURL(blob);
        item.recordingMime = type;
        item.hasRecorded = true;
        item.activeStepIndex = Math.max(item.activeStepIndex, 4);
        sh.isRecording = false;
        releaseMic();
        announce('Recording saved. You can play it back now.');
        render();
      };
      recorder.onerror = () => {
        sh.isRecording = false;
        sh.micError = 'Recording failed. Please check your microphone and try again.';
        releaseMic();
        render();
      };
      recorder.start();
      sh.isRecording = true;
      sh.recordSeconds = 0;
      item.activeStepIndex = Math.max(item.activeStepIndex, 3);
      announce('Recording started.');
      render();
      recTimer = window.setInterval(() => {
        sh.recordSeconds += 1;
        const l = $('#rec-timer-label');
        if (l) l.textContent = fmt(sh.recordSeconds);
      }, 1000);
      startWaveform(st);
    } catch (err) {
      releaseMic();
      sh.isRecording = false;
      const name = err && typeof err === 'object' && 'name' in err ? (err as { name: string }).name : '';
      sh.micError =
        name === 'NotAllowedError' || name === 'PermissionDeniedError'
          ? 'PERMISSION_DENIED'
          : name === 'NotFoundError' || name === 'DevicesNotFoundError'
            ? 'NO_MIC'
            : 'Could not access your microphone. Please check device permissions and try again.';
      render();
    }
  }

  function startWaveform(st: MediaStream) {
    if (window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    const Ctx =
      window.AudioContext || (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!Ctx) return;
    try {
      audioCtx = new Ctx();
      const source = audioCtx.createMediaStreamSource(st);
      analyser = audioCtx.createAnalyser();
      analyser.fftSize = 32;
      source.connect(analyser);
      const data = new Uint8Array(analyser.frequencyBinCount);
      const tick = () => {
        if (!s.shadowing.isRecording || !analyser) return;
        analyser.getByteFrequencyData(data);
        root.querySelectorAll<HTMLElement>('#shadow-waveform .wave-bar').forEach((bar, i) => {
          const v = data[i % data.length] || 0;
          bar.style.height = `${Math.max(8, Math.min(38, Math.round((v / 255) * 38) + 8))}px`;
        });
        rafId = window.requestAnimationFrame(tick);
      };
      rafId = window.requestAnimationFrame(tick);
    } catch {
      /* ignore */
    }
  }

  function stopRecording() {
    if (recorder && s.shadowing.isRecording) {
      try {
        recorder.stop();
      } catch {
        s.shadowing.isRecording = false;
        releaseMic();
        render();
      }
    }
  }

  function toggleRecordingPlayback() {
    const sh = s.shadowing;
    const item = sh.items[sh.currentIndex];
    if (!item.recordingUrl) return;
    if (sh.isPlayingRecording) {
      recAudio.pause();
      sh.isPlayingRecording = false;
      render();
      return;
    }
    pauseSegment(shadowPlayer);
    sh.samplePlaying = false;
    sh.samplePaused = false;
    if (recAudio.src !== item.recordingUrl) recAudio.src = item.recordingUrl;
    recAudio.currentTime = 0;
    recAudio
      .play()
      .then(() => {
        sh.isPlayingRecording = true;
        item.hasPlayedRecording = true;
        item.activeStepIndex = Math.max(item.activeStepIndex, 5);
        render();
      })
      .catch(() => {
        sh.isPlayingRecording = false;
        sh.micError = 'Could not play your recording on this device.';
        render();
      });
  }

  function deleteRecording(silent = false) {
    const sh = s.shadowing;
    const item = sh.items[sh.currentIndex];
    if (sh.isPlayingRecording) {
      recAudio.pause();
      sh.isPlayingRecording = false;
    }
    recAudio.removeAttribute('src');
    if (item.recordingUrl) {
      URL.revokeObjectURL(item.recordingUrl);
      item.recordingUrl = null;
      item.recordingMime = '';
    }
    item.hasRecorded = false;
    item.hasPlayedRecording = false;
    announce('Recording deleted.');
    if (!silent) render();
  }

  // ======================= Helpers =======================
  function parseOptions(opts: string[]) {
    return opts.map((o) => {
      const isCorrect = o.startsWith('*');
      return { label: isCorrect ? o.slice(1).trim() : o.trim(), isCorrect };
    });
  }

  function shuffleOrder(items: OrderItem[]): OrderItem[] {
    const arr = items.map((x) => ({ ...x }));
    if (arr.length < 2) return arr;
    let tries = 0;
    do {
      for (let i = arr.length - 1; i > 0; i--) {
        const j = Math.floor(Math.random() * (i + 1));
        [arr[i], arr[j]] = [arr[j], arr[i]];
      }
      tries++;
    } while (tries < 10 && arr.every((x, i) => x.id === items[i].id));
    return arr;
  }

  function feedbackBox(fb: Feedback) {
    const icon = fb.type === 'correct' ? '✓' : fb.type === 'retry' ? '↻' : '✗';
    const cls = fb.type === 'correct' ? 'is-correct' : fb.type === 'retry' ? 'is-retry' : 'is-wrong';
    return `
        <div class="feedback-box ${cls}" role="status" aria-live="polite">
          <div class="feedback-icon" aria-hidden="true">${icon}</div>
          <div>
            <div>${E(fb.en)}</div>
            <span class="feedback-vi">${E(fb.vi)}</span>
          </div>
        </div>
      `;
  }

  function warnBox(en: string, vi: string) {
    return `
          <div class="feedback-box is-retry" role="status" aria-live="polite">
            <div class="feedback-icon" aria-hidden="true">!</div>
            <div>
              <div>${en}</div>
              <span class="feedback-vi">${vi}</span>
            </div>
          </div>
        `;
  }

  function rateBar(group: string) {
    if (!rateSupported) return '';
    const chips = d.audio.playbackRates
      .map(
        (r) => `
          <button
            type="button"
            class="rate-chip ${s.playbackRate === r ? 'is-active' : ''}"
            data-rate-value="${r}"
            data-rate-group="${group}"
            aria-pressed="${s.playbackRate === r ? 'true' : 'false'}"
          >${r}x</button>
        `,
      )
      .join('');
    return `
      <div class="speed-rate-bar" role="group" aria-label="Playback speed">
        <span class="speed-rate-label">⚡ Speed / Tốc độ: <strong>${s.playbackRate}x</strong></span>
        <div class="rate-chips">${chips}</div>
      </div>
    `;
  }

  function bindRateBar() {
    app.querySelectorAll<HTMLElement>('[data-rate-value]').forEach((b) => {
      b.addEventListener('click', () => {
        const r = parseFloat(b.dataset.rateValue || '1');
        if (Number.isFinite(r)) setRate(r);
      });
    });
  }

  function teacherFlag(idx: number, track: Track) {
    const line = d.transcript[idx];
    if (getSegment(line, track)) return '';
    return `
      <div class="teacher-flag-box" role="alert">
        ⚠ Teacher Input Required: Verified ${track} audio timestamps are missing for Sentence ${idx + 1} (${E(line.id)}). Add timestamps in <code>src/data/lessonData.ts</code> rather than guessing.
        <span class="feedback-vi">Cần giáo viên bổ sung mốc thời gian (${track}) cho câu ${idx + 1}.</span>
      </div>
    `;
  }

  function updateChrome() {
    (['lesson', 'dictation', 'shadowing', 'progress'] as Module[]).forEach((m) => {
      const tab = $(`#tab-${m}`);
      if (!tab) return;
      const on = s.activeModule === m;
      tab.classList.toggle('is-active', on);
      tab.setAttribute('aria-current', on ? 'page' : 'false');
    });
    stepper.style.display = s.activeModule === 'lesson' ? 'grid' : 'none';
    const cur = { keywords: 1, listen: 2, task1: 3, task2: 3, results: 4 }[s.stage];
    for (let i = 1; i <= 4; i++) {
      const pill = $(`#step-ind-${i}`);
      if (!pill) continue;
      pill.classList.remove('is-active', 'is-done');
      if (i < cur) pill.classList.add('is-done');
      if (i === cur) pill.classList.add('is-active');
    }
  }

  function switchModule(m: Module) {
    if (s.activeModule === m) return;
    pauseMain();
    stopTranscriptLine();
    if (s.dictation.isPlaying) {
      pauseSegment(dictPlayer);
      s.dictation.isPlaying = false;
      s.dictation.isPaused = true;
    }
    if (s.shadowing.samplePlaying) {
      pauseSegment(shadowPlayer);
      s.shadowing.samplePlaying = false;
      s.shadowing.samplePaused = true;
    }
    if (s.shadowing.isPlayingRecording) {
      recAudio.pause();
      s.shadowing.isPlayingRecording = false;
    }
    if (s.shadowing.isRecording) stopRecording();
    s.progressUi.confirmReset = false;
    s.progressUi.resetSuccess = false;
    s.activeModule = m;
    render();
    app.focus();
  }

  // ======================= Lesson: views =======================
  function audioPanel(compact: boolean) {
    const max = d.audio.maxPlays;
    const left = Math.max(0, max - s.playsUsed);
    const isNormal = s.activeTrack === 'normal';
    const isSlow = s.activeTrack === 'slow';
    const normalPaused = isNormal && s.isPausedMidTrack;
    const slowPaused = isSlow && s.isPausedMidTrack;
    const hasLeft = left > 0;
    const normalDisabled = !hasLeft && !(isNormal && (s.isPlaying || normalPaused));
    const slowDisabled = !hasLeft && !(isSlow && (s.isPlaying || slowPaused));
    let nLabel = 'Play';
    let nVi = 'Nghe bình thường';
    if (isNormal && s.isPlaying) {
      nLabel = 'Pause';
      nVi = 'Tạm dừng';
    } else if (normalPaused) {
      nLabel = 'Resume';
      nVi = 'Nghe tiếp';
    }
    let slLabel = 'Slow version';
    let slVi = 'Nghe chậm';
    if (isSlow && s.isPlaying) {
      slLabel = 'Pause slow';
      slVi = 'Tạm dừng';
    } else if (slowPaused) {
      slLabel = 'Resume slow';
      slVi = 'Nghe tiếp (chậm)';
    }
    let dots = '';
    for (let i = 0; i < max; i++)
      dots += `<span class="counter-dot ${i >= left ? 'is-used' : ''}" aria-hidden="true"></span>`;
    const status = s.isPlaying
      ? isSlow
        ? `Playing slow version (${s.playbackRate}x)…`
        : `Playing normal version (${s.playbackRate}x)…`
      : s.isPausedMidTrack
        ? 'Paused'
        : left === 0
          ? '0 listens left'
          : 'Ready to listen';
    return `
      <section class="audio-panel ${compact ? 'is-compact' : ''}" aria-label="Audio player">
        <div class="audio-top-row">
          <strong>Audio Player / Trình phát âm thanh</strong>
          <div class="play-counter" aria-live="polite">
            <span>Listens left: <strong>${left} / ${max}</strong></span>
            <span class="counter-dots">${dots}</span>
          </div>
        </div>

        <div class="audio-controls">
          <button type="button" class="btn btn-primary btn-play-main" id="btn-play-normal" ${normalDisabled ? 'disabled' : ''}>
            <span class="btn-row">${isNormal && s.isPlaying ? '⏸' : '▶'} ${nLabel}</span>
            <span class="btn-vi">${nVi}</span>
          </button>

          <button type="button" class="btn btn-sky" id="btn-play-slow" ${slowDisabled ? 'disabled' : ''}>
            <span class="btn-row">${isSlow && s.isPlaying ? '⏸' : '🐢'} ${slLabel}</span>
            <span class="btn-vi">${slVi}</span>
          </button>
        </div>

        ${rateBar('lesson')}

        <div class="audio-progress-wrap">
          <div class="audio-status-row">
            <span>${status}</span>
            <span id="audio-time-label">${fmt(s.currentTime)} / ${fmt(s.duration)}</span>
          </div>
          <div class="progress-track" aria-hidden="true">
            <div class="progress-fill" id="audio-progress-fill" style="width: ${s.duration > 0 ? Math.min(100, (s.currentTime / s.duration) * 100) : 0}%"></div>
          </div>
        </div>

        ${
          s.audioError
            ? `
          <div class="audio-error" role="alert">
            Oops! Could not load <strong>${E(s.audioError)}</strong>. Please check that the audio file exists in the lesson audio folder, or continue to the questions.
            <span class="feedback-vi">Ôi! Không tải được tệp <strong>${E(s.audioError)}</strong>. Hãy kiểm tra tệp âm thanh hoặc tiếp tục làm bài tập nhé.</span>
          </div>
        `
            : ''
        }
      </section>
    `;
  }

  function transcriptBox(title: string, subtitle: string) {
    const track = s.transcriptTrack;
    return `
      <div class="transcript-box" id="transcript-box">
        <div class="transcript-toolbar">
          <div>
            <h3 class="section-heading" style="margin-bottom:2px;">${E(title)}</h3>
            <p class="instruction-vi" style="margin:0;">${E(subtitle)}</p>
          </div>
          <div class="rate-chips" role="group" aria-label="Transcript audio track">
            <button type="button" class="rate-chip ${track === 'normal' ? 'is-active' : ''}" id="tr-track-normal">🔊 Normal</button>
            <button type="button" class="rate-chip ${track === 'slow' ? 'is-active' : ''}" id="tr-track-slow">🐢 Slow</button>
          </div>
        </div>

        ${
          s.transcriptError
            ? `
          <div class="audio-error" role="alert">
            Could not play audio file <strong>${E(s.transcriptError)}</strong>.
            <span class="feedback-vi">Không thể phát tệp âm thanh <strong>${E(s.transcriptError)}</strong>.</span>
          </div>
        `
            : ''
        }

        <ul class="transcript-list">
          ${d.transcript
            .map((line, i) => {
              const seg = getSegment(line, track);
              const playing = s.transcriptPlayingIdx === i;
              const ts = seg ? `${fmt(seg.start)}–${fmt(seg.end)}` : 'Timestamp needed';
              return `
                <li class="transcript-line ${playing ? 'is-playing-line' : ''}">
                  <button
                    type="button"
                    class="line-play-btn"
                    data-tr-play="${i}"
                    aria-label="${playing ? 'Stop' : 'Play'} sentence ${i + 1}"
                    ${seg ? '' : 'disabled'}
                  >${playing ? '⏹' : '▶'}</button>
                  <span class="speaker-tag ${line.speaker === 'Minh' ? 'is-minh' : 'is-anna'}">${E(line.speaker)}</span>
                  <span style="flex:1 1 180px; font-weight:700;">${E(line.text)}</span>
                  <span class="timestamp-chip">${ts}</span>
                </li>
              `;
            })
            .join('')}
        </ul>
      </div>
    `;
  }

  function bindTranscript() {
    $('#tr-track-normal')?.addEventListener('click', () => {
      stopTranscriptLine();
      s.transcriptTrack = 'normal';
      render();
    });
    $('#tr-track-slow')?.addEventListener('click', () => {
      stopTranscriptLine();
      s.transcriptTrack = 'slow';
      render();
    });
    app.querySelectorAll<HTMLElement>('[data-tr-play]').forEach((b) => {
      b.addEventListener('click', () => playTranscriptLine(parseInt(b.dataset.trPlay || '0', 10)));
    });
  }

  function bindAudioPanel() {
    $('#btn-play-normal')?.addEventListener('click', () => toggleMain('normal'));
    $('#btn-play-slow')?.addEventListener('click', () => toggleMain('slow'));
    bindRateBar();
  }

  function viewKeywords() {
    return `
      <section class="stage-card">
        <h2 class="section-heading">Before you listen: Key words</h2>
        <div class="instruction-box">
          <p class="instruction-en">Look at these helpful words before we listen to Anna and Minh.</p>
          <p class="instruction-vi">Em hãy xem trước các từ khóa này trước khi nghe Anna và Minh nói chuyện nhé.</p>
        </div>

        <div class="keywords-grid">
          ${d.keywords
            .map(
              (k) => `
      <div class="keyword-card">
        <div class="keyword-icon">${keywordIcon(k.icon)}</div>
        <div class="keyword-word">${E(k.word)}</div>
        ${k.vi ? `<div class="keyword-vi">${E(k.vi)}</div>` : ''}
      </div>
    `,
            )
            .join('')}
        </div>

        <button type="button" class="btn btn-yellow btn-full" id="btn-ready">
          <span class="btn-row">I'm ready! →</span>
          <span class="btn-vi">Em đã sẵn sàng!</span>
        </button>
      </section>
    `;
  }

  function viewListen() {
    return `
      <section class="stage-card">
        <h2 class="section-heading">Listen to Anna and Minh</h2>
        <div class="instruction-box">
          <p class="instruction-en">Press Play to listen. You have at most 3 listens in total for the whole lesson.</p>
          <p class="instruction-vi">Nhấn Play để nghe. Em có tối đa 3 lượt nghe cho cả bài học (tốc độ bình thường hoặc chậm).</p>
        </div>

        ${audioPanel(false)}

        <div class="tip-banner">
          Tip: You can save 1 or 2 listens for the questions!
          <span class="vi-line">Mẹo: Em có thể để dành 1 hoặc 2 lượt nghe cho phần câu hỏi nhé!</span>
        </div>

        <div class="action-row" style="margin-top: 16px;">
          <button type="button" class="btn btn-primary" id="btn-start-tasks">
            <span class="btn-row">Start Task 1 →</span>
            <span class="btn-vi">Bắt đầu Bài tập 1</span>
          </button>

          <button type="button" class="btn btn-lavender" id="btn-toggle-explorer" aria-expanded="${s.showSentenceExplorer ? 'true' : 'false'}">
            <span class="btn-row">🧭 ${s.showSentenceExplorer ? 'Hide Sentence Navigator' : 'Sentence Navigator'}</span>
            <span class="btn-vi">${s.showSentenceExplorer ? 'Ẩn danh sách câu theo mốc giờ' : 'Nghe từng câu theo mốc thời gian'}</span>
          </button>
        </div>

        ${s.showSentenceExplorer ? transcriptBox('Timestamp Transcript Navigator', 'Nhấn nút ▶ ở bất kỳ câu nào để nghe trực tiếp câu đó theo mốc thời gian.') : ''}
      </section>
    `;
  }

  function viewTask1() {
    const q = d.task1[s.qIndex];
    const count = d.task1.length;
    const options = parseOptions(q.options)
      .map((opt, i) => {
        const selected = s.selectedOption === i;
        const wrongPicked = s.wrongPicks.includes(i);
        let cls = 'option-btn';
        let badge = '';
        if (s.questionDone) {
          if (opt.isCorrect) {
            cls += ' is-correct';
            badge = '<span class="status-badge ok">✓ Correct</span>';
          } else if (wrongPicked || selected) {
            cls += ' is-wrong';
            badge = '<span class="status-badge bad">✗ Wrong</span>';
          }
        } else if (wrongPicked) {
          cls += ' is-wrong';
          badge = '<span class="status-badge bad">✗ Not this one</span>';
        } else if (selected) cls += ' is-selected';
        const disabled = s.questionDone || wrongPicked;
        return `
          <button
            type="button"
            class="${cls}"
            data-opt-idx="${i}"
            role="radio"
            aria-checked="${selected ? 'true' : 'false'}"
            ${disabled ? 'disabled' : ''}
          >
            ${optionIcon(opt.label)}
            <span>${E(opt.label)}</span>
            ${badge}
          </button>
        `;
      })
      .join('');
    const isLast = s.qIndex === count - 1;
    return `
      <section class="stage-card">
        ${audioPanel(true)}

        <div class="question-meta">
          Task 1 • Question ${s.qIndex + 1} of ${count} (Bài 1 • Câu ${s.qIndex + 1}/${count})
        </div>

        <div class="instruction-box">
          <p class="instruction-en">Choose the right answer, then press "Check".</p>
          <p class="instruction-vi">Chọn đáp án đúng rồi nhấn "Check" (Kiểm tra).</p>
        </div>

        <h2 class="question-prompt">${E(q.question)}</h2>
        <p class="question-prompt-vi">${E(q.questionVi || '')}</p>

        <div class="options-grid" role="radiogroup" aria-label="${E(q.question)}">
          ${options}
        </div>

        ${s.questionFeedback ? feedbackBox(s.questionFeedback) : ''}

        <div class="action-row">
          ${
            s.questionDone
              ? `
            <button type="button" class="btn btn-primary" id="btn-next-q">
              <span class="btn-row">${isLast ? 'Go to Task 2 →' : 'Next question →'}</span>
              <span class="btn-vi">${isLast ? 'Sang Bài tập 2' : 'Câu tiếp theo'}</span>
            </button>
          `
              : `
            <button type="button" class="btn btn-yellow" id="btn-check-q">
              <span class="btn-row">✓ Check</span>
              <span class="btn-vi">Kiểm tra</span>
            </button>
          `
          }
        </div>
      </section>
    `;
  }

  function viewTask2() {
    const t2 = d.task2;
    const cards = s.orderItems
      .map((item, i) => {
        let cls = 'order-card';
        let badge = '';
        if (s.task2Done) {
          const ok = item.id === t2.correctOrder[i].id;
          cls += ok ? ' is-correct' : ' is-wrong';
          badge = ok ? `<span class="status-badge ok">✓ #${i + 1}</span>` : '<span class="status-badge bad">✗</span>';
        }
        return `
          <li
            class="${cls}"
            data-idx="${i}"
            draggable="${s.task2Done ? 'false' : 'true'}"
          >
            <div class="order-left">
              ${s.task2Done ? '' : '<span class="drag-handle" title="Drag to reorder" aria-hidden="true">⋮⋮</span>'}
              <span class="order-num">${i + 1}</span>
              <span class="order-icon">${keywordIcon(item.icon)}</span>
              <div class="order-text-wrap">
                <div class="order-text">${E(item.text)} ${badge}</div>
                ${item.vi ? `<div class="order-vi">${E(item.vi)}</div>` : ''}
              </div>
            </div>

            ${
              s.task2Done
                ? ''
                : `
              <div class="order-arrows">
                <button
                  type="button"
                  class="arrow-btn"
                  data-move="up"
                  data-idx="${i}"
                  aria-label="Move ${E(item.text)} up"
                  ${i === 0 ? 'disabled' : ''}
                >↑</button>
                <button
                  type="button"
                  class="arrow-btn"
                  data-move="down"
                  data-idx="${i}"
                  aria-label="Move ${E(item.text)} down"
                  ${i === s.orderItems.length - 1 ? 'disabled' : ''}
                >↓</button>
              </div>
            `
            }
          </li>
        `;
      })
      .join('');
    return `
      <section class="stage-card">
        ${audioPanel(true)}

        <div class="question-meta">
          Task 2 • Put in order (Bài 2 • Sắp xếp thứ tự)
        </div>

        <h2 class="section-heading">${E(t2.promptEn)}</h2>
        <div class="instruction-box">
          <p class="instruction-en">Drag the cards or use the ↑ and ↓ buttons from 1st to 3rd, then press "Check".</p>
          <p class="instruction-vi">${E(t2.promptVi)} Kéo thẻ hoặc bấm nút ↑ / ↓ từ 1 đến 3, rồi nhấn "Check" (Kiểm tra).</p>
        </div>

        <ol class="order-list" id="order-list">
          ${cards}
        </ol>

        ${s.task2Feedback ? feedbackBox(s.task2Feedback) : ''}

        <div class="action-row">
          ${
            s.task2Done
              ? `
            <button type="button" class="btn btn-primary" id="btn-see-results">
              <span class="btn-row">See my results ★</span>
              <span class="btn-vi">Xem kết quả</span>
            </button>
          `
              : `
            <button type="button" class="btn btn-yellow" id="btn-check-order">
              <span class="btn-row">✓ Check</span>
              <span class="btn-vi">Kiểm tra</span>
            </button>
          `
          }
        </div>
      </section>
    `;
  }

  function viewResults() {
    const max = d.task1.length + 1;
    const score = s.task1Score + s.task2Score;
    let stars = '';
    for (let i = 0; i < max; i++) stars += starSvg(i < score);
    let en = 'Nice try! Listen again and you will do even better!';
    let vi = 'Cố gắng rất tốt! Nghe lại lần nữa em sẽ làm còn giỏi hơn!';
    if (score === max) {
      en = 'Amazing! Perfect score! You are a listening superstar!';
      vi = 'Tuyệt vời! Điểm tối đa rồi! Em nghe siêu giỏi luôn!';
    } else if (score >= 5) {
      en = "Great job! You understood Anna's morning very well!";
      vi = 'Làm tốt lắm! Em đã hiểu rất rõ buổi sáng của Anna!';
    } else if (score >= 3) {
      en = 'Good work! Keep practising your English!';
      vi = 'Làm khá lắm! Em hãy tiếp tục luyện nghe tiếng Anh nhé!';
    }
    return `
      <section class="stage-card">
        <div class="results-hero">
          <h2 class="section-heading">All done! Well done!</h2>
          <div class="stars-row" aria-label="${score} out of ${max} stars">
            ${stars}
          </div>
          <p class="score-big">${score} / ${max}</p>
          <p class="score-vi">Điểm của em: ${score} trên ${max}</p>
          <p class="praise-msg">${E(en)}</p>
          <p class="instruction-vi">${E(vi)}</p>
        </div>

        <div class="action-row">
          <button type="button" class="btn btn-yellow" id="btn-try-again">
            <span class="btn-row">↻ Try again</span>
            <span class="btn-vi">Làm lại từ đầu</span>
          </button>

          <button type="button" class="btn btn-lavender" id="btn-toggle-transcript" aria-expanded="${s.showTranscript ? 'true' : 'false'}">
            <span class="btn-row">📄 ${s.showTranscript ? 'Hide transcript' : 'Show interactive transcript'}</span>
            <span class="btn-vi">${s.showTranscript ? 'Ẩn bài nghe' : 'Xem & nghe lại từng câu'}</span>
          </button>
        </div>

        ${s.showTranscript ? transcriptBox('Interactive Transcript / Nội dung bài nghe', 'Nhấn ▶ ở từng dòng để nghe lại câu đó theo mốc thời gian.') : ''}

        <div class="action-row" style="margin-top: 14px;">
          <button type="button" class="btn btn-sky" id="btn-go-dictation">
            <span class="btn-row">✍️ Smart Dictation</span>
            <span class="btn-vi">Luyện nghe chép 3 chế độ</span>
          </button>
          <button type="button" class="btn btn-pink" id="btn-go-shadowing">
            <span class="btn-row">🎤 Shadowing Studio</span>
            <span class="btn-vi">Luyện nói nhại theo mẫu</span>
          </button>
        </div>
      </section>
    `;
  }

  // ======================= Lesson: actions =======================
  function checkQuestion() {
    if (s.selectedOption === null) {
      s.questionFeedback = { type: 'retry', en: 'Please pick an answer first!', vi: 'Em hãy chọn một đáp án trước nhé!' };
      render();
      return;
    }
    const opts = parseOptions(d.task1[s.qIndex].options);
    const picked = opts[s.selectedOption];
    const correct = opts.find((o) => o.isCorrect);
    if (picked.isCorrect) {
      s.task1Score += 1;
      s.questionDone = true;
      s.questionFeedback =
        s.attemptCount === 0
          ? { type: 'correct', en: 'Great job! That is the right answer!', vi: 'Tuyệt vời! Em đã chọn đúng rồi!' }
          : { type: 'correct', en: 'Well done! You got it on your second try!', vi: 'Giỏi lắm! Em đã chọn đúng ở lần thử thứ hai!' };
      announce(s.questionFeedback.en);
      render();
      return;
    }
    s.attemptCount += 1;
    s.wrongPicks.push(s.selectedOption);
    s.selectedOption = null;
    if (s.attemptCount === 1) {
      const left = d.audio.maxPlays - s.playsUsed;
      s.questionFeedback =
        left > 0
          ? {
              type: 'retry',
              en: 'Not quite! Listen again and try one more time.',
              vi: 'Chưa đúng rồi! Em hãy nghe lại và thử chọn thêm một lần nữa nhé.',
            }
          : { type: 'retry', en: 'Not quite! Try one more time.', vi: 'Chưa đúng rồi! Em hãy thử chọn lại một lần nữa nhé.' };
    } else {
      s.questionDone = true;
      s.questionFeedback = {
        type: 'wrong',
        en: `Good try! The correct answer is "${correct?.label ?? ''}".`,
        vi: `Cố gắng tốt lắm! Đáp án đúng là "${correct?.label ?? ''}".`,
      };
    }
    announce(s.questionFeedback.en);
    render();
  }

  function nextQuestion() {
    if (s.qIndex < d.task1.length - 1) {
      s.qIndex += 1;
      s.selectedOption = null;
      s.attemptCount = 0;
      s.wrongPicks = [];
      s.questionDone = false;
      s.questionFeedback = null;
    } else {
      s.stage = 'task2';
      s.orderItems = shuffleOrder(d.task2.correctOrder);
      s.task2Attempts = 0;
      s.task2Done = false;
      s.task2Feedback = null;
    }
    render();
    app.focus();
  }

  function moveOrderItem(from: number, to: number) {
    if (s.task2Done || to < 0 || to >= s.orderItems.length) return;
    const arr = [...s.orderItems];
    const [item] = arr.splice(from, 1);
    arr.splice(to, 0, item);
    s.orderItems = arr;
    s.task2Feedback = null;
    announce(`Moved ${item.text} to position ${to + 1} of ${arr.length}.`);
    render();
  }

  function checkOrder() {
    const correct = d.task2.correctOrder;
    if (s.orderItems.every((x, i) => x.id === correct[i].id)) {
      s.task2Score = 1;
      s.task2Done = true;
      s.task2Feedback = {
        type: 'correct',
        en: "Awesome! That is Anna's morning in the right order!",
        vi: 'Xuất sắc! Em đã sắp xếp đúng buổi sáng của Anna rồi!',
      };
      announce(s.task2Feedback.en);
      render();
      return;
    }
    s.task2Attempts += 1;
    if (s.task2Attempts === 1) {
      s.task2Feedback = {
        type: 'retry',
        en: 'Not quite in order yet! Try moving the cards once more.',
        vi: 'Thứ tự chưa đúng lắm! Em hãy thử sắp xếp lại một lần nữa nhé.',
      };
    } else {
      s.task2Done = true;
      s.orderItems = correct.map((x) => ({ ...x }));
      const seq = correct.map((x, i) => `${i + 1}. ${x.text}`).join(' → ');
      s.task2Feedback = { type: 'wrong', en: `Good try! The right order is: ${seq}.`, vi: `Cố gắng tốt lắm! Thứ tự đúng là: ${seq}.` };
    }
    announce(s.task2Feedback.en);
    render();
  }

  function restartLesson() {
    stopMain();
    stopTranscriptLine();
    s.stage = 'keywords';
    s.playsUsed = 0;
    s.audioError = '';
    s.qIndex = 0;
    s.selectedOption = null;
    s.attemptCount = 0;
    s.wrongPicks = [];
    s.questionDone = false;
    s.questionFeedback = null;
    s.task1Score = 0;
    s.orderItems = [];
    s.task2Attempts = 0;
    s.task2Done = false;
    s.task2Score = 0;
    s.task2Feedback = null;
    s.showTranscript = false;
    render();
    app.focus();
  }

  function bindOrderList() {
    const list = $('#order-list');
    if (!list || s.task2Done) return;
    list.querySelectorAll<HTMLElement>('.arrow-btn').forEach((b) => {
      b.addEventListener('click', () => {
        const idx = parseInt(b.dataset.idx || '0', 10);
        moveOrderItem(idx, b.dataset.move === 'up' ? idx - 1 : idx + 1);
      });
    });
    list.querySelectorAll<HTMLElement>('.order-card').forEach((card) => {
      card.addEventListener('dragstart', (e) => {
        s.draggingIndex = parseInt(card.dataset.idx || '0', 10);
        card.classList.add('is-dragging');
        if (e.dataTransfer) {
          e.dataTransfer.effectAllowed = 'move';
          e.dataTransfer.setData('text/plain', String(s.draggingIndex));
        }
      });
      card.addEventListener('dragover', (e) => {
        e.preventDefault();
        card.classList.add('is-drag-over');
      });
      card.addEventListener('dragleave', () => card.classList.remove('is-drag-over'));
      card.addEventListener('drop', (e) => {
        e.preventDefault();
        card.classList.remove('is-drag-over');
        const to = parseInt(card.dataset.idx || '0', 10);
        if (s.draggingIndex !== null && s.draggingIndex !== to) {
          const from = s.draggingIndex;
          s.draggingIndex = null;
          moveOrderItem(from, to);
        }
      });
      card.addEventListener('dragend', () => {
        s.draggingIndex = null;
        card.classList.remove('is-dragging');
        list.querySelectorAll('.order-card').forEach((c) => c.classList.remove('is-drag-over'));
      });
    });
    // Touch / pen dragging via the handle
    list.querySelectorAll<HTMLElement>('.drag-handle').forEach((handle) => {
      let from: number | null = null;
      const cardAt = (y: number) =>
        Array.from(list.querySelectorAll<HTMLElement>('.order-card')).find((c) => {
          const r = c.getBoundingClientRect();
          return y >= r.top && y <= r.bottom;
        });
      handle.addEventListener('pointerdown', (e) => {
        if (e.pointerType === 'mouse') return;
        const card = handle.closest<HTMLElement>('.order-card');
        if (!card) return;
        from = parseInt(card.dataset.idx || '0', 10);
        card.classList.add('is-dragging');
        handle.setPointerCapture(e.pointerId);
      });
      handle.addEventListener('pointermove', (e) => {
        if (from === null) return;
        list.querySelectorAll('.order-card').forEach((c) => c.classList.remove('is-drag-over'));
        cardAt(e.clientY)?.classList.add('is-drag-over');
      });
      handle.addEventListener('pointerup', (e) => {
        if (from === null) return;
        const target = cardAt(e.clientY);
        list.querySelectorAll('.order-card').forEach((c) => c.classList.remove('is-dragging', 'is-drag-over'));
        const f = from;
        from = null;
        if (target) {
          const to = parseInt(target.dataset.idx || '0', 10);
          if (f !== to) moveOrderItem(f, to);
        }
      });
    });
  }

  // ======================= Dictation =======================
  function isDictDone(id: string, mode: DictationMode) {
    const p = progress.dictation.sentences[id];
    if (!p) return false;
    return mode === 'missing' ? p.missingDone : mode === 'full' ? p.fullDone : p.progressiveDone;
  }

  function diffView(r: DiffResult, customEn?: string) {
    const perfect = r.accuracy === 100 && r.correctCount === r.totalTarget;
    const cls = perfect ? 'is-correct' : r.accuracy >= 60 ? 'is-retry' : 'is-wrong';
    const icon = perfect ? '✓' : r.accuracy >= 60 ? '↻' : '✗';
    const en =
      customEn ?? (perfect ? 'Excellent! Every word matches!' : 'Nice try! Check the highlighted words below or click Show Answer.');
    const vi = perfect
      ? 'Tuyệt vời! Em đã viết đúng tất cả các từ!'
      : 'Cố gắng tốt lắm! Em hãy xem các từ được đánh dấu bên dưới hoặc bấm Show Answer nhé.';
    const tokens = r.aligned
      .map((t) =>
        t.type === 'correct'
          ? `<span class="diff-token is-correct">✓ ${E(t.text)}</span>`
          : t.type === 'missing'
            ? `<span class="diff-token is-missing">+ ${E(t.target)} <small>(missing)</small></span>`
            : t.type === 'wrong'
              ? `<span class="diff-token is-wrong">✗ <span class="diff-strike">${E(t.user)}</span> → ${E(t.expected)}</span>`
              : `<span class="diff-token is-extra">− <span class="diff-strike">${E(t.user)}</span> <small>(extra)</small></span>`,
      )
      .join('');
    return `
      <div class="feedback-box ${cls}" role="status" aria-live="polite">
        <div class="feedback-icon" aria-hidden="true">${icon}</div>
        <div>
          <div>${E(en)}</div>
          <span class="feedback-vi">${E(vi)}</span>
        </div>
      </div>

      <div class="diff-result-card">
        <div class="diff-stats">
          <div class="stat-pill">✓ Correct words: ${r.correctCount} / ${r.totalTarget}</div>
          <div class="stat-pill">★ Accuracy: ${r.accuracy}%</div>
        </div>
        <div class="diff-tokens">${tokens || '<em>No words entered.</em>'}</div>
        <div class="diff-legend">
          <span>✓ Correct (Đúng)</span>
          <span>✗ Wrong (Sai)</span>
          <span>+ Missing (Thiếu)</span>
          <span>− Extra (Thừa)</span>
        </div>
      </div>
    `;
  }

  function answerReveal(label: string, speaker: string, text: string, vi: string) {
    return `
            <div class="answer-reveal-box" role="region" aria-label="Correct transcript">
              <div>✓ ${label} (${E(speaker)}): <strong>${E(text)}</strong></div>
              <span class="feedback-vi">${vi}</span>
            </div>
          `;
  }

  function viewDictation() {
    const dc = s.dictation;
    const mode = dc.mode;
    const idx = dc.currentIndex;
    const item = dc.items[idx];
    const line = d.transcript[idx];
    const speed = item.speed;
    const limit = dc.replayLimit;
    const unlimited = limit === 0;
    const used = item.playsUsed[speed];
    const left = unlimited ? Infinity : Math.max(0, limit - used);
    const doneCount = d.transcript.filter((l) => isDictDone(l.id, mode)).length;
    const donePct = Math.round((doneCount / total) * 100);

    let dots = '';
    if (!unlimited)
      for (let i = 0; i < limit; i++)
        dots += `<span class="counter-dot ${i >= left ? 'is-used' : ''}" aria-hidden="true"></span>`;

    const pills = d.transcript
      .map((l, i) => {
        const done = isDictDone(l.id, mode);
        const locked = mode === 'progressive' && i > dc.progressiveUnlockedUpTo;
        return `
          <button
            type="button"
            class="sentence-pill ${i === idx ? 'is-current' : ''} ${done ? 'is-done' : ''} ${locked ? 'is-locked' : ''}"
            data-dict-jump="${i}"
            ${locked ? 'disabled' : ''}
            aria-label="Sentence ${i + 1}${done ? ', completed' : locked ? ', locked' : ''}"
          >${locked ? `🔒 ${i + 1}` : `${i + 1}${done ? ' ✓' : ''}`}</button>
        `;
      })
      .join('');

    const seg = getSegment(line, speed);
    const canPlay = !!seg && (dc.isPaused || unlimited || left > 0);
    const canReplay = !!seg && (unlimited || left > 0);
    const limitOptions = d.dictationSettings.replayLimitOptions
      .map(
        (v) =>
          `<option value="${v}" ${v === limit ? 'selected' : ''}>${v === 0 ? 'Unlimited (Không giới hạn)' : `${v} plays (${v} lượt)`}</option>`,
      )
      .join('');

    let body = '';
    if (mode === 'missing') {
      const parts = buildCloze(line)
        .map((p) => {
          if (p.kind === 'text') return `<span>${E(p.text)}</span>`;
          const val = item.clozeInputs[p.blankIndex] ?? '';
          const res = item.clozeChecked ? item.clozeResult?.items[p.blankIndex] : null;
          const cls = res ? (res.isCorrect ? 'cloze-input is-correct' : 'cloze-input is-wrong') : 'cloze-input';
          const ph = dc.showFirstLetterHints ? p.firstLetterHint : '______';
          return `
            <span class="cloze-blank-wrap">
              ${p.prefix ? `<span>${E(p.prefix)}</span>` : ''}
              <input
                type="text"
                class="${cls}"
                data-cloze-idx="${p.blankIndex}"
                value="${E(val)}"
                placeholder="${E(ph)}"
                aria-label="Missing word ${p.blankIndex + 1}${dc.showFirstLetterHints ? `, hint ${p.firstLetterHint}` : ''}"
                autocomplete="off"
                spellcheck="false"
              />
              ${p.suffix ? `<span>${E(p.suffix)}</span>` : ''}
            </span>
          `;
        })
        .join(' ');
      let fb = '';
      if (item.clozeChecked && item.clozeResult) {
        const r = item.clozeResult;
        const all = r.correctCount === r.totalBlanks;
        fb = `
          <div class="feedback-box ${all ? 'is-correct' : 'is-retry'}" role="status" aria-live="polite">
            <div class="feedback-icon" aria-hidden="true">${all ? '✓' : '↻'}</div>
            <div>
              <div>${all ? `Awesome! You filled all ${r.totalBlanks} missing word(s) correctly (${r.accuracy}%)!` : `You got ${r.correctCount} / ${r.totalBlanks} words right (${r.accuracy}%). Fix the red boxes or show the answer.`}</div>
              <span class="feedback-vi">${all ? 'Tuyệt vời! Em đã điền đúng tất cả các từ còn thiếu!' : `Em đã điền đúng ${r.correctCount}/${r.totalBlanks} từ. Hãy sửa các ô màu đỏ hoặc xem đáp án nhé.`}</span>
            </div>
          </div>
        `;
      } else if (dc.emptyWarning) {
        fb = warnBox('Please fill in at least one missing word before checking!', 'Em hãy điền từ vào ô trống trước khi kiểm tra nhé!');
      }
      const reveal =
        item.clozeChecked && item.clozeShowAnswer
          ? answerReveal('Full sentence', line.speaker, line.text, 'Đáp án đầy đủ trong bài nghe')
          : '';
      body = `
        <div class="instruction-en" style="margin-bottom:8px;">
          Fill in the missing words (${E(line.speaker)}):
          <span class="btn-vi">(Nghe và điền các từ còn thiếu)</span>
        </div>
        <div class="cloze-sentence-box">${parts}</div>
        ${fb}
        ${reveal}
        <div class="action-row">
          <button type="button" class="btn btn-yellow" id="dict-cloze-check">
            <span class="btn-row">✓ Check Immediately</span>
            <span class="btn-vi">Kiểm tra ngay</span>
          </button>
          ${
            item.clozeChecked
              ? `
            <button type="button" class="btn btn-lavender" id="dict-cloze-show">
              <span class="btn-row">👁 ${item.clozeShowAnswer ? 'Hide Answer' : 'Show Answer'}</span>
              <span class="btn-vi">${item.clozeShowAnswer ? 'Ẩn đáp án' : 'Xem đáp án'}</span>
            </button>
          `
              : ''
          }
          <button type="button" class="btn btn-pink" id="dict-cloze-retry">
            <span class="btn-row">↻ Retry</span>
            <span class="btn-vi">Làm lại câu này</span>
          </button>
        </div>
      `;
    } else if (mode === 'full') {
      let fb = '';
      if (item.hasChecked && item.diffResult) fb = diffView(item.diffResult);
      else if (dc.emptyWarning)
        fb = warnBox('Please type what you hear before checking!', 'Em hãy nhập câu nghe được vào ô trống trước khi kiểm tra nhé!');
      const reveal =
        item.hasChecked && item.showAnswer
          ? answerReveal('Correct sentence', line.speaker, line.text, 'Đáp án chính xác trong bài nghe')
          : '';
      body = `
        <label for="dictation-input" class="instruction-en" style="display:block; margin-bottom:6px;">
          Type the full sentence ${E(line.speaker)} says: <span class="btn-vi">(Nhập trọn câu ${E(line.speaker)} nói)</span>
        </label>
        <textarea
          id="dictation-input"
          class="dictation-textarea"
          placeholder="Type here... / Gõ trọn câu em nghe được tại đây..."
        >${E(item.userInput)}</textarea>

        ${fb}
        ${reveal}

        <div class="action-row">
          <button type="button" class="btn btn-yellow" id="dict-btn-check">
            <span class="btn-row">✓ Check Answer</span>
            <span class="btn-vi">Kiểm tra đáp án</span>
          </button>

          ${
            item.hasChecked
              ? `
            <button type="button" class="btn btn-lavender" id="dict-btn-show">
              <span class="btn-row">👁 ${item.showAnswer ? 'Hide Answer' : 'Show Answer'}</span>
              <span class="btn-vi">${item.showAnswer ? 'Ẩn đáp án' : 'Xem đáp án đúng'}</span>
            </button>
          `
              : ''
          }

          <button type="button" class="btn btn-pink" id="dict-btn-retry">
            <span class="btn-row">↻ Retry</span>
            <span class="btn-vi">Làm lại câu này</span>
          </button>
        </div>
      `;
    } else {
      const split = splitProgressive(line);
      const phraseStage = item.progStage === 'phrase';
      const phraseGood = item.progPhraseChecked && item.progPhraseResult && item.progPhraseResult.accuracy >= 80;
      const done = isDictDone(line.id, 'progressive');
      let inner = '';
      if (phraseStage) {
        const fb =
          item.progPhraseChecked && item.progPhraseResult
            ? diffView(
                item.progPhraseResult,
                item.progPhraseResult.accuracy === 100
                  ? 'Great phrase! Now advance to the complete sentence.'
                  : 'Check the phrase words below, retry, or continue to the full sentence.',
              )
            : dc.emptyWarning
              ? warnBox('Please type the short phrase you hear!', 'Em hãy gõ cụm từ ngắn nghe được nhé!')
              : '';
        inner = `
          <div class="progressive-scaffold">
            <span class="speaker-tag ${line.speaker === 'Minh' ? 'is-minh' : 'is-anna'}">${E(line.speaker)}</span>
            <span> ${E(split.before)}</span>
            <span class="progressive-blank-slot">[ Type short phrase / Gõ cụm từ ]</span>
            <span>${E(split.after)}</span>
          </div>

          <label for="prog-phrase-input" class="instruction-en" style="display:block; margin-bottom:6px;">
            Step 1 — Type the short phrase: <span class="btn-vi">(Bước 1 — Nghe và gõ cụm từ ngắn)</span>
          </label>
          <input
            type="text"
            id="prog-phrase-input"
            class="dictation-textarea"
            style="min-height:56px;"
            value="${E(item.progPhraseInput)}"
            placeholder="Type the short phrase... / Gõ cụm từ ngắn..."
          />

          ${fb}

          <div class="action-row">
            <button type="button" class="btn btn-yellow" id="prog-check-phrase">
              <span class="btn-row">✓ Check Phrase</span>
              <span class="btn-vi">Kiểm tra cụm từ</span>
            </button>
            <button type="button" class="btn btn-primary" id="prog-to-sentence">
              <span class="btn-row">${phraseGood ? 'Step 2: Full Sentence →' : 'Continue to Full Sentence →'}</span>
              <span class="btn-vi">Chuyển sang chép trọn câu</span>
            </button>
          </div>
        `;
      } else {
        const fb =
          item.progSentenceChecked && item.progSentenceResult
            ? diffView(item.progSentenceResult)
            : dc.emptyWarning
              ? warnBox('Please type the complete sentence before checking!', 'Em hãy gõ trọn câu trước khi kiểm tra nhé!')
              : '';
        const reveal =
          item.progSentenceChecked && item.progShowAnswer
            ? answerReveal('Full sentence', line.speaker, line.text, 'Đáp án trọn câu')
            : '';
        inner = `
          <label for="prog-sentence-input" class="instruction-en" style="display:block; margin-bottom:6px;">
            Step 2 — Now type the complete sentence: <span class="btn-vi">(Bước 2 — Chép hoàn chỉnh cả câu)</span>
          </label>
          <textarea
            id="prog-sentence-input"
            class="dictation-textarea"
            placeholder="Type the complete sentence... / Gõ hoàn chỉnh cả câu..."
          >${E(item.progSentenceInput)}</textarea>

          ${fb}
          ${reveal}

          <div class="action-row">
            <button type="button" class="btn btn-yellow" id="prog-check-sentence">
              <span class="btn-row">✓ Check Full Sentence</span>
              <span class="btn-vi">Kiểm tra cả câu</span>
            </button>
            ${
              item.progSentenceChecked
                ? `
              <button type="button" class="btn btn-lavender" id="prog-show-answer">
                <span class="btn-row">👁 ${item.progShowAnswer ? 'Hide Answer' : 'Show Answer'}</span>
                <span class="btn-vi">${item.progShowAnswer ? 'Ẩn đáp án' : 'Xem đáp án'}</span>
              </button>
            `
                : ''
            }
            <button type="button" class="btn btn-pink" id="prog-retry">
              <span class="btn-row">↻ Retry Sentence</span>
              <span class="btn-vi">Làm lại từ Bước 1</span>
            </button>
          </div>
        `;
      }
      const hasNext = idx < total - 1;
      body = `
        <div class="progressive-step-banner">
          <div class="progressive-steps-row">
            <span class="prog-step-chip ${phraseStage ? 'is-active' : 'is-done'}">1. Short Phrase (Cụm từ ngắn)</span>
            <span class="prog-step-chip ${phraseStage ? '' : done ? 'is-done' : 'is-active'}">2. Complete Sentence (Cả câu)</span>
          </div>
          <div class="instruction-vi" style="margin:0;">
            Start with the short phrase, then write the full sentence. Complete or choose "Continue &amp; Unlock Next" to unlock Sentence ${Math.min(total, idx + 2)}.
          </div>
        </div>

        ${inner}

        ${
          hasNext
            ? `
          <div style="margin-top:12px;">
            <button type="button" class="btn btn-sky btn-full" id="prog-unlock-next">
              <span class="btn-row">${done ? `Next Sentence (${idx + 2}) →` : `Continue & Unlock Sentence ${idx + 2} →`}</span>
              <span class="btn-vi">${done ? `Chuyển sang câu ${idx + 2}` : `Tiếp tục và mở khóa câu ${idx + 2}`}</span>
            </button>
          </div>
        `
            : ''
        }
      `;
    }

    const normalLeft = unlimited ? '∞' : `${Math.max(0, limit - item.playsUsed.normal)}/${limit}`;
    const slowLeft = unlimited ? '∞' : `${Math.max(0, limit - item.playsUsed.slow)}/${limit}`;
    const status = dc.isPlaying
      ? `Playing sentence (${s.playbackRate}x)…`
      : dc.isPaused
        ? 'Paused'
        : !unlimited && left === 0
          ? '0 plays left for this track'
          : 'Ready';

    return `
      <section class="stage-card">
        <div class="question-meta">
          ✍️ Smart Dictation • 3 Practice Modes (Nghe &amp; Chép chính tả thông minh)
        </div>

        <div class="mode-switcher" role="tablist" aria-label="Dictation modes">
          <button type="button" role="tab" aria-selected="${mode === 'missing'}" class="mode-btn ${mode === 'missing' ? 'is-active' : ''}" data-dict-mode="missing">
            <span>Mode A: Missing Words</span>
            <span class="btn-vi">Điền từ còn thiếu</span>
          </button>
          <button type="button" role="tab" aria-selected="${mode === 'full'}" class="mode-btn ${mode === 'full' ? 'is-active' : ''}" data-dict-mode="full">
            <span>Mode B: Full Sentence</span>
            <span class="btn-vi">Chép trọn câu</span>
          </button>
          <button type="button" role="tab" aria-selected="${mode === 'progressive'}" class="mode-btn ${mode === 'progressive' ? 'is-active' : ''}" data-dict-mode="progressive">
            <span>Mode C: Progressive</span>
            <span class="btn-vi">Chép tăng dần (Cụm → Câu)</span>
          </button>
        </div>

        <div class="settings-bar">
          <div class="settings-control">
            <label for="dict-replay-limit">Replay limit / Giới hạn nghe:</label>
            <select id="dict-replay-limit" class="settings-select">
              ${limitOptions}
            </select>
          </div>

          ${
            mode === 'missing'
              ? `
            <label class="hint-toggle-label">
              <input type="checkbox" id="dict-hint-toggle" ${dc.showFirstLetterHints ? 'checked' : ''} />
              <span>💡 First-letter hints (Gợi ý chữ cái đầu)</span>
            </label>
          `
              : '<span class="instruction-vi" style="margin:0;">Ignores capitalization &amp; minor punctuation</span>'
          }
        </div>

        <div class="module-progress-box">
          <div class="module-progress-top">
            <span>Sentence ${idx + 1} of ${total} (${E(line.speaker)})</span>
            <span>Completed in this mode: <strong>${doneCount} / ${total}</strong> (${donePct}%)</span>
          </div>
          <div class="progress-track" aria-hidden="true">
            <div class="progress-fill" style="width: ${donePct}%"></div>
          </div>
          <div class="sentence-pills" aria-label="Choose sentence">${pills}</div>
        </div>

        ${teacherFlag(idx, speed)}

        <div class="audio-panel is-compact">
          <div class="audio-top-row">
            <strong>Sentence ${idx + 1} Audio / Âm thanh câu ${idx + 1}</strong>
            <div class="play-counter" aria-live="polite">
              <span>${speed === 'normal' ? 'Normal' : 'Slow'} left: <strong>${unlimited ? 'Unlimited' : `${left} / ${limit}`}</strong></span>
              ${unlimited ? '' : `<span class="counter-dots">${dots}</span>`}
            </div>
          </div>

          <div class="speed-switch-row" role="group" aria-label="Audio track">
            <button type="button" class="speed-btn ${speed === 'normal' ? 'is-active' : ''}" id="dict-speed-normal">
              <span>🔊 Normal (${normalLeft})</span>
              <span class="btn-vi">Bản tốc độ bình thường</span>
            </button>
            <button type="button" class="speed-btn ${speed === 'slow' ? 'is-active' : ''}" id="dict-speed-slow">
              <span>🐢 Slow (${slowLeft})</span>
              <span class="btn-vi">Bản tốc độ chậm</span>
            </button>
          </div>

          <div class="audio-controls-3">
            <button type="button" class="btn btn-primary" id="dict-btn-play" ${dc.isPlaying || !canPlay ? 'disabled' : ''}>
              <span class="btn-row">▶ ${dc.isPaused ? 'Resume' : 'Play'}</span>
              <span class="btn-vi">${dc.isPaused ? 'Nghe tiếp' : 'Nghe câu này'}</span>
            </button>
            <button type="button" class="btn btn-yellow" id="dict-btn-pause" ${dc.isPlaying ? '' : 'disabled'}>
              <span class="btn-row">⏸ Pause</span>
              <span class="btn-vi">Tạm dừng</span>
            </button>
            <button type="button" class="btn btn-sky" id="dict-btn-replay" ${canReplay ? '' : 'disabled'}>
              <span class="btn-row">↻ Replay</span>
              <span class="btn-vi">Nghe lại từ đầu</span>
            </button>
          </div>

          ${rateBar('dictation')}

          <div class="audio-progress-wrap">
            <div class="audio-status-row">
              <span>${status}</span>
              <span id="dict-time-label">${fmt(dc.currentTime)} / ${fmt(dc.duration)}</span>
            </div>
            <div class="progress-track" aria-hidden="true">
              <div class="progress-fill" id="dict-progress-fill" style="width: ${dc.duration > 0 ? Math.min(100, (dc.currentTime / dc.duration) * 100) : 0}%"></div>
            </div>
          </div>

          ${
            dc.audioError
              ? `
            <div class="audio-error" role="alert">
              Oops! Could not load <strong>${E(dc.audioError)}</strong>. Please check that the audio file exists.
              <span class="feedback-vi">Ôi! Không mở được tệp <strong>${E(dc.audioError)}</strong>.</span>
            </div>
          `
              : ''
          }
        </div>

        ${body}

        <div class="nav-prev-next">
          <button type="button" class="btn btn-neutral" id="dict-prev" ${idx === 0 ? 'disabled' : ''}>
            <span class="btn-row">← Previous</span>
            <span class="btn-vi">Câu trước</span>
          </button>
          <button type="button" class="btn btn-neutral" id="dict-next" ${idx === total - 1 || (mode === 'progressive' && idx + 1 > dc.progressiveUnlockedUpTo) ? 'disabled' : ''}>
            <span class="btn-row">Next →</span>
            <span class="btn-vi">Câu tiếp theo</span>
          </button>
        </div>
      </section>
    `;
  }

  function bindDictation() {
    const dc = s.dictation;
    const idx = dc.currentIndex;
    const item = dc.items[idx];
    const line = d.transcript[idx];
    bindRateBar();

    app.querySelectorAll<HTMLElement>('[data-dict-mode]').forEach((b) => {
      b.addEventListener('click', () => {
        const m = b.dataset.dictMode as DictationMode;
        if (dc.mode === m) return;
        pauseSegment(dictPlayer);
        dc.isPlaying = false;
        dc.isPaused = false;
        dc.emptyWarning = false;
        dc.mode = m;
        if (m === 'progressive' && dc.currentIndex > dc.progressiveUnlockedUpTo) dc.currentIndex = dc.progressiveUnlockedUpTo;
        persist();
        render();
      });
    });

    const limitSel = $<HTMLSelectElement>('#dict-replay-limit');
    limitSel?.addEventListener('change', () => {
      dc.replayLimit = parseInt(limitSel.value, 10);
      persist();
      render();
    });

    const hint = $<HTMLInputElement>('#dict-hint-toggle');
    hint?.addEventListener('change', () => {
      dc.showFirstLetterHints = hint.checked;
      render();
    });

    const setSpeed = (t: Track) => {
      if (item.speed === t) return;
      pauseSegment(dictPlayer);
      dc.isPlaying = false;
      dc.isPaused = false;
      dc.currentTime = 0;
      dc.duration = 0;
      item.speed = t;
      render();
    };
    $('#dict-speed-normal')?.addEventListener('click', () => setSpeed('normal'));
    $('#dict-speed-slow')?.addEventListener('click', () => setSpeed('slow'));

    const hasPlaysLeft = (t: Track) => dc.replayLimit === 0 || item.playsUsed[t] < dc.replayLimit;
    const onErr = (name: string) => {
      dc.isPlaying = false;
      dc.isPaused = false;
      dc.audioError = name;
      render();
    };
    const startFresh = (t: Track, seg: { start: number; end: number }) =>
      playSegment(dictPlayer, trackSrc(t), seg.start, seg.end, false, s.playbackRate, () => {
        item.playsUsed[t] += 1;
        dc.isPlaying = true;
        dc.isPaused = false;
        render();
      }, onErr);

    $('#dict-btn-play')?.addEventListener('click', () => {
      const t = item.speed;
      const seg = getSegment(line, t);
      if (!seg) return;
      dc.audioError = '';
      if (dc.isPaused) {
        playSegment(dictPlayer, trackSrc(t), seg.start, seg.end, true, s.playbackRate, () => {
          dc.isPlaying = true;
          dc.isPaused = false;
          render();
        }, onErr);
      } else if (hasPlaysLeft(t)) startFresh(t, seg);
    });
    $('#dict-btn-pause')?.addEventListener('click', () => {
      if (!dc.isPlaying) return;
      pauseSegment(dictPlayer);
      dc.isPlaying = false;
      dc.isPaused = true;
      render();
    });
    $('#dict-btn-replay')?.addEventListener('click', () => {
      const t = item.speed;
      const seg = getSegment(line, t);
      if (!seg || !hasPlaysLeft(t)) return;
      dc.audioError = '';
      pauseSegment(dictPlayer);
      startFresh(t, seg);
    });

    if (dc.mode === 'missing') {
      app.querySelectorAll<HTMLInputElement>('[data-cloze-idx]').forEach((inp) => {
        inp.addEventListener('input', () => {
          item.clozeInputs[parseInt(inp.dataset.clozeIdx || '0', 10)] = inp.value;
          dc.emptyWarning = false;
        });
      });
      $('#dict-cloze-check')?.addEventListener('click', () => {
        if (!item.clozeInputs.some((v) => v.trim().length > 0)) {
          dc.emptyWarning = true;
          render();
          return;
        }
        dc.emptyWarning = false;
        const r = checkCloze(buildCloze(line), item.clozeInputs);
        item.clozeChecked = true;
        item.clozeResult = r;
        const p = progress.dictation.sentences[line.id];
        p.missingDone = true;
        p.missingBestAccuracy = Math.max(p.missingBestAccuracy, r.accuracy);
        persist();
        announce(`Checked missing words. Score ${r.accuracy} percent.`);
        render();
      });
      $('#dict-cloze-show')?.addEventListener('click', () => {
        item.clozeShowAnswer = !item.clozeShowAnswer;
        render();
      });
      $('#dict-cloze-retry')?.addEventListener('click', () => {
        item.clozeInputs = item.clozeInputs.map(() => '');
        item.clozeChecked = false;
        item.clozeResult = null;
        item.clozeShowAnswer = false;
        dc.emptyWarning = false;
        render();
      });
    }

    if (dc.mode === 'full') {
      const ta = $<HTMLTextAreaElement>('#dictation-input');
      ta?.addEventListener('input', () => {
        item.userInput = ta.value;
        dc.emptyWarning = false;
      });
      $('#dict-btn-check')?.addEventListener('click', () => {
        if (!item.userInput.trim()) {
          dc.emptyWarning = true;
          render();
          return;
        }
        dc.emptyWarning = false;
        item.hasChecked = true;
        item.diffResult = diffWords(item.userInput, line.text);
        const p = progress.dictation.sentences[line.id];
        p.fullDone = true;
        p.fullBestAccuracy = Math.max(p.fullBestAccuracy, item.diffResult.accuracy);
        persist();
        announce(`Checked sentence ${idx + 1}. Accuracy ${item.diffResult.accuracy} percent.`);
        render();
      });
      $('#dict-btn-show')?.addEventListener('click', () => {
        item.showAnswer = !item.showAnswer;
        render();
      });
      $('#dict-btn-retry')?.addEventListener('click', () => {
        item.userInput = '';
        item.hasChecked = false;
        item.showAnswer = false;
        item.diffResult = null;
        dc.emptyWarning = false;
        render();
        $('#dictation-input')?.focus();
      });
    }

    if (dc.mode === 'progressive') {
      const phraseInp = $<HTMLInputElement>('#prog-phrase-input');
      phraseInp?.addEventListener('input', () => {
        item.progPhraseInput = phraseInp.value;
        dc.emptyWarning = false;
      });
      const sentInp = $<HTMLTextAreaElement>('#prog-sentence-input');
      sentInp?.addEventListener('input', () => {
        item.progSentenceInput = sentInp.value;
        dc.emptyWarning = false;
      });
      $('#prog-check-phrase')?.addEventListener('click', () => {
        if (!item.progPhraseInput.trim()) {
          dc.emptyWarning = true;
          render();
          return;
        }
        dc.emptyWarning = false;
        item.progPhraseChecked = true;
        item.progPhraseResult = diffWords(item.progPhraseInput, line.progressivePhrase);
        announce(`Phrase accuracy ${item.progPhraseResult.accuracy} percent.`);
        render();
      });
      $('#prog-to-sentence')?.addEventListener('click', () => {
        item.progStage = 'sentence';
        dc.emptyWarning = false;
        render();
      });
      $('#prog-check-sentence')?.addEventListener('click', () => {
        if (!item.progSentenceInput.trim()) {
          dc.emptyWarning = true;
          render();
          return;
        }
        dc.emptyWarning = false;
        item.progSentenceChecked = true;
        item.progSentenceResult = diffWords(item.progSentenceInput, line.text);
        const p = progress.dictation.sentences[line.id];
        p.progressiveDone = true;
        p.progressiveBestAccuracy = Math.max(p.progressiveBestAccuracy, item.progSentenceResult.accuracy);
        if (idx + 1 < total && dc.progressiveUnlockedUpTo < idx + 1) dc.progressiveUnlockedUpTo = idx + 1;
        persist();
        announce(`Progressive sentence ${idx + 1} checked. Accuracy ${item.progSentenceResult.accuracy} percent.`);
        render();
      });
      $('#prog-show-answer')?.addEventListener('click', () => {
        item.progShowAnswer = !item.progShowAnswer;
        render();
      });
      $('#prog-retry')?.addEventListener('click', () => {
        item.progStage = 'phrase';
        item.progPhraseInput = '';
        item.progPhraseChecked = false;
        item.progPhraseResult = null;
        item.progSentenceInput = '';
        item.progSentenceChecked = false;
        item.progSentenceResult = null;
        item.progShowAnswer = false;
        dc.emptyWarning = false;
        render();
      });
      $('#prog-unlock-next')?.addEventListener('click', () => {
        const next = Math.min(total - 1, idx + 1);
        if (dc.progressiveUnlockedUpTo < next) {
          dc.progressiveUnlockedUpTo = next;
          persist();
        }
        goTo(next);
      });
    }

    const goTo = (i: number) => {
      if (i < 0 || i >= total) return;
      if (dc.mode === 'progressive' && i > dc.progressiveUnlockedUpTo) return;
      pauseSegment(dictPlayer);
      dc.isPlaying = false;
      dc.isPaused = false;
      dc.currentTime = 0;
      dc.duration = 0;
      dc.emptyWarning = false;
      dc.audioError = '';
      dc.currentIndex = i;
      render();
    };
    $('#dict-prev')?.addEventListener('click', () => goTo(idx - 1));
    $('#dict-next')?.addEventListener('click', () => goTo(idx + 1));
    app.querySelectorAll<HTMLElement>('[data-dict-jump]').forEach((b) => {
      b.addEventListener('click', () => goTo(parseInt(b.dataset.dictJump || '0', 10)));
    });
  }

  // ======================= Shadowing =======================
  function viewShadowing() {
    const sh = s.shadowing;
    const idx = sh.currentIndex;
    const item = sh.items[idx];
    const line = d.transcript[idx];
    const doneCount = sh.items.filter((x) => x.completed).length;
    const donePct = Math.round((doneCount / total) * 100);
    const pills = sh.items
      .map(
        (x, i) => `
      <button
        type="button"
        class="sentence-pill ${i === idx ? 'is-current' : ''} ${x.completed ? 'is-done' : ''}"
        data-shadow-jump="${i}"
        aria-label="Sentence ${i + 1}${x.completed ? ', completed' : ''}"
      >${i + 1}${x.completed ? ' ✓' : ''}</button>
    `,
      )
      .join('');
    const step = d.shadowingSequence[item.activeStepIndex] ?? d.shadowingSequence[0];
    const steps = d.shadowingSequence
      .map((st, i) => {
        const done =
          (i === 0 && item.hasListenedSample) ||
          (i === 3 && item.hasRecorded) ||
          (i === 4 && item.hasPlayedRecording) ||
          (i === 5 && item.completed) ||
          i < item.activeStepIndex;
        return `
          <button
            type="button"
            class="seq-step ${i === item.activeStepIndex ? 'is-active' : done ? 'is-done' : ''}"
            data-seq-step="${i}"
          >
            ${st.stepNumber}. ${E(st.label)}
            <span class="seq-vi">${E(st.vi)}</span>
          </button>
        `;
      })
      .join('');

    let micErr = '';
    if (sh.micError) {
      let en = sh.micError;
      let vi = 'Vui lòng kiểm tra kết nối micro và thử lại.';
      if (sh.micError === 'PERMISSION_DENIED') {
        en = 'Microphone permission was denied. Please allow microphone access in your browser settings and try again.';
        vi = 'Trình duyệt chưa được cấp quyền Micro. Em hãy cho phép dùng Micro trong cài đặt trình duyệt rồi bấm Record lại nhé.';
      } else if (sh.micError === 'NO_MIC') {
        en = 'No microphone was found on this device.';
        vi = 'Không tìm thấy micro trên thiết bị này.';
      }
      micErr = `
        <div class="audio-error" role="alert">
          ${E(en)}
          <span class="feedback-vi">${E(vi)}</span>
        </div>
      `;
    }

    const bars = Array.from(
      { length: 12 },
      (_, i) =>
        `<span class="wave-bar" style="height:${sh.isRecording ? 14 : item.recordingUrl ? 12 + (i % 3) * 6 : 8}px"></span>`,
    ).join('');

    const checklist = d.shadowingChecklist
      .map((c) => {
        const on = !!item.checks[c.key];
        return `
          <label class="check-row ${on ? 'is-checked' : ''}">
            <input type="checkbox" data-shadow-check="${c.key}" ${on ? 'checked' : ''} />
            <div>
              <span class="check-label-main">${E(c.label)}</span>
              <span class="check-label-vi">${E(c.vi)}</span>
            </div>
          </label>
        `;
      })
      .join('');

    const fb = sh.feedbackMsg
      ? `
        <div class="feedback-box is-correct" role="status" aria-live="polite">
          <div class="feedback-icon" aria-hidden="true">✓</div>
          <div>
            <div>${E(sh.feedbackMsg.en)}</div>
            <span class="feedback-vi">${E(sh.feedbackMsg.vi)}</span>
          </div>
        </div>
      `
      : '';

    const seg = getSegment(line, item.speed);
    return `
      <section class="stage-card">
        <div class="question-meta">
          🎤 Shadowing Studio • Listen and Speak (Phòng luyện nói nhại)
        </div>

        <div class="sequence-card" aria-label="Shadowing practice sequence">
          <div class="module-progress-top" style="margin-bottom:8px;">
            <span>Practice Sequence / Quy trình 6 bước:</span>
            <span>Listen → Notice → Repeat → Record → Listen Again → Self-assess</span>
          </div>
          <div class="sequence-grid">${steps}</div>
          <div class="sequence-tip-box">
            <strong>Step ${step.stepNumber} (${E(step.label)}):</strong>
            ${E(step.tipEn)}
            <span class="feedback-vi">${E(step.tipVi)}</span>
          </div>
        </div>

        <div class="module-progress-box">
          <div class="module-progress-top">
            <span>Sentence ${idx + 1} of ${total}</span>
            <span>Completed: <strong>${doneCount} / ${total}</strong> (${donePct}%)</span>
          </div>
          <div class="progress-track" aria-hidden="true">
            <div class="progress-fill is-pink" style="width: ${donePct}%"></div>
          </div>
          <div class="sentence-pills" aria-label="Choose sentence">${pills}</div>
        </div>

        ${teacherFlag(idx, item.speed)}

        <div class="sentence-prompt-card">
          <span class="speaker-tag ${line.speaker === 'Minh' ? 'is-minh' : 'is-anna'}">${E(line.speaker)}</span>
          <p class="shadow-sentence-text">${E(line.text)}</p>
        </div>

        <div class="audio-panel is-compact">
          <div class="audio-top-row">
            <strong>Sample Audio / Nghe câu mẫu</strong>
          </div>
          <div class="speed-switch-row" role="group" aria-label="Sample track">
            <button type="button" class="speed-btn ${item.speed === 'normal' ? 'is-active' : ''}" id="shadow-speed-normal">
              <span>🔊 Normal</span>
              <span class="btn-vi">Tốc độ bình thường</span>
            </button>
            <button type="button" class="speed-btn ${item.speed === 'slow' ? 'is-active' : ''}" id="shadow-speed-slow">
              <span>🐢 Slow</span>
              <span class="btn-vi">Tốc độ chậm</span>
            </button>
          </div>
          <div class="audio-controls-3">
            <button type="button" class="btn btn-primary" id="shadow-sample-play" ${!seg || sh.samplePlaying || sh.isRecording ? 'disabled' : ''}>
              <span class="btn-row">▶ ${sh.samplePaused ? 'Resume' : 'Play Sample'}</span>
              <span class="btn-vi">${sh.samplePaused ? 'Nghe tiếp' : 'Nghe mẫu'}</span>
            </button>
            <button type="button" class="btn btn-yellow" id="shadow-sample-pause" ${sh.samplePlaying ? '' : 'disabled'}>
              <span class="btn-row">⏸ Pause</span>
              <span class="btn-vi">Tạm dừng</span>
            </button>
            <button type="button" class="btn btn-sky" id="shadow-sample-replay" ${!seg || sh.isRecording ? 'disabled' : ''}>
              <span class="btn-row">↻ Replay</span>
              <span class="btn-vi">Nghe lại</span>
            </button>
          </div>

          ${rateBar('shadowing')}

          ${
            sh.sampleError
              ? `
            <div class="audio-error" role="alert">
              Oops! Could not load <strong>${E(sh.sampleError)}</strong>. Please check that the audio file exists.
              <span class="feedback-vi">Ôi! Không mở được tệp <strong>${E(sh.sampleError)}</strong>.</span>
            </div>
          `
              : ''
          }
        </div>

        <div class="recording-panel">
          <div class="recording-status-bar">
            <span class="rec-badge ${sh.isRecording ? 'is-recording' : ''}" aria-live="polite">
              <span class="rec-dot" aria-hidden="true"></span>
              ${sh.isRecording ? 'Recording… (Đang ghi âm…)' : item.recordingUrl ? '✓ Recording ready (Đã có bản ghi)' : 'Ready to record (Sẵn sàng ghi âm)'}
            </span>
            <strong id="rec-timer-label">${sh.isRecording ? fmt(sh.recordSeconds) : ''}</strong>
          </div>

          <div class="waveform-box" id="shadow-waveform" aria-hidden="true">
            ${bars}
          </div>

          <div class="rec-controls-grid">
            <button type="button" class="btn btn-coral" id="shadow-btn-record" ${sh.isRecording ? 'disabled' : ''}>
              <span class="btn-row">🎙 Record</span>
              <span class="btn-vi">Bắt đầu ghi âm</span>
            </button>
            <button type="button" class="btn btn-yellow" id="shadow-btn-stop" ${sh.isRecording ? '' : 'disabled'}>
              <span class="btn-row">⏹ Stop</span>
              <span class="btn-vi">Dừng ghi âm</span>
            </button>
            <button type="button" class="btn btn-primary" id="shadow-btn-play-rec" ${!item.recordingUrl || sh.isRecording ? 'disabled' : ''}>
              <span class="btn-row">${sh.isPlayingRecording ? '⏸ Pause Recording' : '▶ Play My Recording'}</span>
              <span class="btn-vi">${sh.isPlayingRecording ? 'Tạm dừng' : 'Nghe lại bản ghi'}</span>
            </button>
            <button type="button" class="btn btn-neutral" id="shadow-btn-delete-rec" ${!item.recordingUrl || sh.isRecording ? 'disabled' : ''}>
              <span class="btn-row">🗑 Delete Recording</span>
              <span class="btn-vi">Xóa bản ghi</span>
            </button>
          </div>

          ${micErr}
        </div>

        <div class="checklist-card">
          <h3 class="section-heading" style="font-size:1.15rem;">Self-Assessment Checklist / Tự đánh giá</h3>
          <p class="checklist-note">
            Listen to your recording and compare it with the sample audio, then tick what you did well.
            <strong>Note:</strong> This is a learner self-assessment activity — pronunciation is not automatically graded by AI.
            <br />
            <em>Nghe lại bản ghi của em, so sánh với câu mẫu và tự đánh dấu các tiêu chí. (Ứng dụng không tự động chấm điểm phát âm bằng AI.)</em>
          </p>
          <div class="checklist-items">
            ${checklist}
          </div>
        </div>

        ${fb}

        <div class="action-row">
          <button type="button" class="btn btn-primary" id="shadow-btn-complete">
            <span class="btn-row">✓ ${item.completed ? 'Completed!' : 'Complete Sentence'}</span>
            <span class="btn-vi">${item.completed ? 'Đã hoàn thành câu này' : 'Hoàn thành câu này'}</span>
          </button>
          <button type="button" class="btn btn-pink" id="shadow-btn-retry">
            <span class="btn-row">↻ Try Again</span>
            <span class="btn-vi">Luyện lại câu này</span>
          </button>
        </div>

        <div class="nav-prev-next">
          <button type="button" class="btn btn-neutral" id="shadow-prev" ${idx === 0 ? 'disabled' : ''}>
            <span class="btn-row">← Previous Sentence</span>
            <span class="btn-vi">Câu trước</span>
          </button>
          <button type="button" class="btn btn-neutral" id="shadow-next" ${idx === total - 1 ? 'disabled' : ''}>
            <span class="btn-row">Next Sentence →</span>
            <span class="btn-vi">Câu sau</span>
          </button>
        </div>
      </section>
    `;
  }

  function bindShadowing() {
    const sh = s.shadowing;
    const idx = sh.currentIndex;
    const item = sh.items[idx];
    const line = d.transcript[idx];
    bindRateBar();

    app.querySelectorAll<HTMLElement>('[data-seq-step]').forEach((b) => {
      b.addEventListener('click', () => {
        item.activeStepIndex = parseInt(b.dataset.seqStep || '0', 10);
        render();
      });
    });

    const setSpeed = (t: Track) => {
      if (item.speed === t) return;
      pauseSegment(shadowPlayer);
      sh.samplePlaying = false;
      sh.samplePaused = false;
      item.speed = t;
      render();
    };
    $('#shadow-speed-normal')?.addEventListener('click', () => setSpeed('normal'));
    $('#shadow-speed-slow')?.addEventListener('click', () => setSpeed('slow'));

    const playSample = (resume: boolean) => {
      const t = item.speed;
      const seg = getSegment(line, t);
      if (!seg) return;
      sh.sampleError = '';
      if (sh.isPlayingRecording) {
        recAudio.pause();
        sh.isPlayingRecording = false;
      }
      playSegment(
        shadowPlayer,
        trackSrc(t),
        seg.start,
        seg.end,
        resume,
        s.playbackRate,
        () => {
          sh.samplePlaying = true;
          sh.samplePaused = false;
          item.hasListenedSample = true;
          if (item.activeStepIndex === 0) item.activeStepIndex = 1;
          render();
        },
        (name) => {
          sh.samplePlaying = false;
          sh.samplePaused = false;
          sh.sampleError = name;
          render();
        },
      );
    };
    $('#shadow-sample-play')?.addEventListener('click', () => playSample(sh.samplePaused));
    $('#shadow-sample-pause')?.addEventListener('click', () => {
      if (!sh.samplePlaying) return;
      pauseSegment(shadowPlayer);
      sh.samplePlaying = false;
      sh.samplePaused = true;
      render();
    });
    $('#shadow-sample-replay')?.addEventListener('click', () => {
      pauseSegment(shadowPlayer);
      playSample(false);
    });
    $('#shadow-btn-record')?.addEventListener('click', () => void startRecording());
    $('#shadow-btn-stop')?.addEventListener('click', stopRecording);
    $('#shadow-btn-play-rec')?.addEventListener('click', toggleRecordingPlayback);
    $('#shadow-btn-delete-rec')?.addEventListener('click', () => deleteRecording(false));

    app.querySelectorAll<HTMLInputElement>('[data-shadow-check]').forEach((cb) => {
      cb.addEventListener('change', () => {
        const key = cb.dataset.shadowCheck as CriterionKey;
        item.checks[key] = cb.checked;
        item.activeStepIndex = 5;
        progress.shadowing.sentences[line.id].checks[key] = cb.checked;
        persist();
        render();
      });
    });

    $('#shadow-btn-complete')?.addEventListener('click', () => {
      item.completed = true;
      item.activeStepIndex = 5;
      progress.shadowing.sentences[line.id].completed = true;
      progress.shadowing.sentences[line.id].checks = { ...item.checks };
      persist();
      const ticked = Object.values(item.checks).filter(Boolean).length;
      sh.feedbackMsg = {
        en: `Great speaking practice! Sentence ${idx + 1} marked complete (${ticked}/5 self-checks ticked).`,
        vi: `Em luyện nói tốt lắm! Đã hoàn thành câu ${idx + 1} (đánh dấu ${ticked}/5 tiêu chí).`,
      };
      announce(sh.feedbackMsg.en);
      render();
    });

    $('#shadow-btn-retry')?.addEventListener('click', () => {
      deleteRecording(true);
      (Object.keys(item.checks) as CriterionKey[]).forEach((k) => {
        item.checks[k] = false;
      });
      item.completed = false;
      item.activeStepIndex = 0;
      progress.shadowing.sentences[line.id].completed = false;
      progress.shadowing.sentences[line.id].checks = { ...item.checks };
      persist();
      sh.feedbackMsg = null;
      sh.micError = '';
      render();
    });

    const goTo = (i: number) => {
      if (i < 0 || i >= total) return;
      if (sh.isRecording) stopRecording();
      pauseSegment(shadowPlayer);
      if (sh.isPlayingRecording) {
        recAudio.pause();
        sh.isPlayingRecording = false;
      }
      sh.samplePlaying = false;
      sh.samplePaused = false;
      sh.sampleError = '';
      sh.micError = '';
      sh.feedbackMsg = null;
      sh.currentIndex = i;
      render();
    };
    $('#shadow-prev')?.addEventListener('click', () => goTo(idx - 1));
    $('#shadow-next')?.addEventListener('click', () => goTo(idx + 1));
    app.querySelectorAll<HTMLElement>('[data-shadow-jump]').forEach((b) => {
      b.addEventListener('click', () => goTo(parseInt(b.dataset.shadowJump || '0', 10)));
    });
  }

  // ======================= Progress dashboard =======================
  function viewProgress() {
    const sum = computeSummary(progress);
    const dictPct = Math.round((sum.dictationAnyCompleted / sum.totalSentences) * 100);
    const shadowPct = Math.round((sum.shadowingCompleted / sum.totalSentences) * 100);
    const criteria = sum.shadowingCriteriaCounts
      .map(
        (c) => `
      <div>
        <div class="criteria-bar-top">
          <span>${E(c.label)} <span class="instruction-vi" style="display:inline;">(${E(c.vi)})</span></span>
          <strong>${c.count} / ${sum.totalSentences} (${c.pct}%)</strong>
        </div>
        <div class="progress-track" aria-hidden="true">
          <div class="progress-fill is-mint" style="width:${c.pct}%"></div>
        </div>
      </div>
    `,
      )
      .join('');
    return `
      <section class="stage-card">
        <div class="question-meta">
          📊 Learning Progress Dashboard (Bảng theo dõi tiến độ học tập)
        </div>

        <div class="instruction-box">
          <p class="instruction-en">Progress is saved locally on this device only. No personal student information is collected.</p>
          <p class="instruction-vi">Tiến độ học tập chỉ lưu cục bộ trên thiết bị này và không thu thập thông tin cá nhân của học sinh.</p>
        </div>

        ${
          missingTs.length > 0
            ? `
      <div class="teacher-flag-box" role="alert">
        ⚠ Teacher Notice: ${missingTs.length} sentence(s) are missing verified timestamps and need teacher input in <code>src/data/lessonData.ts</code>.
      </div>
    `
            : ''
        }

        <div class="module-progress-box">
          <div class="module-progress-top">
            <span>Overall Unit 2 Completion (Tổng tiến độ Unit 2)</span>
            <strong>${sum.overallCompletionPct}%</strong>
          </div>
          <div class="progress-track" aria-hidden="true">
            <div class="progress-fill is-mint" style="width:${sum.overallCompletionPct}%"></div>
          </div>
        </div>

        <div class="progress-grid">
          <div class="metric-card is-lavender">
            <h3 class="metric-title">🎧 Listening &amp; Quiz</h3>
            <p class="metric-value">${sum.listeningPct}%</p>
            <p class="metric-sub">
              Steps done: ${sum.listeningStepsDone}/${sum.listeningStepsTotal} • Best Quiz Score: <strong>${sum.bestQuizScore}/${sum.totalQuizPossible}</strong>
            </p>
            <div class="progress-track" aria-hidden="true">
              <div class="progress-fill" style="width:${sum.listeningPct}%"></div>
            </div>
          </div>

          <div class="metric-card is-sky">
            <h3 class="metric-title">✍️ Dictation Completion</h3>
            <p class="metric-value">${sum.dictationAnyCompleted} / ${sum.totalSentences}</p>
            <p class="metric-sub">
              Mode A: ${sum.dictationMissingCompleted} • Mode B: ${sum.dictationFullCompleted} • Mode C: ${sum.dictationProgressiveCompleted}
            </p>
            <div class="progress-track" aria-hidden="true">
              <div class="progress-fill" style="width:${dictPct}%"></div>
            </div>
          </div>

          <div class="metric-card is-mint">
            <h3 class="metric-title">★ Dictation Accuracy</h3>
            <p class="metric-value">${sum.dictationAvgAccuracy}%</p>
            <p class="metric-sub">
              Average best accuracy across completed dictation items (Độ chính xác trung bình).
            </p>
            <div class="progress-track" aria-hidden="true">
              <div class="progress-fill is-mint" style="width:${sum.dictationAvgAccuracy}%"></div>
            </div>
          </div>

          <div class="metric-card is-pink">
            <h3 class="metric-title">🎤 Shadowing Studio</h3>
            <p class="metric-value">${sum.shadowingCompleted} / ${sum.totalSentences}</p>
            <p class="metric-sub">
              Sentences completed with self-assessment (Số câu luyện nói đã hoàn thành).
            </p>
            <div class="progress-track" aria-hidden="true">
              <div class="progress-fill is-pink" style="width:${shadowPct}%"></div>
            </div>
          </div>
        </div>

        <div class="criteria-summary-card">
          <h3 class="section-heading" style="font-size:1.15rem;">Self-Assessment Results / Kết quả tự đánh giá nói</h3>
          <p class="instruction-vi" style="margin-bottom:6px;">
            Self-reported checklist ticks across all ${sum.totalSentences} sentences (not automated AI pronunciation scoring).
          </p>
          <div class="criteria-bar-list">
            ${criteria}
          </div>
        </div>

        <div class="action-row">
          <button type="button" class="btn btn-lavender" id="prog-jump-lesson">
            <span class="btn-row">🎧 Open Lesson &amp; Quiz</span>
            <span class="btn-vi">Mở Bài nghe &amp; Câu hỏi</span>
          </button>
          <button type="button" class="btn btn-sky" id="prog-jump-dict">
            <span class="btn-row">✍️ Open Smart Dictation</span>
            <span class="btn-vi">Mở Chép chính tả</span>
          </button>
          <button type="button" class="btn btn-pink" id="prog-jump-shadow">
            <span class="btn-row">🎤 Open Shadowing</span>
            <span class="btn-vi">Mở Luyện nói nhại</span>
          </button>
        </div>

        <div style="margin-top:16px;">
          ${
            s.progressUi.confirmReset
              ? `
            <div class="confirm-reset-box" role="alert">
              <div>Are you sure you want to clear all saved progress on this device?</div>
              <span class="feedback-vi">Em có chắc chắn muốn xóa toàn bộ tiến độ đã lưu trên máy này không?</span>
              <div class="action-row" style="margin-top:10px;">
                <button type="button" class="btn btn-coral" id="prog-confirm-reset">
                  <span class="btn-row">Yes, Reset Progress</span>
                  <span class="btn-vi">Đồng ý xóa</span>
                </button>
                <button type="button" class="btn btn-neutral" id="prog-cancel-reset">
                  <span class="btn-row">Cancel</span>
                  <span class="btn-vi">Hủy</span>
                </button>
              </div>
            </div>
          `
              : `
            <button type="button" class="btn btn-neutral btn-full" id="prog-ask-reset">
              <span class="btn-row">🗑 Reset Local Progress</span>
              <span class="btn-vi">Xóa tiến độ đã lưu trên thiết bị này</span>
            </button>
          `
          }

          ${
            s.progressUi.resetSuccess
              ? `
            <div class="feedback-box is-correct" style="margin-top:12px;" role="status" aria-live="polite">
              <div class="feedback-icon" aria-hidden="true">✓</div>
              <div>
                <div>Saved progress has been cleared.</div>
                <span class="feedback-vi">Đã xóa tiến độ học tập trên thiết bị này.</span>
              </div>
            </div>
          `
              : ''
          }
        </div>
      </section>
    `;
  }

  function bindProgress() {
    $('#prog-jump-lesson')?.addEventListener('click', () => switchModule('lesson'));
    $('#prog-jump-dict')?.addEventListener('click', () => switchModule('dictation'));
    $('#prog-jump-shadow')?.addEventListener('click', () => switchModule('shadowing'));
    $('#prog-ask-reset')?.addEventListener('click', () => {
      s.progressUi.confirmReset = true;
      s.progressUi.resetSuccess = false;
      render();
    });
    $('#prog-cancel-reset')?.addEventListener('click', () => {
      s.progressUi.confirmReset = false;
      render();
    });
    $('#prog-confirm-reset')?.addEventListener('click', () => {
      progress = resetProgress();
      s.playbackRate = progress.audio.playbackRate;
      s.dictation.mode = progress.dictation.mode;
      s.dictation.replayLimit = progress.dictation.replayLimit;
      s.dictation.progressiveUnlockedUpTo = 0;
      s.dictation.currentIndex = 0;
      s.dictation.items = Array.from({ length: total }, (_, i) => newDictItem(i));
      s.shadowing.items.forEach((x) => {
        if (x.recordingUrl) URL.revokeObjectURL(x.recordingUrl);
      });
      s.shadowing.items = Array.from({ length: total }, (_, i) => newShadowItem(i));
      s.shadowing.currentIndex = 0;
      s.progressUi.confirmReset = false;
      s.progressUi.resetSuccess = true;
      announce('Saved progress cleared.');
      render();
    });
  }

  // ======================= Router =======================
  $('#tab-lesson')?.addEventListener('click', () => switchModule('lesson'));
  $('#tab-dictation')?.addEventListener('click', () => switchModule('dictation'));
  $('#tab-shadowing')?.addEventListener('click', () => switchModule('shadowing'));
  $('#tab-progress')?.addEventListener('click', () => switchModule('progress'));

  function render() {
    updateChrome();
    switch (s.activeModule) {
      case 'dictation':
        app.innerHTML = viewDictation();
        bindDictation();
        return;
      case 'shadowing':
        app.innerHTML = viewShadowing();
        bindShadowing();
        return;
      case 'progress':
        app.innerHTML = viewProgress();
        bindProgress();
        return;
    }
    switch (s.stage) {
      case 'keywords':
        app.innerHTML = viewKeywords();
        $('#btn-ready')?.addEventListener('click', () => {
          progress.listening.completedKeywords = true;
          persist();
          s.stage = 'listen';
          render();
          app.focus();
        });
        break;
      case 'listen':
        app.innerHTML = viewListen();
        bindAudioPanel();
        if (s.showSentenceExplorer) bindTranscript();
        $('#btn-start-tasks')?.addEventListener('click', () => {
          stopTranscriptLine();
          s.stage = 'task1';
          render();
          app.focus();
        });
        $('#btn-toggle-explorer')?.addEventListener('click', () => {
          s.showSentenceExplorer = !s.showSentenceExplorer;
          if (!s.showSentenceExplorer) stopTranscriptLine();
          render();
        });
        break;
      case 'task1':
        app.innerHTML = viewTask1();
        bindAudioPanel();
        app.querySelectorAll<HTMLElement>('.option-btn').forEach((b) => {
          b.addEventListener('click', () => {
            if (s.questionDone) return;
            s.selectedOption = parseInt(b.dataset.optIdx || '0', 10);
            if (s.questionFeedback && s.questionFeedback.type === 'retry' && s.attemptCount === 0) s.questionFeedback = null;
            render();
          });
        });
        $('#btn-check-q')?.addEventListener('click', checkQuestion);
        $('#btn-next-q')?.addEventListener('click', nextQuestion);
        break;
      case 'task2':
        app.innerHTML = viewTask2();
        bindAudioPanel();
        bindOrderList();
        $('#btn-check-order')?.addEventListener('click', checkOrder);
        $('#btn-see-results')?.addEventListener('click', () => {
          stopMain();
          const score = s.task1Score + s.task2Score;
          progress.listening.completedQuiz = true;
          progress.listening.bestTask1Score = Math.max(progress.listening.bestTask1Score, s.task1Score);
          progress.listening.bestTask2Score = Math.max(progress.listening.bestTask2Score, s.task2Score);
          progress.listening.bestScore = Math.max(progress.listening.bestScore, score);
          persist();
          s.stage = 'results';
          render();
          app.focus();
        });
        break;
      case 'results':
        app.innerHTML = viewResults();
        if (s.showTranscript) bindTranscript();
        $('#btn-try-again')?.addEventListener('click', restartLesson);
        $('#btn-toggle-transcript')?.addEventListener('click', () => {
          s.showTranscript = !s.showTranscript;
          if (!s.showTranscript) stopTranscriptLine();
          render();
        });
        $('#btn-go-dictation')?.addEventListener('click', () => switchModule('dictation'));
        $('#btn-go-shadowing')?.addEventListener('click', () => switchModule('shadowing'));
        break;
    }
  }

  render();

  return () => {
    stopMain();
    stopTranscriptLine();
    pauseSegment(dictPlayer);
    pauseSegment(shadowPlayer);
    recAudio.pause();
    releaseMic();
    s.shadowing.items.forEach((x) => {
      if (x.recordingUrl) URL.revokeObjectURL(x.recordingUrl);
    });
    root.innerHTML = '';
  };
}
