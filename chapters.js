// Chapter intros: when the show crosses into a new part of the day, the gift ribbon ties over the slide, the bow pops,
// unties, and the camera flies forward through the night (depth planes in #sky, warp snow); the next chapter's set
// arrives out of the distance, a gold medallion shows the chapter, then the chapter's first slide ignites in.
// Chapter.enter(section, done) runs it and calls done() at the moment the slide should change; Chapter.skip() finishes now.
const Chapter = (() => {
  const CH = {
    arrival: { n: 1, name: 'Arrival', line: 'Doors, opening and kick-off' },
    games: { n: 2, name: 'Game Night', line: 'Mad Gab: say it out loud' },
    talks: { n: 3, name: 'Morning Talks', line: 'Speakers and partners' },
    afternoon: { n: 4, name: 'The Afternoon', line: 'Closing spiel, raffle and lunch' },
    evening: { n: 5, name: 'The Evening', line: 'Evening talks and Madame Oracle' },
    highlights: { n: 6, name: 'Highlights', line: 'Executive offices and networking' },
    tech: { n: 7, name: 'Tech Departments', line: 'Six departments, eight minutes each' },
    finale: { n: 8, name: 'Finale', line: 'Members, gifts and thank-yous' },
  };
  // the beats, in ms from the start (chapters.css carries the same numbers as animation delays)
  const AT = { swap: 1900, burst: 2650, slide: 4800, end: 5500 };
  const deck = document.getElementById('deck'), root = document.documentElement;
  const BOW = '<svg viewBox="0 0 512 260" aria-hidden="true"><g fill="none" stroke-linecap="round">'
    + '<path d="M256 150C226 90 170 60 140 80c-34 24 10 70 116 70" stroke="url(#chb)" stroke-width="30"/>'
    + '<path d="M256 150c30-60 86-90 116-70 34 24-10 70-116 70" stroke="url(#chb)" stroke-width="30"/>'
    + '<path d="M256 150c-14 30-40 60-70 80M256 150c14 30 40 60 70 80" stroke="url(#chb)" stroke-width="26"/></g>'
    + '<circle cx="256" cy="150" r="26" fill="url(#chb)"/>'
    + '<defs><linearGradient id="chb" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#F2C4FF"/><stop offset=".45" stop-color="#CE5FF7"/><stop offset="1" stop-color="#7B2CBF"/></linearGradient></defs></svg>';
  const el = document.createElement('div');
  el.id = 'chapter'; el.hidden = true; el.setAttribute('aria-live', 'polite');
  el.innerHTML = '<i class="ch-veil"></i><i class="ch-rib h"></i><i class="ch-rib v"></i><div class="ch-bow">' + BOW + '</div><i class="ch-flash"></i>'
    + '<div class="ch-card"><div class="ch-medal"><i class="ch-halo"></i><i class="ch-art"></i><i class="ch-ring"></i><i class="ch-ticks"></i><i class="ch-sheen"></i></div>'
    + '<div class="ch-text"><p class="ch-num"></p><h2 class="ch-name"></h2><p class="ch-line"></p><p class="ch-time"></p></div></div>';
  deck.append(el);
  const $ = s => el.querySelector(s);
  let timers = [], pending = null, busy = false, tone = () => {};

  const pad = n => String(n).padStart(2, '0');
  // the chapter's time: from the first printed time range of its first slides to the last of its last ones
  function span(id) {
    const times = [...deck.querySelectorAll(`section[data-chapter="${id}"] [data-seg-time]`)].map(e => e.textContent.split(/\s+[–-]\s+/));
    if (!times.length) return '';
    // a range reads "12:35 – 12:45 PM" (AM/PM printed once) or "11:50 AM – 12:10 PM"
    const mer = s => (s.match(/[AP]M$/) || [''])[0];
    const first = times[0], last = times.at(-1);
    const a = first[0], aMer = mer(a) || mer(first[1] || ''), b = (last[1] || last[0]).trim(), bMer = mer(b);
    const start = a.replace(/\s*[AP]M$/, '');
    return aMer && aMer !== bMer ? `${start} ${aMer} – ${b}` : `${start} – ${b}`;
  }
  function letters(text) {
    const name = $('.ch-name'); name.textContent = '';
    name.setAttribute('aria-label', text);
    [...text].forEach((ch, i) => { const s = document.createElement('span'); s.className = ch === ' ' ? 'sp' : 'l'; s.style.setProperty('--i', i); s.textContent = ch; s.setAttribute('aria-hidden', 'true'); name.append(s); });
    name.style.fontSize = ''; // fit the longest name to its column
    const f = parseFloat(getComputedStyle(name).fontSize), over = name.scrollWidth / name.clientWidth; // one measure, one fit
    if (over > 1) name.style.fontSize = Math.floor(f / over) + 'px';
  }
  const later = (ms, fn) => timers.push(setTimeout(fn, ms));
  function finish() {
    timers.forEach(clearTimeout); timers = [];
    const go = pending; pending = null;
    if (go) go();
    root.classList.remove('ch-fly', 'ch-cut'); deck.classList.remove('ch-hide');
    el.classList.remove('play'); el.hidden = true; busy = false;
  }

  function enter(section, done) {
    if (busy) finish();
    const id = section.dataset.chapter, c = CH[id];
    if (!c) return done();
    busy = true; pending = done;
    $('.ch-num').textContent = `Chapter ${pad(c.n)} of 08`;
    letters(c.name);
    $('.ch-line').textContent = c.line;
    $('.ch-time').textContent = span(id);
    $('.ch-time').hidden = !$('.ch-time').textContent;
    el.dataset.ch = id; el.hidden = false;
    void el.offsetWidth; // restart every CSS beat
    el.classList.add('play'); deck.classList.add('ch-hide'); root.classList.add('ch-fly');
    tone(523, 0.18, 0.04, 'triangle'); later(450, () => tone(784, 0.3, 0.05, 'triangle'));
    later(700, () => { if (typeof Sky !== 'undefined' && Sky.warp) Sky.warp(2300); });
    // mid-flight, while the planes are blown out, the next set takes the stage without a crossfade
    later(AT.swap, () => {
      root.classList.add('ch-cut');
      root.dataset.scene = section.dataset.scene || root.dataset.scene;
      root.dataset.mood = section.dataset.mood || root.dataset.mood;
      requestAnimationFrame(() => requestAnimationFrame(() => root.classList.remove('ch-cut')));
    });
    later(AT.burst, () => {
      const r = $('.ch-medal').getBoundingClientRect();
      if (typeof Sky !== 'undefined') Sky.burst(r.left + r.width / 2, r.top + r.height / 2, 140, 'gold');
      [659, 880, 1047, 1319].forEach((hz, k) => later(k * 90, () => tone(hz, 0.45, 0.04, 'sine')));
    });
    later(AT.slide, () => { const go = pending; pending = null; deck.classList.remove('ch-hide'); if (go) go(); });
    later(AT.end, finish);
  }
  return { enter, skip: finish, get busy() { return busy; }, init(o = {}) { if (o.tone) tone = o.tone; }, chapters: CH };
})();
