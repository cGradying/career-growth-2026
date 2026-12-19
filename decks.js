// Speaker deck launcher pills on speaker/partner slides + fullscreen isolated iframe viewer.
// Strict CSP: DOM nodes and classes only; no HTML injection, dynamic code, or inline style attributes.
(() => {
  const MANIFEST_URL = 'decks/manifest.json';
  const CHANNEL_NAME = 'cg26-decks';
  const CLOSE_MSG = 'cg-deck-close';
  const IS_PREVIEW = new URLSearchParams(location.search).has('preview');
  const SVG_NS = 'http://www.w3.org/2000/svg';
  const VALID_STATUS = new Set(['ready', 'pending', 'self', 'none']);

  const BLOCK_KEYS = new Set([
    'ArrowRight', 'ArrowLeft', 'ArrowUp', 'ArrowDown',
    'PageDown', 'PageUp', ' ', 'Home', 'End', 'Enter', 'Backspace',
    'f', 'F', 'n', 'N', 'b', 'B', '.', '?', 'h', 't', 'T', 's', 'S', 'm', 'M', 'e', 'E',
  ]);

  // Used only when decks/manifest.json cannot be fetched (e.g. direct file:// double-click).
  const FALLBACK_DECKS = [
    {
      id: 'asi',
      slot: 'Speaker 1',
      folder: '01-asi-guiang',
      speaker: 'Isaeus “Asi” B. Guiang',
      talk: 'Day One, Again: May You Build Beyond Us',
      slideId: 'asi',
      status: 'pending',
      statusLabel: 'Slides to follow',
      note: 'Tech team will present the slides (to follow).',
      slideCount: 0,
      viewer: 'decks/01-asi-guiang/index.html',
      download: null,
      downloadName: null,
      originalFormat: 'Pending',
    },
    {
      id: 'elevate',
      slot: 'Partner · Elevate',
      folder: '00-elevate-jeiren',
      speaker: 'Jeiren Mondejar',
      talk: 'Elevate Innovations Corp.',
      slideId: 'elevate',
      status: 'pending',
      statusLabel: 'Slides to follow',
      note: 'Optional partner slides to follow.',
      slideCount: 0,
      viewer: 'decks/00-elevate-jeiren/index.html',
      download: null,
      downloadName: null,
      originalFormat: 'Pending',
    },
    {
      id: 'rheg',
      slot: 'Speaker 2',
      folder: '02-rheg-santos',
      speaker: 'Rhegine “Rheg” Santos',
      talk: 'Built Different, Built at PUP',
      slideId: 'rheg',
      status: 'ready',
      statusLabel: 'Ready · 12 slides',
      note: 'Self-contained HTML deck (optimized viewer + original download).',
      slideCount: 12,
      viewer: 'decks/02-rheg-santos/index.html',
      download: 'decks/02-rheg-santos/Built-Different-Built-at-PUP.html',
      downloadName: 'Built-Different-Built-at-PUP.html',
      originalFormat: 'HTML (12 slides)',
    },
    {
      id: 'carl',
      slot: 'Speaker 3',
      folder: '03-carl-alarcon',
      speaker: 'Carl Michael S. Alarcon',
      talk: 'Careers in Cloud Computing',
      slideId: 'carl',
      status: 'self',
      statusLabel: 'Own slides',
      note: 'Carl presents his own slides.',
      slideCount: 0,
      viewer: 'decks/03-carl-alarcon/index.html',
      download: null,
      downloadName: null,
      originalFormat: 'Self-presented',
    },
    {
      id: 'anton',
      slot: 'Speaker 4',
      folder: '04-anton-mauricio',
      speaker: 'Antonilo DC. Mauricio',
      talk: 'Unwrap the Future',
      slideId: 'anton',
      status: 'pending',
      statusLabel: 'Slides WIP',
      note: 'Tech team slides are WIP (to follow).',
      slideCount: 0,
      viewer: 'decks/04-anton-mauricio/index.html',
      download: null,
      downloadName: null,
      originalFormat: 'Pending',
    },
    {
      id: 'dustin',
      slot: 'Speaker 5',
      folder: '05-dustin-santos',
      speaker: 'John Dustin D. Santos, MIT',
      talk: 'Beyond the Classroom',
      slideId: 'dustin',
      status: 'none',
      statusLabel: 'No slides',
      note: 'No slides planned for this talk.',
      slideCount: 0,
      viewer: 'decks/05-dustin-santos/index.html',
      download: null,
      downloadName: null,
      originalFormat: 'No slides',
    },
  ];

  const byId = new Map();
  const triggers = new Map();
  let decks = [];
  let source = 'none';
  let activeId = null;
  let lastTrigger = null;
  let pendingFocusIframe = false;
  let ui = null;

  const safeRel = url =>
    typeof url === 'string' &&
    url.length > 0 &&
    !/^(?:[a-z][a-z0-9+.-]*:|\/\/)/i.test(url) &&
    !url.split('/').includes('..');

  const normStatus = s => (VALID_STATUS.has(s) ? s : 'pending');

  const el = (tag, cls, text) => {
    const node = document.createElement(tag);
    if (cls) node.className = cls;
    if (text !== undefined) node.textContent = text;
    return node;
  };

  const makeSvg = (cls, size, paths) => {
    const svg = document.createElementNS(SVG_NS, 'svg');
    svg.setAttribute('class', cls);
    svg.setAttribute('viewBox', '0 0 16 16');
    svg.setAttribute('width', String(size));
    svg.setAttribute('height', String(size));
    svg.setAttribute('fill', 'none');
    svg.setAttribute('aria-hidden', 'true');
    for (const spec of paths) {
      const p = document.createElementNS(SVG_NS, spec.tag || 'path');
      for (const [k, v] of Object.entries(spec)) {
        if (k !== 'tag') p.setAttribute(k, v);
      }
      svg.appendChild(p);
    }
    return svg;
  };

  const makeSlidesIcon = () =>
    makeSvg('dk-ico', 16, [
      { tag: 'rect', x: '1.5', y: '2.5', width: '13', height: '9.5', rx: '2', stroke: 'currentColor', 'stroke-width': '1.6' },
      { d: 'M6.5 5.2L10.6 7.25L6.5 9.3V5.2Z', fill: 'currentColor' },
      { d: 'M5 14H11', stroke: 'currentColor', 'stroke-width': '1.6', 'stroke-linecap': 'round' },
    ]);

  const makeDownloadIcon = () =>
    makeSvg('dk-ico', 14, [
      { d: 'M8 2.2V9.8', stroke: 'currentColor', 'stroke-width': '1.7', 'stroke-linecap': 'round' },
      { d: 'M4.8 7L8 10.2L11.2 7', stroke: 'currentColor', 'stroke-width': '1.7', 'stroke-linecap': 'round', 'stroke-linejoin': 'round' },
      { d: 'M2.6 13H13.4', stroke: 'currentColor', 'stroke-width': '1.7', 'stroke-linecap': 'round' },
    ]);

  const buttonLabel = d => {
    const st = normStatus(d.status);
    if (st === 'ready') return 'Open Slides';
    if (st === 'self') return 'Own slides';
    if (st === 'none') return 'No slides';
    return /wip/i.test(d.statusLabel || '') ? 'Slides · WIP' : 'Slides · To follow';
  };

  const stopBubble = e => e.stopPropagation();

  function buildViewer() {
    const existing = document.getElementById('deck-viewer');
    if (existing) existing.remove();

    const viewer = el('div', 'dk-viewer');
    viewer.id = 'deck-viewer';
    viewer.hidden = true;
    viewer.setAttribute('role', 'dialog');
    viewer.setAttribute('aria-modal', 'true');
    viewer.setAttribute('aria-label', 'Speaker slide deck');

    const bar = el('header', 'dk-bar');
    const meta = el('div', 'dk-meta');
    const slot = el('span', 'dk-slot');
    const who = el('strong', 'dk-who');
    const statusPill = el('span', 'dk-status');
    meta.append(slot, who, statusPill);

    const controls = el('div', 'dk-controls');
    const dlLink = el('a', 'dk-btn dk-dl', 'Download');
    dlLink.setAttribute('download', '');
    dlLink.hidden = true;

    const extLink = el('a', 'dk-btn dk-ext', 'Open in tab');
    extLink.setAttribute('target', '_blank');
    extLink.setAttribute('rel', 'noopener');

    const closeBtn = el('button', 'dk-btn dk-close', 'Back to show · Esc');
    closeBtn.type = 'button';
    closeBtn.addEventListener('click', e => {
      e.stopPropagation();
      close();
    });

    controls.append(dlLink, extLink, closeBtn);
    bar.append(meta, controls);

    const iframe = el('iframe', 'dk-iframe');
    iframe.setAttribute('title', 'Speaker slide deck');
    iframe.setAttribute('allow', 'fullscreen');
    iframe.addEventListener('load', () => {
      if (!activeId || !pendingFocusIframe) return;
      pendingFocusIframe = false;
      const src = iframe.getAttribute('src') || '';
      if (!src || src === 'about:blank') return;
      const cur = document.activeElement;
      if (cur === closeBtn || cur === document.body || cur === viewer) {
        try { iframe.focus({ preventScroll: true }); } catch {}
        try { iframe.contentWindow?.focus(); } catch {}
      }
    });

    viewer.append(bar, iframe);

    // Keep clicks, touches, and wheel scrolls inside the overlay from reaching app.js.
    for (const evt of ['click', 'pointerdown', 'touchstart', 'touchend', 'wheel']) {
      viewer.addEventListener(evt, stopBubble);
    }

    document.body.appendChild(viewer);
    ui = { viewer, slot, who, statusPill, dlLink, extLink, closeBtn, iframe };
  }

  function mountLaunchers() {
    triggers.clear();
    for (const d of decks) {
      const slide = document.getElementById(d.slideId || d.id);
      if (!slide) continue;

      const prev = slide.querySelector('.dk-actions');
      if (prev) prev.remove();

      const st = normStatus(d.status);
      const wrap = el('div', `dk-actions is-${st}`);
      wrap.addEventListener('click', stopBubble);
      wrap.addEventListener('touchend', stopBubble);

      const openBtn = el('button', `dk-open is-${st}`);
      openBtn.type = 'button';
      openBtn.dataset.deckId = d.id;
      if (st === 'ready') openBtn.appendChild(makeSlidesIcon());
      openBtn.appendChild(el('span', '', buttonLabel(d)));
      openBtn.setAttribute(
        'aria-label',
        st === 'ready'
          ? `Open slides for ${d.speaker}`
          : `${buttonLabel(d)} for ${d.speaker}`
      );
      openBtn.addEventListener('click', e => {
        e.stopPropagation();
        if (document.body.classList.contains('editing')) return;
        open(d.id);
      });
      wrap.appendChild(openBtn);
      triggers.set(d.id, openBtn);

      if (st === 'ready') {
        const n = Number(d.slideCount) || 0;
        if (n > 0) {
          wrap.appendChild(el('span', 'dk-count', `${n} ${n === 1 ? 'slide' : 'slides'}`));
        }
        if (safeRel(d.download)) {
          const dl = el('a', 'dk-download');
          dl.setAttribute('href', d.download);
          dl.setAttribute('download', d.downloadName || '');
          dl.setAttribute('aria-label', `Download original slides for ${d.speaker}`);
          dl.append(makeDownloadIcon(), el('span', '', 'Download'));
          dl.addEventListener('click', e => {
            e.stopPropagation();
            if (document.body.classList.contains('editing')) e.preventDefault();
          });
          wrap.appendChild(dl);
        }
      }

      if (slide.classList.contains('partner')) {
        const sub = slide.querySelector('p.sub');
        if (sub) sub.insertAdjacentElement('afterend', wrap);
        else slide.appendChild(wrap);
      } else {
        const info = slide.querySelector('.info') || slide;
        const tsub = info.querySelector('.tsub');
        if (tsub) tsub.insertAdjacentElement('afterend', wrap);
        else info.appendChild(wrap);
      }
    }
  }

  function open(id) {
    if (!ui) buildViewer();
    const d = byId.get(id);
    if (!d || !safeRel(d.viewer)) return false;

    const st = normStatus(d.status);
    lastTrigger = triggers.get(id) || (document.activeElement instanceof HTMLElement ? document.activeElement : null);

    ui.slot.textContent = d.slot || '';
    ui.who.textContent = d.speaker || d.talk || '';
    ui.statusPill.className = `dk-status is-${st}`;
    ui.statusPill.textContent = d.statusLabel || buttonLabel(d);

    if (safeRel(d.download)) {
      ui.dlLink.hidden = false;
      ui.dlLink.setAttribute('href', d.download);
      ui.dlLink.setAttribute('download', d.downloadName || '');
    } else {
      ui.dlLink.hidden = true;
      ui.dlLink.removeAttribute('href');
      ui.dlLink.removeAttribute('download');
    }

    ui.extLink.setAttribute('href', d.viewer);
    ui.viewer.setAttribute('aria-label', `${d.speaker || 'Speaker'} slide deck`);

    activeId = id;
    pendingFocusIframe = true;
    ui.iframe.setAttribute('src', d.viewer);
    ui.viewer.hidden = false;
    document.documentElement.dataset.deckOpen = '1';

    try { ui.closeBtn.focus({ preventScroll: true }); } catch {}
    return true;
  }

  function close() {
    if (!ui || (!activeId && ui.viewer.hidden)) return false;

    activeId = null;
    pendingFocusIframe = false;
    ui.viewer.hidden = true;
    ui.iframe.setAttribute('src', 'about:blank');
    delete document.documentElement.dataset.deckOpen;

    const target = lastTrigger;
    lastTrigger = null;
    if (target && target.isConnected) {
      try { target.focus({ preventScroll: true }); } catch {}
    }
    return true;
  }

  function status() {
    return {
      open: Boolean(activeId),
      activeId,
      count: decks.length,
      source,
      decks: decks.map(d => ({
        id: d.id,
        status: normStatus(d.status),
        statusLabel: d.statusLabel,
        slideCount: Number(d.slideCount) || 0,
      })),
    };
  }

  function setDecks(list, srcName) {
    decks = Array.isArray(list) ? list.filter(d => d && typeof d.id === 'string') : [];
    source = srcName;
    byId.clear();
    for (const d of decks) byId.set(d.id, d);
    mountLaunchers();
  }

  function bindGlobalListeners() {
    window.addEventListener(
      'keydown',
      e => {
        if (!activeId) return;
        if (e.key === 'Escape') {
          e.preventDefault();
          e.stopImmediatePropagation();
          close();
          return;
        }
        if (e.metaKey || e.ctrlKey || e.altKey) return;
        if (!BLOCK_KEYS.has(e.key)) return;
        const onTopControl =
          (e.key === 'Enter' || e.key === ' ') &&
          Boolean(e.target?.closest?.('#deck-viewer .dk-bar a, #deck-viewer .dk-bar button'));
        if (!onTopControl) e.preventDefault();
        e.stopImmediatePropagation();
      },
      true
    );

    window.addEventListener('message', ev => {
      if (!activeId || !ui) return;
      if (ev.origin !== location.origin) return;
      if (ev.source !== ui.iframe.contentWindow) return;
      if (ev.data && ev.data.type === CLOSE_MSG) close();
    });

    if (!IS_PREVIEW) {
      try {
        const ch = new BroadcastChannel(CHANNEL_NAME);
        ch.addEventListener('message', ev => {
          const msg = ev.data;
          if (!msg || typeof msg !== 'object') return;
          if (msg.type === 'flash' && typeof msg.id === 'string') open(msg.id);
          else if (msg.type === 'close') close();
        });
      } catch {}
    }
  }

  async function init() {
    buildViewer();
    bindGlobalListeners();
    try {
      const res = await fetch(MANIFEST_URL, { cache: 'no-cache' });
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      const data = await res.json();
      if (!data || !Array.isArray(data.decks)) throw new Error('Invalid manifest');
      setDecks(data.decks, 'manifest');
    } catch {
      setDecks(FALLBACK_DECKS, 'fallback');
    }
  }

  window.Decks = { open, close, status };

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', init, { once: true });
  } else {
    init();
  }
})();
