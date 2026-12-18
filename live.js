// Live show control, shared by the presenter (app.js) and the admin studio.
// One state shape, one sanitizer, one channel. Same-origin only: BroadcastChannel, localStorage, and
// IndexedDB never cross origins, so only windows of this local server can drive the deck.
const Live = (() => {
  const ROT = [0, 90, 180, 270];
  const MOODS = ['auto', 'full', 'mid', 'low', 'quiet'];
  const SCENES = ['auto', 'parol', 'games', 'cabin', 'village', 'lake', 'town', 'city', 'finale', 'photo'];
  const BANNER_STYLES = ['pill', 'bar'];
  const hhmm = v => (typeof v === 'string' && /^([01]\d|2[0-3]):[0-5]\d$/.test(v) ? v : null);
  const str = (v, n) => (typeof v === 'string' ? v.slice(0, n) : '');
  const obj = v => (v && typeof v === 'object' && !Array.isArray(v) ? v : {});
  const num = (v, lo, hi, d) => (typeof v === 'number' && Number.isFinite(v) ? Math.min(hi, Math.max(lo, v)) : d);
  const int = (v, lo, hi, d) => Math.round(num(v, lo, hi, d));
  const PIECE = /^[a-z0-9-]+\|\d{1,3}(\/\d{1,3}){0,8}$/;
  const ASSET_KEY = /^[a-z0-9-]+$/;
  const ASSET_MIME = new Set(['image/png', 'image/jpeg', 'image/webp']);
  const lay = v => {
    const o = { x: Math.round(num(v.x, -3000, 3000, 0)), y: Math.round(num(v.y, -3000, 3000, 0)), k: Math.round(num(v.k, 0.2, 4, 1) * 100) / 100 };
    if (typeof v.text === 'string') o.text = v.text.slice(0, 600);
    if (v.hide === true) o.hide = true;
    return o;
  };
  // a Slido QR the team drops in: a small PNG/JPEG/WebP data URL only, nothing else gets near an <img>
  const QR = /^data:image\/(png|jpeg|webp);base64,[A-Za-z0-9+/]+={0,2}$/;
  const qr = v => (typeof v === 'string' && v.length <= 400000 && QR.test(v) ? v : '');
  // one entry per person: 'Ann' and 'ann ' are the same name (case and spacing ignored)
  const names = (v, n) => {
    const seen = new Set();
    return (Array.isArray(v) ? v : []).filter(x => typeof x === 'string').map(x => x.replace(/\s+/g, ' ').trim().slice(0, 60))
      .filter(x => { const k = x.toLowerCase(); if (!x || seen.has(k)) return false; seen.add(k); return true; }).slice(0, n);
  };
  // the show runs on the venue's clock (BGC, Manila), whatever timezone the presenting laptop is set to
  const TZ = 'Asia/Manila';
  const zfmt = new Intl.DateTimeFormat('en-CA', { timeZone: TZ, year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', second: '2-digit', hourCycle: 'h23' });
  const zoned = (d = new Date()) => {
    const p = Object.fromEntries(zfmt.formatToParts(d).map(x => [x.type, x.value]));
    return { date: `${p.year}-${p.month}-${p.day}`, sec: +p.hour * 3600 + +p.minute * 60 + +p.second + d.getMilliseconds() / 1000 };
  };
  const nowSec = () => zoned().sec, today = () => zoned().date;
  // whole days from today (venue time) to an ISO date: countdowns aim at the event day, not today's clock
  const daysTo = iso => { if (!/^\d{4}-\d{2}-\d{2}$/.test(iso || '')) return 0; const [y, m, d] = iso.split('-').map(Number), [a, b, c] = zoned().date.split('-').map(Number); return Math.round((Date.UTC(y, m - 1, d) - Date.UTC(a, b - 1, c)) / 864e5); };
  const min = t => +t.slice(0, 2) * 60 + +t.slice(3);
  const hm = m => { m = ((Math.round(m) % 1440) + 1440) % 1440; return `${String(Math.floor(m / 60)).padStart(2, '0')}:${String(m % 60).padStart(2, '0')}`; };
  const clock = t => { const m = min(t), h = Math.floor(m / 60) % 12 || 12; return [`${h}:${String(m % 60).padStart(2, '0')}`, m < 720 ? 'AM' : 'PM']; };
  const range = (a, b) => { const [x, p] = clock(a), [y, q] = clock(b); return p === q ? `${x} – ${y} ${q}` : `${x} ${p} – ${y} ${q}`; };

  // Anything read from storage, the channel or an imported file goes through here: unknown keys drop,
  // ids must exist in this deck's program, strings are capped, times must be HH:MM.
  function clean(raw, prog) {
    const s = obj(raw), segIds = new Set(prog.segments.map(g => g.id));
    const slideIds = new Set(prog.slides.map(x => x.id)), keys = new Set(Object.keys(prog.fields));
    const order = (Array.isArray(s.order) ? s.order : []).filter(x => segIds.has(x));
    for (const g of prog.segments) if (!order.includes(g.id)) order.push(g.id);
    const hold = obj(s.hold), banner = obj(s.banner), raffle = obj(s.raffle), sky = obj(s.sky), media = obj(s.media);
    return {
      order: [...new Set(order)],
      skip: [...new Set((Array.isArray(s.skip) ? s.skip : []).filter(x => segIds.has(x) || slideIds.has(x)))],
      times: Object.fromEntries(Object.entries(obj(s.times)).filter(([k, v]) => segIds.has(k) && Array.isArray(v) && hhmm(v[0]) && hhmm(v[1])).map(([k, v]) => [k, [v[0], v[1]]])),
      edits: Object.fromEntries(Object.entries(obj(s.edits)).filter(([k, v]) => keys.has(k) && typeof v === 'string').map(([k, v]) => [k, v.slice(0, 400)])),
      hold: { on: hold.on === true, title: str(hold.title, 60), msg: str(hold.msg, 200), until: hhmm(hold.until) },
      banner: { on: banner.on === true, text: str(banner.text, 160) },
      bannerStyle: BANNER_STYLES.includes(s.bannerStyle) ? s.bannerStyle : 'pill',
      media: {
        on: media.on === true,
        id: ASSET_KEY.test(media.id || '') ? media.id : '',
        caption: str(media.caption, 140),
        fit: media.fit === 'cover' ? 'cover' : 'contain',
      },
      black: s.black === true,
      rot: ROT.includes(s.rot) ? s.rot : 0,
      qr: qr(s.qr),
      sky: {
        mood: MOODS.includes(sky.mood) ? sky.mood : 'auto',
        scene: SCENES.includes(sky.scene) ? sky.scene : 'auto',
        snow: int(sky.snow, 0, 200, 100),
        speed: int(sky.speed, 0, 200, 100),
        aurora: int(sky.aurora, 0, 100, 50),
        glow: int(sky.glow, 0, 160, 100),
        calm: sky.calm === true,
      },
      assetVer: int(s.assetVer, 0, 1000000000, 0),
      // raffle entries stay in this browser; drawn names keep their order, unique stops a second win
      raffle: { names: names(raffle.names, 800), drawn: Array.isArray(raffle.drawn) ? raffle.drawn.filter(x => typeof x === 'string').map(x => x.slice(0, 60)).slice(-800) : [], unique: raffle.unique !== false },
      // moved, resized, rewritten or hidden pieces, keyed "slide-id|child/path"
      layout: Object.fromEntries(Object.entries(obj(s.layout)).filter(([k, v]) => PIECE.test(k) && slideIds.has(k.split('|')[0]) && v && typeof v === 'object').slice(0, 800).map(([k, v]) => [k, lay(v)])),
    };
  }

  function open(prog, onMsg) {
    const KEY = `ppt-live:${prog.id}`, ch = new BroadcastChannel(KEY);
    ch.onmessage = e => onMsg(obj(e.data));
    return {
      load: () => { try { return clean(JSON.parse(localStorage.getItem(KEY)), prog); } catch { return clean({}, prog); } },
      save: s => { s = clean(s, prog); localStorage.setItem(KEY, JSON.stringify(s)); ch.postMessage({ t: 'state', s }); return s; },
      send: m => ch.postMessage(m),
    };
  }

  // Same-origin IndexedDB stores for live asset overrides ('overrides') and custom stage stills ('media').
  const [assets, media] = (() => {
    const DB = 'cg-studio-assets', STORES = ['overrides', 'media'];
    let dbp = null;
    const openDb = () => {
      if (dbp) return dbp;
      dbp = new Promise((res, rej) => {
        if (typeof indexedDB === 'undefined') return rej(new Error('IndexedDB unavailable'));
        const rq = indexedDB.open(DB, 2);
        rq.onupgradeneeded = () => {
          for (const st of STORES) {
            if (!rq.result.objectStoreNames.contains(st)) rq.result.createObjectStore(st);
          }
        };
        rq.onsuccess = () => res(rq.result);
        rq.onerror = () => rej(rq.error);
      });
      return dbp;
    };
    const makeStore = storeName => ({
      async list() {
        try {
          const db = await openDb();
          return await new Promise((res, rej) => {
            const out = {}, tx = db.transaction(storeName, 'readonly'), st = tx.objectStore(storeName), rq = st.openCursor();
            rq.onsuccess = () => {
              const c = rq.result;
              if (!c) return res(out);
              if (ASSET_KEY.test(c.key) && c.value && c.value.blob) out[c.key] = c.value;
              c.continue();
            };
            rq.onerror = () => rej(rq.error);
          });
        } catch {
          return {};
        }
      },
      async set(key, record) {
        if (!ASSET_KEY.test(String(key))) throw new Error('Invalid asset key');
        const rec = obj(record);
        if (!(rec.blob instanceof Blob) || !ASSET_MIME.has(rec.blob.type)) throw new Error('Use a PNG, JPEG, or WebP image.');
        const cleanRec = {
          blob: rec.blob,
          name: str(rec.name || `${key}.png`, 120),
          type: rec.blob.type,
          width: int(rec.width, 0, 8192, 0),
          height: int(rec.height, 0, 8192, 0),
          bytes: int(rec.bytes ?? rec.blob.size, 0, 20000000, rec.blob.size),
          updated: int(rec.updated ?? Date.now(), 0, 9999999999999, Date.now()),
        };
        const db = await openDb();
        return await new Promise((res, rej) => {
          const tx = db.transaction(storeName, 'readwrite');
          tx.objectStore(storeName).put(cleanRec, key);
          tx.oncomplete = () => res(cleanRec);
          tx.onerror = () => rej(tx.error);
        });
      },
      async remove(key) {
        if (!ASSET_KEY.test(String(key))) return;
        const db = await openDb();
        return await new Promise((res, rej) => {
          const tx = db.transaction(storeName, 'readwrite');
          tx.objectStore(storeName).delete(key);
          tx.oncomplete = () => res();
          tx.onerror = () => rej(tx.error);
        });
      },
      async clear() {
        const db = await openDb();
        return await new Promise((res, rej) => {
          const tx = db.transaction(storeName, 'readwrite');
          tx.objectStore(storeName).clear();
          tx.oncomplete = () => res();
          tx.onerror = () => rej(tx.error);
        });
      },
    });
    return STORES.map(makeStore);
  })();

  // effective [start, end] of a segment and the slide sequence the presenter walks
  const times = (prog, s, g) => (Object.hasOwn(s.times, g.id) ? s.times[g.id] : [g.start, g.end]);
  const seq = (prog, s) => {
    const skip = new Set(s.skip), byId = new Map(prog.segments.map(g => [g.id, g]));
    return s.order.flatMap(id => (skip.has(id) ? [] : byId.get(id).slides.filter(n => !skip.has(prog.slides[n].id))));
  };
  // who can still win: entries, minus past winners when each person wins once
  const pool = s => { if (!s.raffle.unique) return s.raffle.names; const won = new Set(s.raffle.drawn.map(x => x.toLowerCase())); return s.raffle.names.filter(x => !won.has(x.toLowerCase())); };
  return { clean, open, assets, media, times, seq, pool, min, hm, range, clock, hhmm, TZ, nowSec, today, daysTo };
})();
