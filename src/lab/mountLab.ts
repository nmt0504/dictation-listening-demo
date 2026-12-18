import { lessonData as d, type OrderItem, type Track } from '../data/lessonData';
import {
  applyRate,
  createSegmentPlayer,
  displayName,
  getSegment,
  pauseSegment,
  playSegment,
  supportsPlaybackRate,
  trackSrc,
} from '../lib/audio';
import { keywordIcon, optionIcon, starSvg } from '../lib/icons';
import { loadRate, saveRate } from '../lib/storage';
import { escapeHtml as E, formatTime as fmt, glossaryKey, splitUnits } from '../lib/text';

type Step = 1 | 2;

/**
 * Mounts the lesson into `root` and returns a cleanup function.
 * Step 1: listen and do the tasks at the same time.
 * Step 2: transcript analysis — tap a word / phrase to see its meaning.
 * Rendering is done with template strings + re-binding per render.
 */
export function mountLab(root: HTMLElement): () => void {
  const rateSupported = supportsPlaybackRate();
  const lineUnits = d.transcript.map((line) => splitUnits(line.text, d.glossary));
  const maxScore = d.task1.length + 1;

  const s = {
    step: 1 as Step,
    playbackRate: loadRate(),
    // step 1: main player
    track: 'normal' as Track,
    isPlaying: false,
    currentTime: 0,
    duration: 0,
    audioError: '',
    // step 1: tasks
    answers: d.task1.map(() => null as number | null),
    orderItems: shuffleOrder(d.task2.correctOrder),
    draggingIndex: null as number | null,
    submitted: false,
    unansweredWarning: 0,
    // step 2: transcript analysis
    lineTrack: 'normal' as Track,
    linePlayingIdx: null as number | null,
    lineError: '',
    showVi: false,
    selected: null as { line: number; unit: number } | null,
  };

  root.innerHTML = `
    <div class="app-shell">
      <header class="lesson-header">
        <div class="badge-pill">
          ${E(d.subtitleEn)}
          <span class="vi-inline">${E(d.subtitleVi)}</span>
        </div>
        <h1 class="lesson-title">${E(d.title)}</h1>

        <nav class="module-nav is-steps" aria-label="Lesson steps">
          <button type="button" class="module-tab" id="tab-step-1">
            <span class="tab-title">🎧 1. Listen &amp; Do</span>
            <span class="tab-vi">Nghe &amp; làm bài</span>
          </button>
          <button type="button" class="module-tab" id="tab-step-2">
            <span class="tab-title">🔍 2. Transcript</span>
            <span class="tab-vi">Phân tích bài nghe</span>
          </button>
        </nav>
      </header>

      <main id="app" tabindex="-1"></main>
      <div id="live-announcer" class="sr-only" aria-live="polite"></div>
    </div>
  `;

  const app = root.querySelector<HTMLElement>('#app')!;
  const announcer = root.querySelector<HTMLElement>('#live-announcer')!;
  document.title = d.title;

  const $ = <T extends HTMLElement = HTMLElement>(sel: string) => root.querySelector<T>(sel);

  function announce(msg: string) {
    announcer.textContent = '';
    window.setTimeout(() => {
      announcer.textContent = msg;
    }, 30);
  }

  /** Re-render, then put keyboard focus back on the element matching `sel`. */
  function renderKeepFocus(sel: string) {
    render();
    $(sel)?.focus();
  }

  // ======================= Audio: full lesson track =======================
  const mainAudio = new Audio();
  mainAudio.preload = 'metadata';
  mainAudio.src = trackSrc(s.track);
  const linePlayer = createSegmentPlayer();

  function setRate(rate: number) {
    s.playbackRate = rate;
    applyRate(mainAudio, rate);
    applyRate(linePlayer.el, rate);
    saveRate(rate);
    announce(`Playback speed set to ${rate}x.`);
    render();
  }

  mainAudio.addEventListener('timeupdate', () => {
    s.currentTime = mainAudio.currentTime || 0;
    updateMainProgress();
  });
  mainAudio.addEventListener('loadedmetadata', () => {
    s.duration = Number.isFinite(mainAudio.duration) ? mainAudio.duration : 0;
    applyRate(mainAudio, s.playbackRate);
    updateMainProgress();
  });
  mainAudio.addEventListener('ended', () => {
    s.isPlaying = false;
    if (s.step === 1) render();
  });
  mainAudio.addEventListener('error', () => {
    s.isPlaying = false;
    s.audioError = displayName(trackSrc(s.track));
    if (s.step === 1) render();
  });

  function toggleMain() {
    s.audioError = '';
    if (s.isPlaying) {
      pauseMain();
      render();
      return;
    }
    applyRate(mainAudio, s.playbackRate);
    mainAudio
      .play()
      .then(() => {
        applyRate(mainAudio, s.playbackRate);
        s.isPlaying = true;
        render();
      })
      .catch((err: unknown) => {
        if (err && typeof err === 'object' && 'name' in err && (err as { name: string }).name === 'AbortError') return;
        s.isPlaying = false;
        s.audioError = displayName(trackSrc(s.track));
        render();
      });
  }

  /** Switch Normal / Slow. The two files have different timings, so restart from 0. */
  function setTrack(track: Track) {
    if (s.track === track) return;
    const wasPlaying = s.isPlaying;
    pauseMain();
    s.track = track;
    s.audioError = '';
    s.currentTime = 0;
    s.duration = 0;
    mainAudio.src = trackSrc(track);
    mainAudio.load();
    if (wasPlaying) toggleMain();
    else render();
  }

  function pauseMain() {
    mainAudio.pause();
    s.isPlaying = false;
  }

  function updateMainProgress() {
    const seek = $<HTMLInputElement>('#audio-seek');
    const label = $('#audio-time-label');
    if (seek) {
      seek.max = String(s.duration || 0);
      if (document.activeElement !== seek) seek.value = String(s.currentTime);
    }
    if (label) label.textContent = `${fmt(s.currentTime)} / ${fmt(s.duration)}`;
  }

  // ======================= Audio: single transcript lines =======================
  linePlayer.onEndCb = () => {
    s.linePlayingIdx = null;
    if (s.step === 2) render();
  };
  linePlayer.onErrorCb = (name) => {
    s.linePlayingIdx = null;
    s.lineError = name;
    if (s.step === 2) render();
  };

  function stopLine() {
    if (s.linePlayingIdx !== null) {
      pauseSegment(linePlayer);
      s.linePlayingIdx = null;
    }
  }

  function playLine(idx: number) {
    if (s.linePlayingIdx === idx) {
      stopLine();
      render();
      return;
    }
    const seg = getSegment(d.transcript[idx], s.lineTrack);
    if (!seg) return;
    s.lineError = '';
    playSegment(
      linePlayer,
      trackSrc(s.lineTrack),
      seg.start,
      seg.end,
      false,
      s.playbackRate,
      () => {
        s.linePlayingIdx = idx;
        render();
      },
      (name) => {
        s.linePlayingIdx = null;
        s.lineError = name;
        render();
      },
    );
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

  function isQuestionCorrect(qi: number) {
    const a = s.answers[qi];
    return a !== null && parseOptions(d.task1[qi].options)[a].isCorrect;
  }

  function isOrderCorrect() {
    return s.orderItems.every((x, i) => x.id === d.task2.correctOrder[i].id);
  }

  function score() {
    return d.task1.filter((_, qi) => isQuestionCorrect(qi)).length + (isOrderCorrect() ? 1 : 0);
  }

  function rateBar() {
    if (!rateSupported) return '';
    const chips = d.audio.playbackRates
      .map(
        (r) => `
          <button
            type="button"
            class="rate-chip ${s.playbackRate === r ? 'is-active' : ''}"
            data-rate-value="${r}"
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

  function audioError(name: string) {
    return `
      <div class="audio-error" role="alert">
        Oops! Could not load <strong>${E(name)}</strong>.
        <span class="feedback-vi">Ôi! Không tải được tệp <strong>${E(name)}</strong>. Hãy kiểm tra tệp âm thanh nhé.</span>
      </div>
    `;
  }

  function updateChrome() {
    ([1, 2] as Step[]).forEach((n) => {
      const tab = $<HTMLButtonElement>(`#tab-step-${n}`);
      if (!tab) return;
      const on = s.step === n;
      tab.classList.toggle('is-active', on);
      tab.setAttribute('aria-current', on ? 'step' : 'false');
    });
    const tab2 = $<HTMLButtonElement>('#tab-step-2');
    if (tab2) {
      tab2.disabled = !s.submitted;
      tab2.title = s.submitted ? '' : 'Nộp bài ở Bước 1 để mở Bước 2';
    }
  }

  let enterTimer = 0;
  function playEnterAnimation() {
    app.classList.add('is-entering');
    window.clearTimeout(enterTimer);
    enterTimer = window.setTimeout(() => app.classList.remove('is-entering'), 400);
  }

  function goStep(n: Step) {
    if (s.step === n || (n === 2 && !s.submitted)) return;
    pauseMain();
    stopLine();
    s.step = n;
    playEnterAnimation();
    render();
    app.focus();
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }

  // ======================= Step 1: views =======================
  function viewPlayer() {
    return `
      <section class="audio-panel listen-player" aria-label="Audio player">
        <strong>🎧 Audio Player / Trình phát</strong>

        <div class="rate-chips track-switch" role="group" aria-label="Audio version">
          <button type="button" class="rate-chip ${s.track === 'normal' ? 'is-active' : ''}" data-track="normal" aria-pressed="${s.track === 'normal'}">🔊 Normal</button>
          <button type="button" class="rate-chip ${s.track === 'slow' ? 'is-active' : ''}" data-track="slow" aria-pressed="${s.track === 'slow'}">🐢 Slow / Chậm</button>
        </div>

        <button type="button" class="btn btn-primary btn-play-main btn-full" id="btn-play-main">
          <span class="btn-row">${s.isPlaying ? '⏸ Pause' : '▶ Play'}</span>
          <span class="btn-vi">${s.isPlaying ? 'Tạm dừng' : 'Nghe'}</span>
        </button>

        <div class="audio-progress-wrap">
          <input
            type="range"
            class="audio-seek"
            id="audio-seek"
            min="0"
            max="${s.duration || 0}"
            step="0.1"
            value="${s.currentTime}"
            aria-label="Seek / Tua"
          />
          <div class="audio-status-row">
            <span>${s.isPlaying ? 'Playing… / Đang phát' : 'Drag to rewind / Kéo để tua'}</span>
            <span id="audio-time-label">${fmt(s.currentTime)} / ${fmt(s.duration)}</span>
          </div>
        </div>

        ${rateBar()}
        ${s.audioError ? audioError(s.audioError) : ''}
      </section>
    `;
  }

  function viewQuestion(qi: number) {
    const q = d.task1[qi];
    const picked = s.answers[qi];
    const options = parseOptions(q.options)
      .map((opt, i) => {
        const selected = picked === i;
        let cls = 'option-btn';
        let badge = '';
        if (s.submitted) {
          if (opt.isCorrect) {
            cls += ' is-correct';
            badge = '<span class="status-badge ok">✓</span>';
          } else if (selected) {
            cls += ' is-wrong';
            badge = '<span class="status-badge bad">✗</span>';
          }
        } else if (selected) cls += ' is-selected';
        return `
          <button
            type="button"
            class="${cls}"
            id="q${qi}-opt${i}"
            data-q="${qi}"
            data-opt="${i}"
            role="radio"
            aria-checked="${selected ? 'true' : 'false'}"
            ${s.submitted ? 'disabled' : ''}
          >
            ${optionIcon(opt.label)}
            <span>${E(opt.label)}</span>
            ${badge}
          </button>
        `;
      })
      .join('');
    const missing = !s.submitted && s.unansweredWarning > 0 && picked === null;
    return `
      <li class="task-question ${missing ? 'is-missing' : ''}">
        <h3 class="question-prompt">${qi + 1}. ${E(q.question)}</h3>
        <p class="question-prompt-vi">${E(q.questionVi)}</p>
        <div class="options-grid" role="radiogroup" aria-label="${E(q.question)}">
          ${options}
        </div>
      </li>
    `;
  }

  function viewOrderList() {
    const correct = d.task2.correctOrder;
    const cards = s.orderItems
      .map((item, i) => {
        let cls = 'order-card';
        let badge = '';
        if (s.submitted) {
          const ok = item.id === correct[i].id;
          cls += ok ? ' is-correct' : ' is-wrong';
          badge = ok ? '<span class="status-badge ok">✓</span>' : '<span class="status-badge bad">✗</span>';
        }
        return `
          <li class="${cls}" data-idx="${i}" draggable="${s.submitted ? 'false' : 'true'}">
            <div class="order-left">
              ${s.submitted ? '' : '<span class="drag-handle" title="Drag to reorder" aria-hidden="true">⋮⋮</span>'}
              <span class="order-num">${i + 1}</span>
              <span class="order-icon">${keywordIcon(item.icon)}</span>
              <div class="order-text-wrap">
                <div class="order-text">${E(item.text)} ${badge}</div>
                <div class="order-vi">${E(item.vi)}</div>
              </div>
            </div>
            ${
              s.submitted
                ? ''
                : `
              <div class="order-arrows">
                <button type="button" class="arrow-btn" id="move-up-${i}" data-move="up" data-idx="${i}" aria-label="Move ${E(item.text)} up" ${i === 0 ? 'disabled' : ''}>↑</button>
                <button type="button" class="arrow-btn" id="move-down-${i}" data-move="down" data-idx="${i}" aria-label="Move ${E(item.text)} down" ${i === s.orderItems.length - 1 ? 'disabled' : ''}>↓</button>
              </div>
            `
            }
          </li>
        `;
      })
      .join('');
    const seq = correct.map((x, i) => `${i + 1}. ${x.text}`).join(' → ');
    return `
      <ol class="order-list" id="order-list">${cards}</ol>
      ${
        s.submitted && !isOrderCorrect()
          ? `<p class="order-answer">Right order / Thứ tự đúng: <strong>${E(seq)}</strong></p>`
          : ''
      }
    `;
  }

  function viewResultCard() {
    const sc = score();
    let stars = '';
    for (let i = 0; i < maxScore; i++) stars += starSvg(i < sc);
    let en = 'Nice try! Go to Step 2 to understand the conversation better.';
    let vi = 'Cố gắng tốt lắm! Sang Bước 2 để hiểu bài nghe kỹ hơn nhé.';
    if (sc === maxScore) {
      en = 'Amazing! Perfect score!';
      vi = 'Tuyệt vời! Em đúng hết rồi!';
    } else if (sc >= 5) {
      en = "Great job! You understood Anna's morning very well!";
      vi = 'Làm tốt lắm! Em đã hiểu rất rõ buổi sáng của Anna!';
    }
    return `
      <section class="results-hero result-card" role="status">
        <div class="stars-row" aria-label="${sc} out of ${maxScore} stars">${stars}</div>
        <p class="score-big">${sc} / ${maxScore}</p>
        <p class="praise-msg">${E(en)}</p>
        <p class="instruction-vi">${E(vi)}</p>
        <div class="action-row">
          <button type="button" class="btn btn-primary" id="btn-go-step2">
            <span class="btn-row">Step 2: Transcript →</span>
            <span class="btn-vi">Phân tích bài nghe</span>
          </button>
          <button type="button" class="btn btn-yellow" id="btn-try-again">
            <span class="btn-row">↻ Try again</span>
            <span class="btn-vi">Làm lại</span>
          </button>
        </div>
      </section>
    `;
  }

  function viewStep1() {
    const left = s.answers.filter((a) => a === null).length;
    return `
      <div class="listen-layout">
        <aside class="listen-aside">
          ${viewPlayer()}
          <div class="tip-banner">
            Listen and answer at the same time. You can pause or rewind any time!
            <span class="vi-line">Vừa nghe vừa làm bài. Em có thể dừng hoặc tua lại bất cứ lúc nào!</span>
          </div>
        </aside>

        <div class="listen-tasks">
          ${s.submitted ? viewResultCard() : ''}

          <section class="stage-card">
            <div class="question-meta">Task 1 • Choose the right answer (Bài 1 • Chọn đáp án đúng)</div>
            <ol class="task-question-list">
              ${d.task1.map((_, qi) => viewQuestion(qi)).join('')}
            </ol>
          </section>

          <section class="stage-card">
            <div class="question-meta">Task 2 • Put in order (Bài 2 • Sắp xếp thứ tự)</div>
            <h3 class="question-prompt">${E(d.task2.promptEn)}</h3>
            <p class="question-prompt-vi">${E(d.task2.promptVi)} Kéo thẻ hoặc bấm ↑ / ↓.</p>
            ${viewOrderList()}
          </section>

          ${
            s.submitted
              ? ''
              : `
            ${
              s.unansweredWarning > 0
                ? `
              <div class="feedback-box is-retry" role="alert">
                <div class="feedback-icon" aria-hidden="true">!</div>
                <div>
                  <div>You have ${s.unansweredWarning} question(s) left to answer.</div>
                  <span class="feedback-vi">Em còn ${s.unansweredWarning} câu chưa chọn đáp án.</span>
                </div>
              </div>
            `
                : ''
            }
            <button type="button" class="btn btn-yellow btn-full" id="btn-submit">
              <span class="btn-row">✓ Submit (${d.task1.length - left}/${d.task1.length} answered)</span>
              <span class="btn-vi">Nộp bài</span>
            </button>
          `
          }
        </div>
      </div>
    `;
  }

  // ======================= Step 1: actions =======================
  function submit() {
    const left = s.answers.filter((a) => a === null).length;
    if (left > 0) {
      s.unansweredWarning = left;
      render();
      app.querySelector<HTMLElement>('.task-question.is-missing')?.scrollIntoView({ behavior: 'smooth', block: 'center' });
      return;
    }
    s.submitted = true;
    s.unansweredWarning = 0;
    announce(`Your score: ${score()} out of ${maxScore}.`);
    render();
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }

  function tryAgain() {
    s.answers = d.task1.map(() => null);
    s.orderItems = shuffleOrder(d.task2.correctOrder);
    s.submitted = false;
    s.unansweredWarning = 0;
    s.selected = null;
    render();
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }

  function moveOrderItem(from: number, to: number, focusSel?: string) {
    if (s.submitted || to < 0 || to >= s.orderItems.length) return;
    const arr = [...s.orderItems];
    const [item] = arr.splice(from, 1);
    arr.splice(to, 0, item);
    s.orderItems = arr;
    announce(`Moved ${item.text} to position ${to + 1} of ${arr.length}.`);
    if (focusSel) renderKeepFocus(focusSel);
    else render();
  }

  function bindOrderList() {
    const list = $('#order-list');
    if (!list || s.submitted) return;
    list.querySelectorAll<HTMLElement>('.arrow-btn').forEach((b) => {
      b.addEventListener('click', () => {
        const idx = parseInt(b.dataset.idx || '0', 10);
        const up = b.dataset.move === 'up';
        const to = up ? idx - 1 : idx + 1;
        moveOrderItem(idx, to, `#move-${up ? 'up' : 'down'}-${to}`);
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

  function bindStep1() {
    app.querySelectorAll<HTMLElement>('[data-track]').forEach((b) => {
      b.addEventListener('click', () => setTrack(b.dataset.track as Track));
    });
    $('#btn-play-main')?.addEventListener('click', toggleMain);
    const seek = $<HTMLInputElement>('#audio-seek');
    seek?.addEventListener('input', () => {
      const t = parseFloat(seek.value);
      if (Number.isFinite(t)) {
        mainAudio.currentTime = t;
        s.currentTime = t;
        updateMainProgress();
      }
    });
    bindRateBar();
    app.querySelectorAll<HTMLElement>('.option-btn[data-q]').forEach((b) => {
      b.addEventListener('click', () => {
        if (s.submitted) return;
        const qi = parseInt(b.dataset.q || '0', 10);
        s.answers[qi] = parseInt(b.dataset.opt || '0', 10);
        if (s.unansweredWarning > 0) s.unansweredWarning = s.answers.filter((a) => a === null).length;
        render();
      });
    });
    bindOrderList();
    $('#btn-submit')?.addEventListener('click', submit);
    $('#btn-try-again')?.addEventListener('click', tryAgain);
    $('#btn-go-step2')?.addEventListener('click', () => goStep(2));
  }

  // ======================= Step 2: transcript analysis =======================
  function viewWordCard(lineIdx: number, unitIdx: number) {
    const unit = lineUnits[lineIdx][unitIdx];
    const entry = d.glossary[unit.key];
    if (!entry) return '';
    const parts =
      unit.words.length > 1
        ? unit.words
            .map((w) => ({ w, e: d.glossary[glossaryKey(w)] }))
            .filter((x) => x.e)
            .map((x) => `<li><strong>${E(x.w)}</strong>: ${E(x.e.vi)}</li>`)
            .join('')
        : '';
    return `
      <div class="word-card" role="region" aria-label="Meaning of ${E(unit.text)}">
        <div class="word-card-head">
          <span class="word-card-term">${E(unit.text)}</span>
          <button type="button" class="word-card-close" id="btn-close-word" aria-label="Close / Đóng">✕</button>
        </div>
        <p class="word-card-vi">${E(entry.vi)}</p>
        ${entry.note ? `<p class="word-card-note">💡 ${E(entry.note)}</p>` : ''}
        ${parts ? `<div class="word-card-parts-title">Từng từ:</div><ul class="word-card-parts">${parts}</ul>` : ''}
      </div>
    `;
  }

  function viewLine(i: number) {
    const line = d.transcript[i];
    const seg = getSegment(line, s.lineTrack);
    const playing = s.linePlayingIdx === i;
    const words = lineUnits[i]
      .map((u, ui) => {
        if (u.kind === 'gap') return E(u.text);
        if (!d.glossary[u.key]) return `<span>${E(u.text)}</span>`;
        const active = s.selected?.line === i && s.selected.unit === ui;
        return `<button
            type="button"
            class="word-chip ${u.words.length > 1 ? 'is-phrase' : ''} ${active ? 'is-active' : ''}"
            id="w-${i}-${ui}"
            data-line="${i}"
            data-unit="${ui}"
            aria-expanded="${active ? 'true' : 'false'}"
          >${E(u.text)}</button>`;
      })
      .join('');
    return `
      <li class="analysis-line ${playing ? 'is-playing-line' : ''}">
        <div class="analysis-line-row">
          <button
            type="button"
            class="line-play-btn"
            id="line-play-${i}"
            data-line-play="${i}"
            aria-label="${playing ? 'Stop' : 'Play'} sentence ${i + 1}"
            ${seg ? '' : 'disabled'}
          >${playing ? '⏹' : '▶'}</button>
          <span class="speaker-tag ${line.speaker === 'Minh' ? 'is-minh' : 'is-anna'}">${E(line.speaker)}</span>
          <p class="analysis-text">${words}</p>
        </div>
        ${s.showVi ? `<p class="analysis-vi">${E(line.vi)}</p>` : ''}
        ${s.selected?.line === i ? viewWordCard(i, s.selected.unit) : ''}
      </li>
    `;
  }

  function viewStep2() {
    return `
      <section class="stage-card">
        <h2 class="section-heading">Understand the conversation</h2>
        <div class="instruction-box">
          <p class="instruction-en">Tap any word to see its meaning. Underlined words go together as one phrase. Press ▶ to hear a sentence.</p>
          <p class="instruction-vi">Bấm vào từ bất kỳ để xem nghĩa. Các từ gạch chân là một cụm từ đi cùng nhau. Bấm ▶ để nghe lại từng câu.</p>
        </div>

        <div class="analysis-toolbar">
          <div class="rate-chips" role="group" aria-label="Audio version">
            <button type="button" class="rate-chip ${s.lineTrack === 'normal' ? 'is-active' : ''}" data-line-track="normal" aria-pressed="${s.lineTrack === 'normal'}">🔊 Normal</button>
            <button type="button" class="rate-chip ${s.lineTrack === 'slow' ? 'is-active' : ''}" data-line-track="slow" aria-pressed="${s.lineTrack === 'slow'}">🐢 Slow / Chậm</button>
          </div>
          <button type="button" class="rate-chip ${s.showVi ? 'is-active' : ''}" id="btn-toggle-vi" aria-pressed="${s.showVi}">
            🇻🇳 ${s.showVi ? 'Hide translation / Ẩn bản dịch' : 'Show translation / Hiện bản dịch'}
          </button>
        </div>
        ${rateBar()}
        ${s.lineError ? audioError(s.lineError) : ''}

        <ul class="analysis-list">
          ${d.transcript.map((_, i) => viewLine(i)).join('')}
        </ul>

        <div class="action-row">
          <button type="button" class="btn btn-lavender" id="btn-back-step1">
            <span class="btn-row">← Step 1</span>
            <span class="btn-vi">Quay lại nghe &amp; làm bài</span>
          </button>
        </div>
      </section>
    `;
  }

  function bindStep2() {
    bindRateBar();
    app.querySelectorAll<HTMLElement>('[data-line-track]').forEach((b) => {
      b.addEventListener('click', () => {
        stopLine();
        s.lineTrack = b.dataset.lineTrack as Track;
        render();
      });
    });
    $('#btn-toggle-vi')?.addEventListener('click', () => {
      s.showVi = !s.showVi;
      render();
    });
    app.querySelectorAll<HTMLElement>('[data-line-play]').forEach((b) => {
      b.addEventListener('click', () => playLine(parseInt(b.dataset.linePlay || '0', 10)));
    });
    app.querySelectorAll<HTMLElement>('.word-chip').forEach((b) => {
      b.addEventListener('click', () => {
        const line = parseInt(b.dataset.line || '0', 10);
        const unit = parseInt(b.dataset.unit || '0', 10);
        const same = s.selected?.line === line && s.selected.unit === unit;
        s.selected = same ? null : { line, unit };
        if (!same) announce(`${lineUnits[line][unit].text}: ${d.glossary[lineUnits[line][unit].key].vi}`);
        render();
      });
    });
    $('#btn-close-word')?.addEventListener('click', () => {
      const sel = s.selected;
      s.selected = null;
      if (sel) renderKeepFocus(`#w-${sel.line}-${sel.unit}`);
      else render();
    });
    $('#btn-back-step1')?.addEventListener('click', () => goStep(1));
  }

  // ======================= Render =======================
  function render() {
    // Keep keyboard focus on the same control across re-renders (ids are stable).
    const active = document.activeElement;
    const focusedId = active instanceof HTMLElement && app.contains(active) ? active.id : '';
    updateChrome();
    if (s.step === 1) {
      app.innerHTML = viewStep1();
      bindStep1();
    } else {
      app.innerHTML = viewStep2();
      bindStep2();
    }
    if (focusedId) app.querySelector<HTMLElement>(`#${focusedId}`)?.focus({ preventScroll: true });
  }

  $('#tab-step-1')?.addEventListener('click', () => goStep(1));
  $('#tab-step-2')?.addEventListener('click', () => goStep(2));

  playEnterAnimation();
  render();

  return () => {
    window.clearTimeout(enterTimer);
    pauseMain();
    stopLine();
    root.innerHTML = '';
  };
}
