// Original flat Material-style crisp stroke SVG icons for ClipDeck v2

const SVG_BASE = 'xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.85" stroke-linecap="round" stroke-linejoin="round"';

export const ICONS = {
  back: `<svg ${SVG_BASE}><polyline points="15 18 9 12 15 6"/></svg>`,
  play: `<svg ${SVG_BASE}><polygon points="6 4 20 12 6 20 6 4" fill="currentColor" stroke="none"/></svg>`,
  pause: `<svg ${SVG_BASE}><rect x="6" y="4" width="4" height="16" rx="1" fill="currentColor" stroke="none"/><rect x="14" y="4" width="4" height="16" rx="1" fill="currentColor" stroke="none"/></svg>`,
  undo: `<svg ${SVG_BASE}><path d="M9 14L4 9l5-5"/><path d="M4 9h10.5a5.5 5.5 0 0 1 0 11H11"/></svg>`,
  redo: `<svg ${SVG_BASE}><path d="M15 14l5-5-5-5"/><path d="M20 9H9.5a5.5 5.5 0 0 0 0 11H13"/></svg>`,
  export: `<svg ${SVG_BASE}><path d="M12 3v12"/><path d="M7 8l5-5 5 5"/><path d="M5 17v2a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2v-2"/></svg>`,
  download: `<svg ${SVG_BASE}><path d="M12 3v12"/><path d="M7 10l5 5 5-5"/><path d="M5 19h14"/></svg>`,
  share: `<svg ${SVG_BASE}><circle cx="18" cy="5" r="2.5"/><circle cx="6" cy="12" r="2.5"/><circle cx="18" cy="19" r="2.5"/><line x1="8.2" y1="13.2" x2="15.8" y2="17.8"/><line x1="15.8" y1="6.2" x2="8.2" y2="10.8"/></svg>`,
  plus: `<svg ${SVG_BASE}><line x1="12" y1="5" x2="12" y2="19"/><line x1="5" y1="12" x2="19" y2="12"/></svg>`,
  close: `<svg ${SVG_BASE}><line x1="6" y1="6" x2="18" y2="18"/><line x1="18" y1="6" x2="6" y2="18"/></svg>`,
  canvas: `<svg ${SVG_BASE}><rect x="3" y="4" width="18" height="16" rx="2"/><path d="M7 8h3M14 16h3"/></svg>`,
  clip: `<svg ${SVG_BASE}><rect x="3" y="5" width="18" height="14" rx="2"/><line x1="8" y1="5" x2="8" y2="19"/><line x1="16" y1="5" x2="16" y2="19"/></svg>`,
  trim: `<svg ${SVG_BASE}><rect x="4" y="6" width="16" height="12" rx="2"/><line x1="8" y1="4" x2="8" y2="20"/><line x1="16" y1="4" x2="16" y2="20"/></svg>`,
  split: `<svg ${SVG_BASE}><line x1="12" y1="3" x2="12" y2="21" stroke-dasharray="2.5 2.5"/><path d="M4 7h4v10H4z"/><path d="M16 7h4v10h-4z"/></svg>`,
  duplicate: `<svg ${SVG_BASE}><rect x="8" y="8" width="12" height="12" rx="2"/><path d="M16 8V6a2 2 0 0 0-2-2H6a2 2 0 0 0-2 2v8a2 2 0 0 0 2 2h2"/></svg>`,
  trash: `<svg ${SVG_BASE}><polyline points="4 7 20 7"/><path d="M9 7V4h6v3"/><path d="M6 7l1 13h10l1-13"/></svg>`,
  freeze: `<svg ${SVG_BASE}><line x1="12" y1="3" x2="12" y2="21"/><line x1="3" y1="12" x2="21" y2="12"/><line x1="5.6" y1="5.6" x2="18.4" y2="18.4"/><line x1="18.4" y1="5.6" x2="5.6" y2="18.4"/></svg>`,
  speed: `<svg ${SVG_BASE}><path d="M4 17a8 8 0 1 1 16 0"/><line x1="12" y1="17" x2="16.5" y2="10.5"/><circle cx="12" cy="17" r="1.5"/></svg>`,
  reverse: `<svg ${SVG_BASE}><polyline points="11 17 6 12 11 7"/><polyline points="18 17 13 12 18 7"/></svg>`,
  pip: `<svg ${SVG_BASE}><rect x="2" y="4" width="20" height="16" rx="2"/><rect x="11" y="11" width="8" height="6" rx="1" fill="currentColor" fill-opacity="0.22"/></svg>`,
  hd: `<svg ${SVG_BASE}><rect x="3" y="5" width="18" height="14" rx="2.5"/><path d="M7.5 9v6M11 9v6M7.5 12H11"/><path d="M14 9h1.5a2 2 0 0 1 2 2v2a2 2 0 0 1-2 2H14V9z"/></svg>`,
  compress: `<svg ${SVG_BASE}><polyline points="4 14 10 14 10 20"/><polyline points="20 10 14 10 14 4"/><line x1="14" y1="10" x2="21" y2="3"/><line x1="3" y1="21" x2="10" y2="14"/></svg>`,
  volume: `<svg ${SVG_BASE}><polygon points="4 9 9 9 14 5 14 19 9 15 4 15 4 9"/><path d="M17.5 8.5a5 5 0 0 1 0 7"/></svg>`,
  mute: `<svg ${SVG_BASE}><polygon points="4 9 9 9 14 5 14 19 9 15 4 15 4 9"/><line x1="17" y1="9" x2="22" y2="15"/><line x1="22" y1="9" x2="17" y2="15"/></svg>`,
  rotate: `<svg ${SVG_BASE}><path d="M20 12a8 8 0 1 1-2.3-5.6L20 9"/><polyline points="20 4 20 9 15 9"/></svg>`,
  flipH: `<svg ${SVG_BASE}><line x1="12" y1="3" x2="12" y2="21" stroke-dasharray="2 2"/><polygon points="4 7 9 12 4 17 4 7"/><polygon points="20 7 15 12 20 17 20 7"/></svg>`,
  crop: `<svg ${SVG_BASE}><path d="M6 2v14a2 2 0 0 0 2 2h14"/><path d="M18 22V8a2 2 0 0 0-2-2H2"/></svg>`,
  filter: `<svg ${SVG_BASE}><circle cx="12" cy="8" r="4.5"/><circle cx="8.5" cy="15" r="4.5"/><circle cx="15.5" cy="15" r="4.5"/></svg>`,
  adjust: `<svg ${SVG_BASE}><line x1="4" y1="6" x2="20" y2="6"/><circle cx="9" cy="6" r="2"/><line x1="4" y1="12" x2="20" y2="12"/><circle cx="15" cy="12" r="2"/><line x1="4" y1="18" x2="20" y2="18"/><circle cx="10" cy="18" r="2"/></svg>`,
  markRemove: `<svg ${SVG_BASE}><path d="M20 20H7L3 16l9-9 8 8-4 5"/><line x1="9.5" y1="9.5" x2="16.5" y2="16.5"/></svg>`,
  text: `<svg ${SVG_BASE}><polyline points="4 7 4 4 20 4 20 7"/><line x1="12" y1="4" x2="12" y2="20"/><line x1="8" y1="20" x2="16" y2="20"/></svg>`,
  sticker: `<svg ${SVG_BASE}><path d="M15.5 3H5a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h10.5L21 15.5V5a2 2 0 0 0-2-2h-3.5z"/><polyline points="15 21 15 15 21 15"/><circle cx="9" cy="10" r="1" fill="currentColor"/><circle cx="15" cy="10" r="1" fill="currentColor"/></svg>`,
  music: `<svg ${SVG_BASE}><path d="M9 18V5l12-2v13"/><circle cx="6" cy="18" r="3"/><circle cx="18" cy="16" r="3"/></svg>`,
  zoomIn: `<svg ${SVG_BASE}><circle cx="11" cy="11" r="7"/><line x1="21" y1="21" x2="16.2" y2="16.2"/><line x1="11" y1="8" x2="11" y2="14"/><line x1="8" y1="11" x2="14" y2="11"/></svg>`,
  zoomOut: `<svg ${SVG_BASE}><circle cx="11" cy="11" r="7"/><line x1="21" y1="21" x2="16.2" y2="16.2"/><line x1="8" y1="11" x2="14" y2="11"/></svg>`,
  swap: `<svg ${SVG_BASE}><polyline points="17 3 21 7 17 11"/><line x1="3" y1="7" x2="21" y2="7"/><polyline points="7 21 3 17 7 13"/><line x1="21" y1="17" x2="3" y2="17"/></svg>`,
  grid: `<svg ${SVG_BASE}><rect x="3" y="3" width="7" height="7" rx="1"/><rect x="14" y="3" width="7" height="7" rx="1"/><rect x="3" y="14" width="7" height="7" rx="1"/><rect x="14" y="14" width="7" height="7" rx="1"/></svg>`,
  freestyle: `<svg ${SVG_BASE}><rect x="3" y="4" width="10" height="10" rx="1.5" transform="rotate(-6 8 9)"/><rect x="11" y="10" width="10" height="10" rx="1.5" transform="rotate(6 16 15)"/></svg>`,
  layers: `<svg ${SVG_BASE}><polygon points="12 3 21 8 12 13 3 8 12 3"/><polyline points="3 13 12 18 21 13"/><polyline points="3 17 12 22 21 17"/></svg>`,
  arrowLeft: `<svg ${SVG_BASE}><polyline points="15 18 9 12 15 6"/></svg>`,
  arrowRight: `<svg ${SVG_BASE}><polyline points="9 18 15 12 9 6"/></svg>`,
  photo: `<svg ${SVG_BASE}><rect x="3" y="4" width="18" height="16" rx="2"/><circle cx="8.5" cy="9.5" r="1.5"/><polyline points="21 15 16 10 5 20"/></svg>`,
  video: `<svg ${SVG_BASE}><rect x="2" y="5" width="14" height="14" rx="2"/><polygon points="16 10 22 7 22 17 16 14 16 10"/></svg>`,
  clapper: `<svg ${SVG_BASE}><rect x="3" y="5" width="18" height="15" rx="2"/><line x1="3" y1="10" x2="21" y2="10"/><line x1="8" y1="5" x2="6" y2="10"/><line x1="14" y1="5" x2="12" y2="10"/><line x1="19" y1="5" x2="17" y2="10"/></svg>`,
  blank: `<svg ${SVG_BASE}><rect x="3" y="4" width="18" height="16" rx="2" stroke-dasharray="3 2"/></svg>`,
  check: `<svg ${SVG_BASE}><polyline points="4 12 9 17 20 6"/></svg>`,
  fx: `<svg ${SVG_BASE}><path d="M12 2l2.4 6.6L21 11l-6.6 2.4L12 20l-2.4-6.6L3 11l6.6-2.4L12 2z"/></svg>`
};

export function icon(name, className = 'cd-ico') {
  const svg = ICONS[name] || '';
  return `<span class="${className}" aria-hidden="true">${svg}</span>`;
}
