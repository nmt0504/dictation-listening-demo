import type { IconKey } from '../data/lessonData';

export function clockSvg(hour: number, minute: number, size = 56): string {
  return `
    <svg width="${size}" height="${size}" viewBox="0 0 64 64" aria-hidden="true">
      <circle cx="32" cy="32" r="28" fill="#FFFFFF" stroke="#1E2B48" stroke-width="3.5"/>
      <circle cx="32" cy="8" r="2" fill="#1E2B48"/>
      <circle cx="56" cy="32" r="2" fill="#1E2B48"/>
      <circle cx="32" cy="56" r="2" fill="#1E2B48"/>
      <circle cx="8" cy="32" r="2" fill="#1E2B48"/>
      <line x1="32" y1="32" x2="32" y2="17" stroke="#1E2B48" stroke-width="4" stroke-linecap="round"
            transform="rotate(${((hour % 12) + minute / 60) * 30} 32 32)"/>
      <line x1="32" y1="32" x2="32" y2="11" stroke="#3B82F6" stroke-width="3" stroke-linecap="round"
            transform="rotate(${minute * 6} 32 32)"/>
      <circle cx="32" cy="32" r="3.5" fill="#1E2B48"/>
    </svg>
  `;
}

/** Icon for a Task 1 answer option: a clock for "H:MM", otherwise kid avatars. */
export function optionIcon(label: string): string {
  const mt = label.match(/^(\d{1,2}):(\d{2})$/);
  if (mt) return clockSvg(parseInt(mt[1], 10), parseInt(mt[2], 10), 54);
  const l = label.toLowerCase();
  if (l.includes('anna') && l.includes('minh'))
    return `
      <svg width="64" height="48" viewBox="0 0 80 54" aria-hidden="true">
        <circle cx="26" cy="18" r="11" fill="#F9A8D4" stroke="#1E2B48" stroke-width="2.5"/>
        <path d="M12 46c0-9 6-14 14-14s14 5 14 14" fill="#F472B6" stroke="#1E2B48" stroke-width="2.5" stroke-linecap="round"/>
        <circle cx="54" cy="18" r="11" fill="#93C5FD" stroke="#1E2B48" stroke-width="2.5"/>
        <path d="M40 46c0-9 6-14 14-14s14 5 14 14" fill="#38BDF8" stroke="#1E2B48" stroke-width="2.5" stroke-linecap="round"/>
      </svg>
    `;
  if (l.includes('anna'))
    return `
      <svg width="48" height="48" viewBox="0 0 54 54" aria-hidden="true">
        <circle cx="27" cy="18" r="11" fill="#F9A8D4" stroke="#1E2B48" stroke-width="2.5"/>
        <path d="M13 46c0-9 6-14 14-14s14 5 14 14" fill="#F472B6" stroke="#1E2B48" stroke-width="2.5" stroke-linecap="round"/>
      </svg>
    `;
  return `
    <svg width="48" height="48" viewBox="0 0 54 54" aria-hidden="true">
      <circle cx="27" cy="18" r="11" fill="#93C5FD" stroke="#1E2B48" stroke-width="2.5"/>
      <path d="M13 46c0-9 6-14 14-14s14 5 14 14" fill="#38BDF8" stroke="#1E2B48" stroke-width="2.5" stroke-linecap="round"/>
    </svg>
  `;
}

export function keywordIcon(icon: IconKey): string {
  switch (icon) {
    case 'getUp':
      return `
        <svg width="42" height="42" viewBox="0 0 64 64" aria-hidden="true">
          <circle cx="32" cy="24" r="11" fill="#FDE047" stroke="#1E2B48" stroke-width="3"/>
          <path d="M32 6v5M16 12l4 4M48 12l-4 4M11 24h5M48 24h5" stroke="#F59E0B" stroke-width="3" stroke-linecap="round"/>
          <path d="M10 42h44v10H10z" fill="#93C5FD" stroke="#1E2B48" stroke-width="3" stroke-linejoin="round"/>
          <path d="M10 34v22M54 38v18" stroke="#1E2B48" stroke-width="3.5" stroke-linecap="round"/>
        </svg>
      `;
    case 'breakfast':
      return `
        <svg width="42" height="42" viewBox="0 0 64 64" aria-hidden="true">
          <path d="M12 32h40c0 12-8 20-20 20S12 44 12 32z" fill="#FDBA74" stroke="#1E2B48" stroke-width="3" stroke-linejoin="round"/>
          <circle cx="24" cy="24" r="6" fill="#FDE047" stroke="#1E2B48" stroke-width="2.5"/>
          <path d="M38 14c0 4 4 5 4 9s-4 5-4 9" stroke="#EA580C" stroke-width="2.5" fill="none" stroke-linecap="round"/>
        </svg>
      `;
    case 'school':
      return `
        <svg width="42" height="42" viewBox="0 0 64 64" aria-hidden="true">
          <path d="M18 24h28l4 30H14l4-30z" fill="#F9A8D4" stroke="#1E2B48" stroke-width="3" stroke-linejoin="round"/>
          <path d="M24 24v-6a8 8 0 0 1 16 0v6" fill="none" stroke="#1E2B48" stroke-width="3"/>
          <rect x="24" y="34" width="16" height="10" rx="3" fill="#FFFFFF" stroke="#1E2B48" stroke-width="2.5"/>
        </svg>
      `;
    case 'bed':
      return `
        <svg width="42" height="42" viewBox="0 0 64 64" aria-hidden="true">
          <path d="M44 10a12 12 0 1 0 10 18A10 10 0 0 1 44 10z" fill="#FDE047" stroke="#1E2B48" stroke-width="2.5"/>
          <rect x="10" y="34" width="44" height="14" rx="4" fill="#C4B5FD" stroke="#1E2B48" stroke-width="3"/>
          <rect x="14" y="27" width="14" height="7" rx="3" fill="#FFFFFF" stroke="#1E2B48" stroke-width="2.5"/>
          <path d="M10 26v28M54 34v20" stroke="#1E2B48" stroke-width="3.5" stroke-linecap="round"/>
        </svg>
      `;
    case 'clock00':
      return clockSvg(12, 0, 42);
    case 'clock15':
      return clockSvg(12, 15, 42);
    case 'clock30':
      return clockSvg(12, 30, 42);
    case 'clock45':
      return clockSvg(12, 45, 42);
    default:
      return clockSvg(6, 0, 42);
  }
}

export function starSvg(filled: boolean): string {
  return `
    <svg class="star-item" viewBox="0 0 48 48" aria-hidden="true">
      <path d="M24 4l6.1 12.4 13.7 2-9.9 9.6 2.3 13.6L24 35.2 11.8 41.6l2.3-13.6-9.9-9.6 13.7-2L24 4z"
        fill="${filled ? '#FACC15' : '#E2E8F0'}"
        stroke="#1E2B48" stroke-width="2.8" stroke-linejoin="round"/>
    </svg>
  `;
}
