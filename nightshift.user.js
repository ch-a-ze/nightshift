// ==UserScript==
// @name         Nightshift — dark theme for Nitro Type
// @namespace    nightshift-nitrotype
// @version      1.0.6
// @description  A soft dark theme for Nitro Type: 18 gradient colors that can change on their own, a Winter Night track with snowfall, a race that fills your screen, and a clean stats layout for Mod Suite. Fan-made; not affiliated with Nitro Type.
// @author       speedyspeedster724
// @license      Copyright speedyspeedster724
// @contributionURL https://www.nitrotype.com/racer/speedyspeedster724
// @homepageURL  https://github.com/ch-a-ze/nightshift
// @supportURL   https://github.com/ch-a-ze/nightshift/issues
// @updateURL    https://raw.githubusercontent.com/ch-a-ze/nightshift/main/nightshift.user.js
// @downloadURL  https://raw.githubusercontent.com/ch-a-ze/nightshift/main/nightshift.user.js
// @match        https://www.nitrotype.com/*
// @match        https://nitrotype.com/*
// @run-at       document-start
// @grant        none
// ==/UserScript==

/*
 * Nightshift is a fan-made theme. It is not made by, affiliated with, or endorsed by Nitro Type or Teaching.com.
 * It only changes how Nitro Type looks on your own screen: it never types for you, never changes races or scores,
 * and never sends anything anywhere. Turn it off any time with the switch at the bottom of its menu (or Alt + D).
 * Nightshift is free. If you enjoy it, the Support button in its menu links to the creator's racer page.
 */
(function () {
  'use strict';

  // v8: Nitro Type runs the race inside an inner frame, so this script runs in both the outer page and that frame.
  // Only the frame that actually holds the race shows the settings pill (that is what caused two of them).
  if (window.__ntdConsoleV8) return;
  window.__ntdConsoleV8 = true;

  /* ------------------------------------------------------------------ *
   *  0. v10: WINTER NIGHT TRACK + SNOWFALL
   *  The game reads every track (its pictures, and where each piece goes) from one big data file as the race loads.
   *  We step in right there: every track can become our own Winter Night track, and rain or leaves become the game's
   *  own snowfall (so it falls and drifts with the race like the game's own weather). Nothing else in the game changes.
   * ------------------------------------------------------------------ */
  const KEY_TRACK = 'nt-dark-track';           // 'winter' (default) | 'original'
  const KEY_SNOWFALL = 'nt-dark-snowfall';     // '1' (default) = snow instead of rain / leaves
  const KEY_LIGHTS = 'nt-dark-lights';         // '1' = string lights along the top of the track
  const TRK_VER = 'ntdwinter2';                // marks our track pictures, so we can hand the game our own (1.0.6: calmer road)
  const lsGet = (k, d) => { try { const v = localStorage.getItem(k); return v === null ? d : v; } catch (e) { return d; } };
  // v14: Race size. 'fit' (default) scales the race and stats up until the race fills the screen's height,
  // 'wide' fills the width, 'normal' leaves Nitro Type's own size.
  const KEY_SIZE = 'nt-dark-size';
  // v17.3: the theme can be switched off entirely (the switch at the bottom of the menu, or Alt + D)
  const KEY_ON = 'nt-dark-on';
  let themeOn = lsGet(KEY_ON, '1') !== '0';
  // 1.0.4: Nightshift needs a browser from 2023 or newer (Chrome or Edge 111, Firefox 121, Safari 16.4). On an older
  // one the race keeps Nitro Type's own look (instead of a half-styled page) and the menu says to update the browser.
  const SUPPORTED = (() => { try { return CSS.supports('color', 'color-mix(in srgb, red 50%, blue)') && CSS.supports('selector(:has(a))'); } catch (e) { return false; } })();
  // Race size scales the race with CSS zoom; a browser without it (Firefox before 126) keeps Nitro Type's own size.
  const CAN_ZOOM = (() => { try { return CSS.supports('zoom', '1'); } catch (e) { return false; } })();
  const SIZES = ['normal', 'fit', 'wide'];
  // 1.0.4: stats = whether Mod Suite's stats sat under the race last time. They need room under the race; without
  // them the race can use the whole height. 'wide' is never wider than the window.
  const sizeGuess = (mode, w, h, stats) => {
    if (mode === 'normal') return 1;
    const zw = (w - 2 * Math.max(36, w * 0.025)) / 1024;
    if (mode === 'wide') return Math.max(0.66, Math.min(1.8, zw));
    const z = Math.min(zw, stats === false ? (h - 58) / 672 : (h - 320) / 620);
    return Math.max(0.66, Math.min(1.8, z));
  };
  // The game draws its track at the screen's pixel density when the race loads. When the race is shown bigger,
  // the game is told to draw it at a matching higher density, so the bigger track stays sharp instead of stretched.
  try {
    const realDpr = window.devicePixelRatio || 1;
    const mode = SIZES.includes(lsGet(KEY_SIZE, 'fit')) ? lsGet(KEY_SIZE, 'fit') : 'fit';
    let lay = null; try { lay = JSON.parse(lsGet('nt-dark-layout', 'null')); } catch (e) {}
    if (!lay || typeof lay !== 'object') lay = null;
    let k = Math.min(1.6, sizeGuess(mode, window.innerWidth, window.innerHeight, lay ? lay.s : undefined));
    // v17.1: the exact size from the last race in this same window wins over the guess
    if (lay && lay.w === window.innerWidth && lay.h === window.innerHeight && lay.m === mode && lay.z > 0) k = Math.min(1.6, lay.z);
    // 1.0.4: with Nitro Type's own Widescreen on, the race is not scaled, so the track needs no extra sharpness;
    // and the track is never drawn more than 4096 pixels wide (some graphics chips can't go past that)
    if (lay && lay.fs) k = 1;
    k = Math.min(k, 4 / realDpr);
    if (SUPPORTED && CAN_ZOOM && themeOn && k > 1.05) Object.defineProperty(window, 'devicePixelRatio', { configurable: true, get: () => realDpr * k });
  } catch (e) {}
  let trackMode = lsGet(KEY_TRACK, 'winter') === 'original' ? 'original' : 'winter';
  let snowfallOn = lsGet(KEY_SNOWFALL, '1') !== '0';
  let lightsOn = lsGet(KEY_LIGHTS, '1') === '1';
  // 1.0.6: what Nightshift knows about the game's track list is kept on the page itself, one record per page, so the
  // page around the race and the race's own copy of Nightshift (see guardRaceFrames) share it.
  const TRACKS_SYM = Symbol.for('nightshift.tracks');
  const PARSE_SYM = Symbol.for('nightshift.parseHook');
  const IMG_SYM = Symbol.for('nightshift.trackImages');
  const NATIVE_SYM = Symbol.for('nightshift.parseNative');
  const REFRAME_SYM = Symbol.for('nightshift.reframe');
  const RELOAD_SYM = Symbol.for('nightshift.raceAgain');
  const MISS_KEY = 'nt-dark-trackmiss';
  function trackState(w) {
    try {
      const doc = w.document;
      let st = w[TRACKS_SYM];
      if (!st || st.doc !== doc) {
        st = { doc, M: null, saved: {}, req: null, late: false, missed: false };
        Object.defineProperty(w, TRACKS_SYM, { value: st, configurable: true, writable: true });
      }
      return st;
    } catch (e) { return null; }
  }
  const tracksHere = () => { const st = trackState(window); return st ? st.M : null; };
  const isManifest = (o) => { try { return !!(o && typeof o === 'object' && o.tracks && o.spritesheets && o.tracks.speedway); } catch (e) { return false; } };
  // the track settings: this page's own, or fresh from storage (which every frame of the site shares) for a race frame
  // looked after from outside
  function trackPrefs(w) {
    if (w === window) { const on = SUPPORTED && themeOn; return { on, winter: on && trackMode === 'winter', snow: snowfallOn, lights: lightsOn }; }
    const on = SUPPORTED && lsGet(KEY_ON, '1') !== '0';
    return { on, winter: on && lsGet(KEY_TRACK, 'winter') !== 'original', snow: lsGet(KEY_SNOWFALL, '1') !== '0', lights: lsGet(KEY_LIGHTS, '1') === '1' };
  }

  // The game reads its track list once, as it starts; we step in the moment it is read.
  function hookParse(w) {
    try {
      const J = w.JSON, native = J.parse;
      if (typeof native !== 'function' || native[PARSE_SYM]) return;   // one of ours is already there
      const st = trackState(w);
      if (!st || st.M) return;
      const hook = function () {
        const out = native.apply(this, arguments);
        try { if (isManifest(out)) adoptTracks(w, out); } catch (e) {}
        return out;
      };
      Object.defineProperty(hook, PARSE_SYM, { value: true });
      Object.defineProperty(hook, NATIVE_SYM, { value: native });
      J.parse = hook;
    } catch (e) {}
  }
  function adoptTracks(w, M) {
    const st = trackState(w);
    if (!st || st.M || !isManifest(M)) return;
    st.M = M;
    // found it: step back out of the way (only if no other script has wrapped JSON.parse since; theirs stays)
    try { const cur = w.JSON.parse; if (cur && cur[PARSE_SYM] && typeof cur[NATIVE_SYM] === 'function') w.JSON.parse = cur[NATIVE_SYM]; } catch (e) {}
    for (const id of Object.keys(M.tracks)) for (const v of Object.keys(M.tracks[id] || {})) {
      const path = `tracks/${id}/${v}`;
      st.saved[path] = { id, v, comp: M.tracks[id][v], sheet: M.spritesheets[path] };
    }
    applyTrackMode(w);
    try { if (/^\/race(\/|$)/.test(w.location.pathname)) w.sessionStorage.removeItem(MISS_KEY); } catch (e) {}
  }
  // Called when the list is read, and again when a setting changes (the game picks it up from the next race).
  function applyTrackMode(w = window) {
    const st = trackState(w), M = st && st.M;
    if (!M) return;
    const p = trackPrefs(w);
    // a race frame looked after from outside gets its lists made in its own world, like the game's own
    const own = w === window;
    const mk = (x) => (own ? x : w.JSON.parse(JSON.stringify(x)));
    const snow = st.saved['tracks/snow/default'];
    const snowFx = snow && snow.comp && snow.comp.effect;
    const sheet = p.winter ? mk(winterFrames()) : null;   // off: the game's own tracks, untouched
    for (const path of Object.keys(st.saved)) {
      const o = st.saved[path];
      if (!o.comp || typeof o.comp !== 'object') continue;
      const comp = Object.assign(own ? {} : new w.Object(), o.comp);
      if (p.winter) {
        comp.track = mk(winterLayout(p.lights));
        comp.lighting = mk({ alpha: 0.4, x: -7, y: 15 });
        M.spritesheets[path] = sheet;
        if (p.snow && snowFx) comp.effect = snowFx; else delete comp.effect;
      } else {
        M.spritesheets[path] = o.sheet;
        if (p.on && p.snow && snowFx) comp.effect = snowFx;
      }
      M.tracks[o.id][o.v] = comp;
    }
  }

  // 1.0.6: the browser sometimes starts Nightshift a moment after the page has begun (more often inside the race's
  // frame). If the page read its track list before that, the step above never sees it, so Nightshift finds the list in
  // the page's loaded code instead. Winter Night can still be handed over then, as long as the race hasn't picked its
  // track: the race picks it, and starts loading its pictures, in one go right after it first sets its loading status
  // (swapping afterwards would break the race's loading).
  function findManifest(w, st) {
    try { const R = w.RENDERER, M = R && R.animator && R.animator.manifest; if (isManifest(M)) return M; } catch (e) {}
    try {
      if (!st.req) {
        const q = w.webpackJsonp;
        if (!q || typeof q.push !== 'function' || q.push === w.Array.prototype.push) return null;   // the page's code hasn't started
        const id = 'ntd-tracks-' + Math.random().toString(36).slice(2);
        q.push([[id], { [id]: (m, e, r) => { st.req = r; } }, [[id]]]);
        if (!st.req) st.req = { c: null };   // asked once; never again for this page
      }
      const cache = st.req.c;
      if (!cache) return null;
      for (const k of Object.keys(cache)) { const ex = cache[k] && cache[k].exports; if (isManifest(ex)) return ex; }
    } catch (e) {}
    return null;
  }
  function trackPicked(w) {
    try {
      const R = w.RENDERER;
      if (R) return typeof R.setLoadingStatus !== 'function' || !!R.loadingStatus;   // a game we don't know: don't risk it
      return !!w.document.querySelector('#raceContainer canvas, .racev3-track canvas');
    } catch (e) { return true; }
  }
  function lateAdopt() {
    const st = trackState(window);
    if (!st || st.M) return true;
    const M = findManifest(window, st);
    if (!M) return false;                          // not read yet: the step above sees it when it is
    if (trackPicked(window)) { raceMissed(window); return true; }
    adoptTracks(window, M);
    return true;
  }
  // Too late for this race (it had already picked its track): start it again once, before it begins (prepared by the
  // page around the race, see reframe; a plain reload if that page has no Nightshift). Never twice in a row.
  function raceMissed(w) {
    try {
      const st = trackState(w);
      if (!st || st.missed || st.M) return;
      st.missed = true;
      if (!trackPrefs(w).winter || !/^\/race(\/|$)/.test(w.location.pathname)) return;
      const R = w.RENDERER;
      if (R && R.state && R.state.isStarted) return;
      const ss = w.sessionStorage, at = +ss.getItem(MISS_KEY) || 0;
      if (Date.now() - at < 20000) {
        ss.removeItem(MISS_KEY);
        console.info('[Nightshift] This race had picked its track before Nightshift could step in, so Winter Night starts with the next race.');
        return;
      }
      ss.setItem(MISS_KEY, String(Date.now()));
      if (!ss.getItem(MISS_KEY)) return;   // can't remember it: never risk a loop
      console.info('[Nightshift] This race had picked its track before Nightshift could step in; starting it again for Winter Night.');
      let ok = false;
      try { const go = w.top && w.top[REFRAME_SYM]; ok = typeof go === 'function' && go(w) === true; } catch (e) {}
      if (!ok) w.location.reload();
    } catch (e) {}
  }

  // Where each picture sits in our two track images (x, y, width, height, which image)
  function winterFrames() {
    return {
      version: TRK_VER, hasJpg: true, hasPng: true,
      road_1: [0, 0, 416, 719, 'jpg'], road_2: [418, 0, 416, 719, 'jpg'],
      bank_1: [0, 721, 416, 254, 'jpg'], bank_2: [418, 721, 416, 254, 'jpg'], bank_3: [836, 721, 416, 254, 'jpg'],
      starting_line: [0, 0, 64, 719, 'png'], finish_line: [66, 0, 138, 719, 'png'], emblem: [206, 0, 240, 240, 'png'],
      pine_1: [448, 0, 180, 180, 'png'], pine_2: [630, 0, 150, 150, 'png'], pine_3: [782, 0, 120, 120, 'png'],
      lamp: [904, 0, 56, 56, 'png'], glow: [206, 242, 256, 256, 'png'], rail: [464, 242, 416, 64, 'png']
    };
  }

  // The layout: same building blocks the game's own tracks use (road tiles 416 wide, scenery above the road).
  function winterLayout(lights) {
    const bank = (img) => ({ type: 'sprite', image: img, props: { 'pivot.y': 1, y: -355 } });
    const road = (img) => ({ type: 'sprite', image: img, role: 'base' });
    const banks = [':pick', 'bank_1', 'bank_2', 'bank_1', 'bank_3'];
    const tiles = (cols, b, r, x) => ({ type: 'repeater', cols, ...(x != null ? { props: { x } } : {}), compose: [bank(b), road(r)] });
    const pines = (cols, x, gap, y, spread) => ({
      type: 'repeater', cols, offsetX: gap, sortBy: 'y', props: { x, y },
      compose: [{ type: 'sprite', image: [':pick', 'pine_1', 'pine_2', 'pine_3', 'pine_2'],
        props: { x: [':rnd', -spread, spread], y: [':rnd', -20, 26], rotation: [':rnd', 0, 360] } }]
    });
    const lamp = (x) => ({ type: 'sprite', image: 'lamp', props: { x, y: -382 } });
    const glow = (x) => ({ type: 'sprite', image: 'glow', props: { x, y: -376, blend: 'add', alpha: 0.72, scale: 2.1 },
      animation: { duration: 2600, flip: true, keyframes: [{ alpha: 0.5 }] } });
    const rail = (cols, x) => ({ type: 'repeater', cols, props: { x }, compose: [{ type: 'sprite', image: 'rail', props: { 'pivot.y': 1, y: -336 } }] });
    const lit = (cols, x) => (lights ? [rail(cols, x)] : []);
    // The game draws each list from the bottom up: things listed first end up on top.
    return {
      start: [
        ...lit(7, -800),
        { type: 'marker', role: 'line', props: { tint: 16711680, width: 1, height: 600, x: -20 } },
        { type: 'group', merge: true, compose: [
          pines(4, -760, 640, -418, 120),
          { type: 'sprite', image: 'starting_line', merge: 'floor' },
          { type: 'sprite', image: 'emblem', merge: 'floor', props: { x: -470, alpha: 0.9 } },
          tiles(7, banks, 'road_1', -800)
        ] }
      ],
      finish: [
        ...lit(7, 0),
        { type: 'group', merge: true, compose: [
          pines(4, 120, 640, -418, 120),
          { type: 'sprite', image: 'finish_line' },
          tiles(7, banks, 'road_1')
        ] }
      ],
      order: [0, 1, 0, 2, 1, 0, 2, 1, 0, 1, 2, 0, 1, 2],
      repeating: [
        // open snowfield, a few pines
        { compose: [...lit(6, 0), { type: 'group', merge: true, compose: [pines(4, 160, 640, -420, 150), tiles(6, banks, 'road_1')] }] },
        // street lamps with warm light spilling onto the snow
        { compose: [
          ...lit(6, 0), glow(416), glow(1664),
          { type: 'group', merge: true, compose: [lamp(416), lamp(1664), pines(2, 900, 520, -424, 60), tiles(6, banks, [':pick', 'road_1', 'road_2'])] }
        ] },
        // pine grove
        { compose: [...lit(6, 0), { type: 'group', merge: true, compose: [
          pines(5, 170, 500, -400, 110), pines(9, 40, 280, -430, 90), tiles(6, 'bank_3', 'road_2')
        ] }] }
      ]
    };
  }

  // Our track pictures are painted right here (once), and handed to the game in place of the track's own images.
  const atlasCache = {};
  function hookImages(w) {
    try {
      const P = w.HTMLImageElement.prototype;
      if (Object.prototype.hasOwnProperty.call(P, IMG_SYM)) return;   // one of ours is already there
      const d = Object.getOwnPropertyDescriptor(P, 'src');
      if (!d || !d.set) return;
      Object.defineProperty(P, 'src', {
        configurable: true, enumerable: d.enumerable, get: d.get,
        set(v) {
          if (typeof v === 'string' && v.indexOf(TRK_VER) > 0) {
            const m = /\/tracks\/[^/?]+\/[^/?]+\.(jpg|png)\?/.exec(v);
            if (m) { try { v = atlasCache[m[1]] || (atlasCache[m[1]] = m[1] === 'jpg' ? paintWinterJpg() : paintWinterPng()); } catch (e) {} }
          }
          return d.set.call(this, v);
        }
      });
      Object.defineProperty(P, IMG_SYM, { value: true });
    } catch (e) {}
  }
  hookImages(window);
  hookParse(window);
  if (!lateAdopt()) {
    // keep looking for a little while, in case another script stands between the game and the step above
    let tries = 0;
    const t = setInterval(() => { if (lateAdopt() || ++tries > 150) clearInterval(t); }, 100);
  }

  // 1.0.6: Nitro Type shows each race in a frame inside the page, and that frame reloads itself for every new race. A
  // reloaded page starts before anything can prepare it, and the browser sometimes starts Nightshift in it too late
  // (after the race has picked its track). A brand-new frame is different: the browser keeps its blank starting page
  // for the race page that loads into it, so whatever is set up on that blank page is already in place when the race's
  // own code starts. So the page around the race prepares every race frame the moment it appears, and "race again"
  // puts the same frame back in place (a brand-new one) instead of reloading it. Every race then starts like the first.
  const sameSiteFrame = (f) => { try { const v = f.getAttribute('src'); return !!v && new URL(v, location.href).origin === location.origin; } catch (e) { return false; } };
  function prepFrame(f) {
    try {
      const w = f.contentWindow;
      if (!SUPPORTED || !w || w.location.href !== 'about:blank') return;   // only the blank starting page
      hookImages(w);
      hookParse(w);
    } catch (e) {}
  }
  function reframe(fw) {
    try {
      if (!trackPrefs(fw).on) return false;
      const href = fw.location.href;
      if (new URL(href).origin !== location.origin) return false;
      const all = document.getElementsByTagName('iframe');
      let f = null;
      for (let i = 0; i < all.length; i++) if (all[i].contentWindow === fw) { f = all[i]; break; }
      const box = f && f.parentNode;
      if (!box) return false;
      const next = f.nextSibling, focused = document.activeElement === f;
      box.removeChild(f);
      if (f.getAttribute('src') !== href) f.setAttribute('src', href);   // where the race is now (a reload keeps that)
      box.insertBefore(f, next);
      prepFrame(f);
      if (focused) { try { f.focus(); } catch (e) {} }   // typing goes straight to the next race, as after a reload
      return true;
    } catch (e) { return false; }
  }
  if (window.top === window) {
    try { Object.defineProperty(window, REFRAME_SYM, { value: reframe, configurable: true }); } catch (e) {}
    const seeFrames = (nodes) => {
      for (const n of nodes) {
        if (!n || n.nodeType !== 1) continue;
        if (n.tagName === 'IFRAME') { if (sameSiteFrame(n)) prepFrame(n); continue; }
        if (!n.firstElementChild) continue;
        const l = n.getElementsByTagName('iframe');
        for (let i = 0; i < l.length; i++) if (sameSiteFrame(l[i])) prepFrame(l[i]);
      }
    };
    try {
      new MutationObserver((recs) => {
        for (const r of recs) {
          if (r.type === 'attributes') { if (r.target.tagName === 'IFRAME' && sameSiteFrame(r.target)) prepFrame(r.target); }   // its address set just after it was added
          else if (r.addedNodes.length) seeFrames(r.addedNodes);
        }
      }).observe(document, { childList: true, subtree: true, attributes: true, attributeFilter: ['src'] });
    } catch (e) {}
    seeFrames([document.documentElement]);
  } else {
    // the race frame: Nitro Type's "race again" (also used by Mod Suite) goes through its own reload helper, which
    // reloads this frame; it is handed to the page around the race instead (a plain reload if that page has no Nightshift)
    const wrapRaceAgain = () => {
      try {
        const orig = window.__reloadPage;
        if (typeof orig !== 'function' || orig[RELOAD_SYM] || typeof window.top[REFRAME_SYM] !== 'function') return;
        const me = window;
        const wrapped = function (target) {
          if (target !== me) return orig.apply(this, arguments);
          return orig.call(this, { location: { reload() {
            let ok = false;
            try { const go = me.top[REFRAME_SYM]; ok = typeof go === 'function' && go(me) === true; } catch (e) {}
            if (!ok) me.location.reload();
          } } });
        };
        Object.defineProperty(wrapped, RELOAD_SYM, { value: true });
        window.__reloadPage = wrapped;
      } catch (e) {}
    };
    setInterval(wrapRaceAgain, 500);
  }

  // Any other new race frame (one reloaded some other way) is looked after as well: Winter Night as soon as the frame
  // reads its track list, or the race started again, prepared, if it had already picked its track.
  function guardRaceFrames() {
    const frames = document.getElementsByTagName('iframe');
    for (let i = 0; i < frames.length; i++) {
      let w = null;
      try { w = frames[i].contentWindow; if (!w || !/^\/race(\/|$)/.test(w.location.pathname)) continue; } catch (e) { continue; }
      const st = trackState(w);
      if (!st || st.M || st.late) continue;
      hookImages(w);
      hookParse(w);
      const M = findManifest(w, st);
      if (!M) continue;
      if (trackPicked(w)) { st.late = true; raceMissed(w); continue; }
      adoptTracks(w, M);
    }
  }
  if (window.top === window) setInterval(guardRaceFrames, 40);

  // ---- painting helpers ----
  const seeded = (s) => () => { s |= 0; s = (s + 0x6D2B79F5) | 0; let t = Math.imul(s ^ (s >>> 15), 1 | s); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
  const TAU = Math.PI * 2;
  const LANE_LINES = [150, 287, 423, 559];        // where the game's own lane lines sit (cars drive between them)
  // a wavy edge that repeats every 416 px, so tiles join without a seam
  const wave = (x, a, b, c) => a * Math.sin(TAU * x / 416 * 3 + c) + b * Math.sin(TAU * x / 416 * 7 + c * 2.3) + 0.6 * Math.sin(TAU * x / 416 * 13 + c * 0.7);

  function paintRoad(g, ox, oy, rnd, worn) {
    const w = 416, h = 719;
    g.save(); g.beginPath(); g.rect(ox, oy, w, h); g.clip();
    const gr = g.createLinearGradient(0, oy, 0, oy + h);
    gr.addColorStop(0, '#191e2b'); gr.addColorStop(0.5, '#1f2536'); gr.addColorStop(1, '#191e2b');
    g.fillStyle = gr; g.fillRect(ox, oy, w, h);
    // packed snow where the tyres run
    if (worn) {
      g.filter = 'blur(5px)';
      const lanes = [27].concat(LANE_LINES, [692]);
      for (let i = 0; i < 5; i++) {
        const c = (lanes[i] + lanes[i + 1]) / 2;
        for (const d of [-30, 30]) { g.fillStyle = 'rgba(150,170,210,.065)'; g.fillRect(ox - 30, oy + c + d - 6, w + 60, 12); }   // 1.0.6: same on every tile, so no seams
      }
      g.filter = 'none';
    }
    // a faint dusting of snow (1.0.6: fewer, fainter and soft, so the road doesn't shimmer as it scrolls past)
    g.filter = 'blur(1px)';
    for (let i = 0; i < 60; i++) {
      g.fillStyle = `rgba(200,214,238,${0.03 + rnd() * 0.05})`;
      g.beginPath(); g.arc(ox + rnd() * w, oy + 30 + rnd() * (h - 60), 1.6, 0, TAU); g.fill();
    }
    // lane lines: 1.0.6: one unbroken, soft line per lane instead of dashes (dashes flicker past the eye while you type)
    g.filter = 'blur(1px)';
    g.fillStyle = 'rgba(214,226,246,.24)';
    for (const y of LANE_LINES) g.fillRect(ox - 10, oy + y - 3, w + 20, 6);
    g.filter = 'none';
    // edge lines
    g.fillStyle = 'rgba(214,226,246,.36)';
    g.fillRect(ox, oy + 30, w, 3); g.fillRect(ox, oy + 686, w, 3);
    // ploughed snow along both edges (the top one meets the snowbank above the road)
    const lip = (top) => {
      g.beginPath();
      if (top) { g.moveTo(ox, oy); for (let x = 0; x <= w; x += 4) g.lineTo(ox + x, oy + 17 + wave(x, 3, 1.6, 1.1)); g.lineTo(ox + w, oy); }
      else { g.moveTo(ox, oy + h); for (let x = 0; x <= w; x += 4) g.lineTo(ox + x, oy + h - 20 - wave(x, 3, 1.6, 2.4)); g.lineTo(ox + w, oy + h); }
      g.closePath();
      const lg = g.createLinearGradient(0, top ? oy : oy + h, 0, top ? oy + 22 : oy + h - 26);
      lg.addColorStop(0, '#93a5c4'); lg.addColorStop(1, '#7487aa');
      g.shadowColor = 'rgba(4,8,18,.55)'; g.shadowBlur = 8; g.shadowOffsetY = top ? 3 : -3;
      g.fillStyle = lg; g.fill();
      g.shadowColor = 'transparent';
    };
    lip(true); lip(false);
    g.restore();
  }

  function paintBank(g, ox, oy, rnd, kind) {
    const w = 416, h = 254;
    g.save(); g.beginPath(); g.rect(ox, oy, w, h); g.clip();
    const gr = g.createLinearGradient(0, oy, 0, oy + h);
    gr.addColorStop(0, '#4b5a7c'); gr.addColorStop(0.55, '#62739a'); gr.addColorStop(1, '#7486ab');
    g.fillStyle = gr; g.fillRect(ox, oy, w, h);
    // soft drifts (drawn three times across, so they wrap round the tile edges)
    const drifts = kind === 3 ? 7 : 5;
    for (let i = 0; i < drifts; i++) {
      const x = rnd() * w, y = 40 + rnd() * (h - 80), rx = 60 + rnd() * 90, ry = 16 + rnd() * 20;
      for (const dx of [-w, 0, w]) {
        g.filter = 'blur(9px)';
        g.fillStyle = 'rgba(28,38,66,.32)'; g.beginPath(); g.ellipse(ox + x + dx + 9, oy + y + 7, rx, ry, 0, 0, TAU); g.fill();
        g.fillStyle = 'rgba(178,192,220,.26)'; g.beginPath(); g.ellipse(ox + x + dx - 5, oy + y - 4, rx * 0.92, ry * 0.8, 0, 0, TAU); g.fill();
        g.filter = 'none';
      }
    }
    // little sparkles in the snow
    for (let i = 0; i < 24; i++) {   // 1.0.6: fewer and dimmer, so the snowbanks don't twinkle as they go by
      const x = ox + rnd() * w, y = oy + rnd() * h;
      g.fillStyle = `rgba(235,242,255,${0.12 + rnd() * 0.22})`; g.fillRect(x, y, 1, 1);
    }
    // a soft crease, then the ploughed ridge right at the road
    g.filter = 'blur(3px)';
    g.fillStyle = 'rgba(30,40,68,.35)'; g.fillRect(ox - 10, oy + h - 30, w + 20, 6);
    g.filter = 'none';
    g.beginPath(); g.moveTo(ox, oy + h);
    for (let x = 0; x <= w; x += 4) g.lineTo(ox + x, oy + h - 22 - wave(x, 3, 1.6, 1.1));
    g.lineTo(ox + w, oy + h); g.closePath();
    const rg = g.createLinearGradient(0, oy + h - 28, 0, oy + h);
    rg.addColorStop(0, '#a3b3cf'); rg.addColorStop(1, '#93a5c4');
    g.fillStyle = rg; g.fill();
    g.restore();
  }

  function addGrain(g, w, h, amt, rnd) {
    const im = g.getImageData(0, 0, w, h), d = im.data;
    for (let i = 0; i < d.length; i += 4) { const n = (rnd() - 0.5) * amt; d[i] += n; d[i + 1] += n; d[i + 2] += n * 1.1; }
    g.putImageData(im, 0, 0);
  }

  function paintWinterJpg() {
    const c = document.createElement('canvas'); c.width = 1254; c.height = 977;
    const g = c.getContext('2d', { willReadFrequently: true });
    g.fillStyle = '#1c2233'; g.fillRect(0, 0, c.width, c.height);
    const rnd = seeded(7);
    paintRoad(g, 0, 0, rnd, true);      // 1.0.6: both road tiles alike (they alternate along the track)
    paintRoad(g, 418, 0, rnd, true);
    paintBank(g, 0, 721, seeded(11), 1);
    paintBank(g, 418, 721, seeded(23), 2);
    paintBank(g, 836, 721, seeded(37), 3);
    addGrain(g, c.width, c.height, 4, seeded(3));   // 1.0.6: lighter grain (fine noise shimmers when it moves)
    return c.toDataURL('image/jpeg', 0.9);
  }

  function paintPine(g, cx, cy, S, rnd) {
    const R = S * 0.4;
    // shadow, cast down-right like the cars' shadows
    g.save(); g.filter = `blur(${Math.round(S * 0.04)}px)`;
    g.fillStyle = 'rgba(6,10,24,.5)'; g.beginPath(); g.ellipse(cx + S * 0.07, cy + S * 0.09, R * 1.02, R * 0.96, 0, 0, TAU); g.fill();
    g.restore();
    const tones = ['#122824', '#173430', '#1d403a', '#244c44', '#2c5a50'];
    for (let k = 0; k < 5; k++) {
      const r = R * (1 - k * 0.17), pts = 9 - (k > 2 ? 2 : 0), rot = rnd() * TAU;
      g.beginPath();
      for (let i = 0; i <= pts * 2; i++) {
        const a = rot + (i / (pts * 2)) * TAU, rr = i % 2 ? r * (0.7 + rnd() * 0.06) : r * (0.96 + rnd() * 0.08);
        const x = cx + Math.cos(a) * rr, y = cy + Math.sin(a) * rr;
        i ? g.lineTo(x, y) : g.moveTo(x, y);
      }
      g.closePath();
      g.fillStyle = tones[k]; g.fill();
      g.strokeStyle = 'rgba(0,0,0,.25)'; g.lineWidth = 1; g.stroke();
      // snow resting on the upper-left of each layer (the side the moon lights)
      for (let i = 0; i < pts; i++) {
        const a = rot + (i / pts) * TAU;
        const facing = Math.cos(a - Math.PI * 1.25);
        if (facing < 0.15) continue;
        for (let j = 0; j < 3; j++) {
          const d = r * (0.5 + j * 0.16 + rnd() * 0.06), x = cx + Math.cos(a) * d, y = cy + Math.sin(a) * d, s = S * (0.011 + rnd() * 0.012) * (1.15 - k * 0.1);
          g.fillStyle = `rgba(214,225,242,${0.45 + facing * 0.45})`;
          g.beginPath(); g.ellipse(x, y, s * 1.35, s, a, 0, TAU); g.fill();
        }
      }
    }
    g.fillStyle = '#dfe8f5'; g.beginPath(); g.arc(cx - 1, cy - 1, S * 0.03, 0, TAU); g.fill();
  }

  function paintWinterPng() {
    const c = document.createElement('canvas'); c.width = 1024; c.height = 720;
    const g = c.getContext('2d');
    const rnd = seeded(91);
    const checker = (ox, cols) => {
      const sq = 24, x0 = ox + 8, top = 33, bot = 686;
      g.fillStyle = 'rgba(214,226,246,.5)'; g.fillRect(x0 - 5, top, 3, bot - top); g.fillRect(x0 + cols * sq + 2, top, 3, bot - top);
      for (let y = top, row = 0; y < bot; y += sq, row++) for (let col = 0; col < cols; col++) {
        if ((row + col) % 2) continue;
        g.fillStyle = 'rgba(222,231,247,.82)'; g.fillRect(x0 + col * sq, y, sq, Math.min(sq, bot - y));
      }
      for (let k = 0; k < 220; k++) g.clearRect(x0 + rnd() * cols * sq, top + rnd() * (bot - top), 1 + rnd() * 2, 1 + rnd() * 2);
    };
    checker(0, 2);          // starting line
    checker(66 + 3, 5);     // finish line
    // snowflake emblem painted on the road before the start
    g.save(); g.translate(206 + 120, 120); g.strokeStyle = 'rgba(205,220,244,.17)'; g.lineCap = 'round';
    g.lineWidth = 2; g.beginPath(); g.arc(0, 0, 106, 0, TAU); g.stroke();
    g.lineWidth = 9;
    for (let i = 0; i < 6; i++) {
      g.save(); g.rotate(i * TAU / 6);
      g.beginPath(); g.moveTo(0, 0); g.lineTo(0, -84);
      for (const t of [-34, -58]) { g.moveTo(0, t); g.lineTo(-18, t - 18); g.moveTo(0, t); g.lineTo(18, t - 18); }
      g.stroke(); g.restore();
    }
    g.restore();
    paintPine(g, 448 + 90, 90, 180, seeded(5));
    paintPine(g, 630 + 75, 75, 150, seeded(17));
    paintPine(g, 782 + 60, 60, 120, seeded(29));
    // street lamp, seen from above
    g.save(); g.translate(904 + 28, 28);
    g.fillStyle = 'rgba(6,10,24,.45)'; g.beginPath(); g.ellipse(4, 5, 14, 13, 0, 0, TAU); g.fill();
    g.fillStyle = '#1c2130'; g.beginPath(); g.arc(0, 0, 13, 0, TAU); g.fill();
    g.fillStyle = '#323a4f'; g.beginPath(); g.arc(0, 0, 10, 0, TAU); g.fill();
    const bulb = g.createRadialGradient(-1, -1, 0, 0, 0, 7);
    bulb.addColorStop(0, '#fffaf0'); bulb.addColorStop(0.5, '#ffd9a0'); bulb.addColorStop(1, 'rgba(255,190,110,0)');
    g.fillStyle = bulb; g.beginPath(); g.arc(0, 0, 7, 0, TAU); g.fill();
    g.fillStyle = 'rgba(225,234,248,.8)'; g.beginPath(); g.ellipse(-5, -8, 5, 2.5, -0.5, 0, TAU); g.fill();
    g.restore();
    // warm pool of light (drawn additively by the game)
    const gl = g.createRadialGradient(206 + 128, 242 + 128, 0, 206 + 128, 242 + 128, 128);
    gl.addColorStop(0, 'rgba(255,205,140,.55)'); gl.addColorStop(0.35, 'rgba(255,180,110,.22)'); gl.addColorStop(1, 'rgba(255,160,90,0)');
    g.fillStyle = gl; g.fillRect(206, 242, 256, 256);
    // string lights: a wire between little posts, five colors, each bulb with its own glow
    g.save(); g.translate(464, 242); g.beginPath(); g.rect(0, 0, 416, 64); g.clip();
    const BULBS = ['#ff5a64', '#ffd166', '#4cd68a', '#5aa9ff', '#ff8fd0'];
    const sag = (x) => 14 + 14 * Math.sin(Math.PI * ((x % 208) / 208));
    g.strokeStyle = '#141a28'; g.lineWidth = 2; g.beginPath(); g.moveTo(0, 14);
    for (let x = 0; x <= 416; x += 4) g.lineTo(x, sag(x));
    g.stroke();
    let bi = 0;
    for (let s = 0; s < 2; s++) for (let b = 1; b <= 5; b++) {
      const x = s * 208 + (b / 6) * 208, y = sag(x) + 4, col = BULBS[bi++ % 5];
      const hg = g.createRadialGradient(x, y, 0, x, y, 11);
      hg.addColorStop(0, col + 'aa'); hg.addColorStop(1, col + '00');
      g.fillStyle = hg; g.beginPath(); g.arc(x, y, 11, 0, TAU); g.fill();
      g.fillStyle = col; g.beginPath(); g.ellipse(x, y, 3, 4.5, 0, 0, TAU); g.fill();
      g.fillStyle = 'rgba(255,255,255,.75)'; g.beginPath(); g.arc(x - 1, y - 1.5, 1.1, 0, TAU); g.fill();
    }
    for (const x of [0, 208, 416]) {
      g.fillStyle = 'rgba(6,10,24,.45)'; g.fillRect(x - 3, 12, 9, 9);
      g.fillStyle = '#3a2c1f'; g.fillRect(x - 4, 9, 8, 8);
      g.fillStyle = '#dfe8f5'; g.fillRect(x - 4, 9, 8, 3);
    }
    g.restore();
    return c.toDataURL('image/png');
  }

  const KEY_ACCENT = 'nt-dark-accent';
  const KEY_ROTATE = 'nt-dark-rotate';         // 'off' (default) | '5' | '10' | '30' (minutes)
  const KEY_ROT_RACES = 'nt-dark-rot-races';   // races done with the current color
  const KEY_ROT_TIME = 'nt-dark-rot-time';     // when the color last changed
  const KEY_SKIP = 'nt-dark-skip';             // v8: colors left out of the automatic change (JSON list of keys)
  const KEY_BLEND = 'nt-dark-blend';           // v10: how strong the glow around the race is: 0 | 0.7 | 1 (1.0.6: 0.4 became 0.7)
  const CLS = 'nt-dark-console';
  // v8: each :not(#id) counts as an ID, which outranks Mod Suite's long attribute selectors, so these rules win.
  const R = 'html.' + CLS + ':not(#ntd-p1):not(#ntd-p2):not(#ntd-p3)';
  // v15: the site-wide background (every Nitro Type page) uses its own switch, so it never needs the race styling
  const S = 'html[data-ntd-site]:not(#ntd-p1):not(#ntd-p2):not(#ntd-p3)';
  const isRace = () => /^\/race(\/|$)/.test(location.pathname);
  const hasRace = () => !!document.querySelector('.dash-copy, #raceContainer, .racev3');
  const ours = (el) => !!(el && el.closest && el.closest('#nt-dark-ui,#ntd-svg,#ntd-fx,.ntd-xtra'));

  // Accent catalogue: 12 gradients, from very dark to soft and from warm to cool. Each entry is a key, a label, and its two
  // colors as hue, saturation %, lightness %. Typed text always gets its own light shade of each hue, so even the
  // darkest gradient stays easy to read.
  const A = (k, n, h, s, l, h2, s2, l2) => ({ k, n, h, s, l, h2, s2, l2 });
  const ACCENTS = [
    A('g-nebula', 'Nebula', 275, 80, 40, 315, 66, 48),          // very dark purple to magenta  (the main one)
    A('g-twilight', 'Twilight', 248, 74, 42, 290, 60, 42),      // deep indigo to purple
    A('g-eclipse', 'Eclipse', 270, 76, 38, 350, 76, 42),        // purple to crimson
    A('g-wine', 'Wine', 295, 62, 34, 350, 72, 38),              // grape to crimson
    A('g-blaze', 'Blaze', 355, 78, 42, 32, 80, 42),             // crimson to bronze
    A('g-ember', 'Ember', 14, 82, 40, 45, 85, 46),              // burnt orange to gold
    A('g-abyss', 'Abyss', 222, 80, 38, 185, 80, 32),            // navy to deep teal
    A('g-deepsea', 'Deep sea', 205, 82, 40, 165, 76, 32),       // ocean to teal
    A('g-cobaltviolet', 'Cobalt violet', 225, 80, 48, 272, 66, 46),
    A('g-forest', 'Forest', 150, 70, 30, 185, 75, 34),          // deep green to teal
    A('g-sunset', 'Sunset', 345, 62, 66, 32, 70, 66),           // soft rose to amber
    A('g-aurora', 'Aurora', 165, 62, 66, 265, 62, 66),          // soft teal to violet
    // v9: six more, each in a hue range none of the others cover, none brighter than the soft ones above
    A('g-meadow', 'Meadow', 45, 68, 40, 125, 48, 34),           // amber to green
    A('g-mint', 'Mint', 152, 40, 58, 95, 40, 56),               // soft mint to pistachio
    A('g-blush', 'Blush', 335, 44, 60, 305, 38, 62),            // soft pink to mauve
    A('g-steel', 'Steel', 215, 26, 42, 195, 30, 46),            // muted blue-gray
    A('g-storm', 'Storm', 265, 22, 38, 238, 28, 44),            // muted violet-gray
    A('g-mocha', 'Mocha', 28, 36, 34, 12, 40, 40)               // cocoa to rust
  ];
  const DEFAULT_ACCENT = 'g-nebula';
  // Saved colors from older versions (solid colors, gradients that were removed) map to the closest gradient by hue
  const LEGACY_HUE = { 'vd-purple': 275, 'vd-grape': 290, 'vd-indigo': 248, 'vd-navy': 222, 'vd-abyss': 188, 'vd-forest': 150, 'vd-crimson': 350,
    'vd-ember': 14, 'vd-bronze': 32, 'dk-purple': 270, 'dk-violet': 258, 'dk-cobalt': 222, 'dk-ocean': 200, 'dk-teal': 175, 'dk-magenta': 315,
    'dk-rose': 342, 'dk-orange': 22, 'dk-gold': 42, 'd-cobalt': 222, 'd-royal': 232, 'd-indigo': 245, 'd-violet': 262, 'd-amethyst': 275,
    'd-plum': 292, 'd-magenta': 312, 'd-midnight': 212, 'd-ocean': 200, 'd-teal': 178, 'd-arctic': 190, 'd-steel': 215,
    'g-dusk': 262, 'g-ultraviolet': 255, 'g-midnightember': 235, 'g-lagoon': 175, 'g-orchid': 285, 'g-candy': 325, 'g-ocean': 225 };
  function resolveAccent(k) {
    const exact = ACCENTS.find((x) => x.k === k);
    if (exact) return exact;
    let h = LEGACY_HUE[k];
    if (h == null && /^\d+$/.test(String(k))) h = +k;
    if (h != null) {
      const dist = (a, b) => Math.min(Math.abs(a - b), 360 - Math.abs(a - b));
      return ACCENTS.reduce((best, x) => (dist(x.h, h) < dist(best.h, h) ? x : best), ACCENTS[0]);
    }
    return ACCENTS.find((x) => x.k === DEFAULT_ACCENT);
  }
  // v11: every gradient spans at least 75 degrees of hue, so the color change across the text is easy to see
  // (gradients that were close together are widened evenly around their middle color).
  const MIN_SPREAD = 75;
  function gradEnds(a) {
    if (a.h2 == null) return [a.h, a.h];
    const d = ((a.h2 - a.h + 540) % 360) - 180;
    if (Math.abs(d) >= MIN_SPREAD) return [a.h, a.h2];
    const m = a.h + d / 2, half = (d >= 0 ? 1 : -1) * MIN_SPREAD / 2;
    return [Math.round((m - half + 360) % 360), Math.round((m + half + 360) % 360)];
  }
  const swatchCss = (a) => {
    if (a.h2 == null) return `hsl(${a.h} ${a.s}% ${a.l}%)`;
    const [e0, e1] = gradEnds(a);
    return `linear-gradient(135deg, hsl(${e0} ${a.s}% ${a.l}%), hsl(${e1} ${a.s2}% ${a.l2}%))`;
  };
  // v11: brightness matched by eye, not by the hsl number (yellow at 60% is far brighter than blue at 60%).
  // fitL finds the lightness that gives a color the same perceived brightness whatever its hue.
  const h2rgb = (h, s, l) => {
    s /= 100; l /= 100;
    const k = (n) => (n + h / 30) % 12, a = s * Math.min(l, 1 - l);
    return [0, 8, 4].map((n) => l - a * Math.max(-1, Math.min(k(n) - 3, Math.min(9 - k(n), 1))));
  };
  const relY = (h, s, l) => {
    const [r, g, b] = h2rgb(h, s, l).map((v) => (v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4));
    return 0.2126 * r + 0.7152 * g + 0.0722 * b;
  };
  function fitL(h, s, Y) {
    let lo = 4, hi = 96;
    for (let i = 0; i < 14; i++) { const m = (lo + hi) / 2; if (relY(h, s, m) < Y) lo = m; else hi = m; }
    return Math.round((lo + hi) / 2);
  }

  /* ------------------------------------------------------------------ *
   *  1. STYLES
   * ------------------------------------------------------------------ */
  const css = `
  /* ================= v15: theme-dark background on every page =================
     The gray under the site's background picture (and the gray page itself) becomes a very dark shade of your
     current color. The picture stays; its last rows (which were made to melt into the gray) melt into the new color. */
  ${S} { --ntd-deep: hsl(var(--ntd-h, 230) 44% 6.5%); }
  ${S} body { background-color: var(--ntd-deep) !important; }
  ${S}[data-ntd-site="img"] body {
    background-image: linear-gradient(to bottom, transparent calc(var(--ntd-sh) - 320px), var(--ntd-deep) calc(var(--ntd-sh) - 1px)), var(--ntd-sbg) !important;
    background-size: 100% var(--ntd-sh), var(--ntd-ssz) !important;
    background-repeat: no-repeat, var(--ntd-srep) !important;
    background-position: 0 0, var(--ntd-spos) !important;
    background-attachment: var(--ntd-satt), var(--ntd-satt) !important;
  }
  ${S} .site-takeover--fade { background: linear-gradient(transparent, var(--ntd-deep), transparent) !important; }

  ${R} {
    color-scheme: dark;
    --ntd-h: 225;                       /* hue: follows the active nitrotype.shop theme (Auto) or your accent pick */
    --ntd-as: 62%;  --ntd-al: 64%;      /* the accent's own saturation / lightness (deep accents are richer + darker) */
    --ntd-psat: 36%;                    /* how strongly panels carry the hue */
    --ntd-bg:      hsl(var(--ntd-h) calc(var(--ntd-psat) * 1.1) 4%);
    --ntd-panel:   hsl(var(--ntd-h) var(--ntd-psat) 7%);
    --ntd-raised:  hsl(var(--ntd-h) calc(var(--ntd-psat) * .95) 10%);
    --ntd-glass:   hsl(var(--ntd-h) 60% 80% / .06);
    --ntd-line:    hsl(var(--ntd-h) 50% 75% / .15);
    --ntd-text:    hsl(var(--ntd-h) 26% 92%);
    --ntd-soft:    hsl(var(--ntd-h) 34% 84%);
    --ntd-ahead:   hsl(var(--ntd-h) calc(var(--ntd-as) * .85) max(64%, calc(var(--ntd-al) + 12%)));  /* letters still to type: close to the highlight color, still easy to read */
    --ntd-muted:   hsl(var(--ntd-h) 16% 66%);
    --ntd-accent:  hsl(var(--ntd-h) var(--ntd-as) var(--ntd-al));
    --ntd-accent2: var(--ntd-accent);          /* second color of a gradient accent */
    --ntd-cur-bg:  var(--ntd-accent);          /* cursor fill: solid, or a gradient */
    --ntd-good:    #6fd9a6;
    --ntd-bad:     #e5677b;
    --ntd-dim:     hsl(var(--ntd-h) 52% 6% / .62);
    --ntd-dim-track: var(--ntd-dim);
    --ntd-typed:   hsl(var(--ntd-h) calc(var(--ntd-as) * .4) 56%);   /* typed letters: softer, so your eyes stay on what is coming */
    --ntd-streak:  0;                                                   /* 0 to 1: grows with your streak of correct keys */
    --ntd-onacc:   #f6f6fb;                    /* text on top of the accent color */
    --ntd-shadow:  0 2px 14px rgba(0,0,0,.38);
    --ntd-shadow-lg: 0 6px 20px rgba(0,0,0,.38);
    --ntd-dimbg:   hsl(var(--ntd-h) 30% 70% / .30);
    --ntd-imgfilter: brightness(.6) saturate(.85);
    /* v8: the solid color the race box used to show behind the dashboard (its dark base + your dim veil) */
    --ntd-stage:   color-mix(in srgb, hsl(var(--ntd-h) 52% 6%) 62%, #20222e);
    --ntd-blend:   0.7;
  }


  /* ---- Page ----
     "keep" (default): the theme's own background (e.g. Sakura Tide) is left alone.
     "flat": scenery is removed and replaced with a soft gradient. */
  ${R} { color: var(--ntd-text); }
  ${R}[data-ntd-bgmode="flat"], ${R}[data-ntd-bgmode="flat"] body { background-color: var(--ntd-bg) !important; color: var(--ntd-text) !important; }
  ${R}[data-ntd-bgmode="flat"] {
    background-image:
      radial-gradient(1100px 520px at 50% -8%,  color-mix(in srgb, var(--ntd-accent) 16%, transparent), transparent 62%),
      radial-gradient(900px 480px  at 105% 105%, color-mix(in srgb, var(--ntd-accent) 9%, transparent), transparent 60%),
      radial-gradient(700px 420px  at -10% 100%, color-mix(in srgb, var(--ntd-accent) 7%, transparent), transparent 60%) !important;
    background-attachment: fixed !important;
    background-repeat: no-repeat !important;
  }
  ${R}[data-ntd-bgmode="flat"] body { background-image: none !important; background-color: transparent !important; }
  ${R}[data-ntd-bgmode="keep"] [data-ntd-bg="open"] { text-shadow: 0 1px 8px rgba(0,0,0,.7); }


  /* ---- Auto-detected surfaces ---- */
  ${R} [data-ntd-bg="scene"], ${R} [data-ntd-bg="open"] {
    background: transparent !important; background-image: none !important;
    box-shadow: none !important; border-color: transparent !important;
  }
  /* panels are dark glass: they let the theme background show through a little */
  ${R} [data-ntd-bg="p1"] {
    background: color-mix(in srgb, var(--ntd-panel) 88%, transparent) !important; background-image: none !important;
    box-shadow: var(--ntd-shadow) !important; backdrop-filter: blur(8px);
  }
  ${R} [data-ntd-bg="p2"] {
    background: color-mix(in srgb, var(--ntd-raised) 90%, transparent) !important; background-image: none !important; box-shadow: none !important;
  }
  ${R} [data-ntd-bg="glass"] { background: var(--ntd-glass) !important; background-image: none !important; box-shadow: none !important; }
  ${R} [data-ntd-bg="dim"] { background: var(--ntd-dimbg) !important; background-image: none !important; }
  ${R} [data-ntd-tc] { background-color: var(--ntd-c)  !important; }
  ${R} [data-ntd-tg] { background-image: var(--ntd-bi) !important; }
  ${R} [data-ntd-bc] { border-color: var(--ntd-bcv)    !important; }
  ${R} [data-ntd-tx] { color: var(--ntd-txv)           !important; }
  ${R} [data-ntd-img] { box-shadow: inset 0 0 0 9999px var(--ntd-dim) !important; }
  ${R} [data-ntd-img][data-ntd-trk] { box-shadow: inset 0 0 0 9999px var(--ntd-dim-track) !important; }
  ${R} [data-ntd-dim] { filter: var(--ntd-imgfilter) !important; }
  ${R} [data-ntd-hide] { visibility: hidden !important; }
  ${R} [data-ntd-pseudo]::before, ${R} [data-ntd-pseudo]::after { background-image: none !important; }
  ${R} [data-ntd-r]  { border-radius: 12px !important; }
  ${R} [data-ntd-bd] { border-color: var(--ntd-line) !important; }
  ${R} [data-ntd-fg="1"], ${R} [data-ntd-fg="3"] { color: var(--ntd-text)  !important; }
  ${R} [data-ntd-fg="2"] { color: var(--ntd-muted) !important; }

  /* ---- Typing box ---- */
  /* v15: the panel behind the text is a very dark shade of your color instead of the game's gray */
  ${R}[data-ntd-mode="dark"] .dash {
    background-color: hsl(var(--ntd-h) 44% 5%) !important;
    background-image: linear-gradient(hsl(var(--ntd-h) 50% 2.5%), hsl(var(--ntd-h) 42% 9.5%), hsl(var(--ntd-h) 44% 6.5%)) !important;
  }
  ${R} .dash-copyContainer { background: transparent !important; border: 0 !important; box-shadow: none !important; }
  /* no frame around the first lines: the text sits directly on the dashboard panel the whole race */
  ${R} .dash-copy {
    background: transparent !important; background-image: none !important;
    border: 0 !important; box-shadow: none !important; outline: 0 !important;
    color: var(--ntd-soft) !important;
  }
  ${R} .dash-copy .dash-letter, ${R} .dash-copy .dash-word { color: var(--ntd-ahead) !important; }

  /* gradient accents: every letter gets its own color from its position across the passage (set by the script),
     so the gradient never depends on the size of the typing box */
  ${R}[data-ntd-grad] .dash-copy .dash-letter { color: var(--ntd-lc, var(--ntd-ahead)) !important; }

  ${R} .dash-copy .dash-letter.is-typed, ${R} .dash-copy .dash-letter.is-correct,
  ${R} .dash-copy .is-typed, ${R} .dash-copy .is-correct {
    color: var(--ntd-typed) !important;
  }
  /* typed letters in a gradient: a grayed-out, dimmed version of that letter's own color */
  ${R}[data-ntd-grad] .dash-copy .dash-letter.is-typed, ${R}[data-ntd-grad] .dash-copy .dash-letter.is-correct {
    color: var(--ntd-ld, var(--ntd-typed)) !important;
  }

  /* mistakes: the wrong letter gives a soft pulse (a ring that spreads and fades) */
  /* Mistake colors adapt to the accent so they can always be told apart from the cursor:
     normal = deep red block with a white letter; warm / red-ish accents = inverted (pale block, deep red letter) */
  ${R} { --ntd-err-bg: hsl(350 78% 46%); --ntd-err-fg: #fff; --ntd-err-edge: hsl(350 95% 74% / .9); --ntd-err-glow: 350 90% 60%; }
  ${R}[data-ntd-errinv] { --ntd-err-bg: hsl(350 100% 94%); --ntd-err-fg: hsl(350 90% 36%); --ntd-err-edge: hsl(350 90% 48%); --ntd-err-glow: 350 95% 62%; }
  @keyframes ntd-miss {
    0%   { filter: brightness(1.55) saturate(1.2); box-shadow: 0 0 0 0 hsl(var(--ntd-err-glow) / .7), 0 0 0 1.5px var(--ntd-err-edge), 0 0 18px hsl(var(--ntd-err-glow) / .75); }
    45%  { filter: brightness(1.15); box-shadow: 0 0 0 9px hsl(var(--ntd-err-glow) / 0), 0 0 0 1.5px var(--ntd-err-edge), 0 0 24px hsl(var(--ntd-err-glow) / .55); }
    100% { filter: none; box-shadow: 0 0 0 13px hsl(var(--ntd-err-glow) / 0), 0 0 0 1.5px var(--ntd-err-edge), 0 0 10px hsl(var(--ntd-err-glow) / .35); }
  }
  ${R} .dash-copy .dash-letter.is-incorrect, ${R} .dash-copy .is-incorrect, ${R}[data-ntd-mode] .dash-copy [data-ntd-err] {
    background: var(--ntd-err-bg) !important; color: var(--ntd-err-fg) !important; -webkit-text-fill-color: var(--ntd-err-fg) !important;
    border-radius: 4px; animation: ntd-miss .45s ease-out forwards;
  }

  ${R} .dash-copy .dash-letter.is-current, ${R} .dash-copy .dash-letter.is-currentChar,
  ${R} .dash-copy .is-current, ${R} .dash-copy .is-currentChar,
  ${R} .dash-copy .dash-letter.is-waiting.is-current {
    color: var(--ntd-onacc) !important; background: var(--ntd-lcb, var(--ntd-cur-bg)) !important; border-radius: 4px;
    box-shadow: 0 0 calc(10px + 16px * var(--ntd-streak)) hsl(var(--ntd-lcg, var(--ntd-h) 85% 62%) / calc(.3 + .45 * var(--ntd-streak)));
  }
  ${R}[data-ntd-mode] .dash-copy [data-ntd-cur] {
    background: var(--ntd-lcb, var(--ntd-cur-bg)) !important; color: var(--ntd-onacc) !important; -webkit-text-fill-color: var(--ntd-onacc) !important;
    border-radius: 4px; opacity: 1 !important;
    box-shadow: 0 0 calc(10px + 16px * var(--ntd-streak)) hsl(var(--ntd-lcg, var(--ntd-h) 85% 62%) / calc(.3 + .45 * var(--ntd-streak)));
  }

  ${R} [data-ntd-cur] {
    background: var(--ntd-lcb, var(--ntd-cur-bg)) !important; color: var(--ntd-onacc) !important;
    border-radius: 4px; opacity: 1 !important;
  }

  /* ---- Sticker bubbles: one uniform dark glass, tail removed so there is no seam ---- */
  ${R} [data-ntd-bg="bubble"] {
    background: color-mix(in srgb, var(--ntd-bg) 58%, transparent) !important; background-image: none !important;
    border: 1px solid var(--ntd-line) !important; border-radius: 16px !important;
    box-shadow: var(--ntd-shadow-lg) !important; filter: none !important;
    backdrop-filter: blur(10px) saturate(1.1);
  }
  ${R} [data-ntd-bg="bubble"]::before, ${R} [data-ntd-bg="bubble"]::after { display: none !important; }
  ${R} [data-ntd-gone] { display: none !important; }

  /* ---- Sticker pointers: hidden, so a bubble is one clean shape ---- */
  ${R} [data-ntd-pa]::after, ${R} [data-ntd-pb]::before { display: none !important; }
  ${R} [data-ntd-sf] { display: none !important; }


  /* ---- Nitro: bold gradient in your accent colors (the bottle is gradient-mapped, the number and label are gradient text) ---- */
  ${R} [data-ntd-nitro] {
    filter: url(#ntd-nitro-map) saturate(1.5) contrast(1.1) drop-shadow(0 0 6px var(--ntd-nglow)) drop-shadow(0 0 14px var(--ntd-nglow)) !important;
    transition: opacity .4s ease;
  }
  /* nitro used up: the bottle goes dark and dull, the number goes quiet gray */
  ${R} [data-ntd-nitro][data-ntd-empty] { filter: grayscale(1) brightness(.45) contrast(.9) !important; opacity: .5 !important; }
  ${R} [data-ntd-nitrotxt][data-ntd-empty] { background-image: linear-gradient(var(--ntd-muted), var(--ntd-muted)) !important; filter: none !important; opacity: .6; }
  ${R} [data-ntd-nitrotxt] {
    background: linear-gradient(135deg, var(--ntd-n1), var(--ntd-n2)) !important;
    -webkit-background-clip: text !important; background-clip: text !important;
    -webkit-text-fill-color: transparent !important;
    filter: drop-shadow(0 0 7px var(--ntd-nglow));
  }
  ${R} [data-ntd-nitrotxt] * { -webkit-text-fill-color: transparent !important; }

  /* ---- Dashboard side panels: the art is recolored in your accent gradient, mirrored left to right ---- */
  ${R}[data-ntd-mode="dark"] [data-ntd-art] {
    background-image: linear-gradient(90deg, var(--ntd-p1) 0%, var(--ntd-p2) 30%, var(--ntd-p2) 70%, var(--ntd-p1) 100%), var(--ntd-art-bi) !important;
    background-size: 100% 100%, var(--ntd-art-bs) !important;
    background-position: 0 0, var(--ntd-art-bp) !important;
    background-repeat: no-repeat, var(--ntd-art-br) !important;
    background-blend-mode: color, normal !important;
    background-color: var(--ntd-bg) !important;
    box-shadow: inset 0 0 0 9999px hsl(var(--ntd-h) 40% 5% / .3) !important;
  }
  /* track scenery (grass, curbs) near the top and bottom edge of the track: toned down so it is not neon */
  ${R} img[data-ntd-scn] { filter: brightness(.42) saturate(.55) !important; }
  ${R} [data-ntd-scn]:not(img) { box-shadow: inset 0 0 0 9999px hsl(var(--ntd-h) 45% 5% / .8) !important; }
  /* a big bright overlay (the white wash between races) is turned into a dark panel */
  ${R} [data-ntd-flash] { background: var(--ntd-panel) !important; background-image: none !important; }

  /* ================= v10: blend by adding, never by taking away =================
     The race box keeps every pixel of the track and dashboard. Behind it sits a soft, blurred glow made from the
     track's own colors (and your gradient under the dashboard), so the race melts into your Mod Suite background. */
  ${R}[data-ntd-blend] #raceContainer {
    background: transparent !important; background-image: none !important;
    box-shadow: none !important; border-color: transparent !important;
    isolation: isolate; overflow: visible !important;
  }
  ${R}[data-ntd-blend] #raceContainer::before, ${R}[data-ntd-blend] #raceContainer::after { background-image: none !important; box-shadow: none !important; }
  ${R}[data-ntd-blend] .racev3-track { background: transparent !important; background-image: none !important; }
  /* v13.1: soft edges. Only the outline of the race box changes: the outer few pixels of the track and dashboard
     feather out, and right behind that outline your background is lightly out of focus for a short distance,
     so the box eases into the page instead of ending in a hard line. No color, no shadow, nothing over the race. */
  ${R}[data-ntd-blend] .racev3-track > canvas:not(.ntd-xtra), ${R}[data-ntd-blend] .racev3-track > .ntd-lights {
    -webkit-mask-image: linear-gradient(to right, transparent 0, rgba(0,0,0,.08) calc(var(--ntd-fe) * .2), rgba(0,0,0,.28) calc(var(--ntd-fe) * .4), rgba(0,0,0,.58) calc(var(--ntd-fe) * .6), rgba(0,0,0,.86) calc(var(--ntd-fe) * .8), #000 var(--ntd-fe), #000 calc(100% - var(--ntd-fe)), rgba(0,0,0,.86) calc(100% - var(--ntd-fe) * .8), rgba(0,0,0,.58) calc(100% - var(--ntd-fe) * .6), rgba(0,0,0,.28) calc(100% - var(--ntd-fe) * .4), rgba(0,0,0,.08) calc(100% - var(--ntd-fe) * .2), transparent 100%), linear-gradient(to bottom, transparent 0, rgba(0,0,0,.08) calc(var(--ntd-fe2) * .2), rgba(0,0,0,.28) calc(var(--ntd-fe2) * .4), rgba(0,0,0,.58) calc(var(--ntd-fe2) * .6), rgba(0,0,0,.86) calc(var(--ntd-fe2) * .8), #000 var(--ntd-fe2), #000 100%); -webkit-mask-composite: source-in;
            mask-image: linear-gradient(to right, transparent 0, rgba(0,0,0,.08) calc(var(--ntd-fe) * .2), rgba(0,0,0,.28) calc(var(--ntd-fe) * .4), rgba(0,0,0,.58) calc(var(--ntd-fe) * .6), rgba(0,0,0,.86) calc(var(--ntd-fe) * .8), #000 var(--ntd-fe), #000 calc(100% - var(--ntd-fe)), rgba(0,0,0,.86) calc(100% - var(--ntd-fe) * .8), rgba(0,0,0,.58) calc(100% - var(--ntd-fe) * .6), rgba(0,0,0,.28) calc(100% - var(--ntd-fe) * .4), rgba(0,0,0,.08) calc(100% - var(--ntd-fe) * .2), transparent 100%), linear-gradient(to bottom, transparent 0, rgba(0,0,0,.08) calc(var(--ntd-fe2) * .2), rgba(0,0,0,.28) calc(var(--ntd-fe2) * .4), rgba(0,0,0,.58) calc(var(--ntd-fe2) * .6), rgba(0,0,0,.86) calc(var(--ntd-fe2) * .8), #000 var(--ntd-fe2), #000 100%); mask-composite: intersect;
  }
  ${R}[data-ntd-blend] .racev3-ui > .dash {
    -webkit-mask-image: linear-gradient(to right, transparent 0, rgba(0,0,0,.08) calc(var(--ntd-fe) * .2), rgba(0,0,0,.28) calc(var(--ntd-fe) * .4), rgba(0,0,0,.58) calc(var(--ntd-fe) * .6), rgba(0,0,0,.86) calc(var(--ntd-fe) * .8), #000 var(--ntd-fe), #000 calc(100% - var(--ntd-fe)), rgba(0,0,0,.86) calc(100% - var(--ntd-fe) * .8), rgba(0,0,0,.58) calc(100% - var(--ntd-fe) * .6), rgba(0,0,0,.28) calc(100% - var(--ntd-fe) * .4), rgba(0,0,0,.08) calc(100% - var(--ntd-fe) * .2), transparent 100%), linear-gradient(to top, transparent 0, rgba(0,0,0,.08) calc(var(--ntd-fe2) * .2), rgba(0,0,0,.28) calc(var(--ntd-fe2) * .4), rgba(0,0,0,.58) calc(var(--ntd-fe2) * .6), rgba(0,0,0,.86) calc(var(--ntd-fe2) * .8), #000 var(--ntd-fe2), #000 100%); -webkit-mask-composite: source-in;
            mask-image: linear-gradient(to right, transparent 0, rgba(0,0,0,.08) calc(var(--ntd-fe) * .2), rgba(0,0,0,.28) calc(var(--ntd-fe) * .4), rgba(0,0,0,.58) calc(var(--ntd-fe) * .6), rgba(0,0,0,.86) calc(var(--ntd-fe) * .8), #000 var(--ntd-fe), #000 calc(100% - var(--ntd-fe)), rgba(0,0,0,.86) calc(100% - var(--ntd-fe) * .8), rgba(0,0,0,.58) calc(100% - var(--ntd-fe) * .6), rgba(0,0,0,.28) calc(100% - var(--ntd-fe) * .4), rgba(0,0,0,.08) calc(100% - var(--ntd-fe) * .2), transparent 100%), linear-gradient(to top, transparent 0, rgba(0,0,0,.08) calc(var(--ntd-fe2) * .2), rgba(0,0,0,.28) calc(var(--ntd-fe2) * .4), rgba(0,0,0,.58) calc(var(--ntd-fe2) * .6), rgba(0,0,0,.86) calc(var(--ntd-fe2) * .8), #000 var(--ntd-fe2), #000 100%); mask-composite: intersect;
  }
  ${R} .ntd-fade-blur {
    position: absolute; z-index: -1; pointer-events: none; opacity: 0; transition: opacity .45s ease;
    -webkit-backdrop-filter: blur(calc(5px + var(--ntd-blend) * 9px));
            backdrop-filter: blur(calc(5px + var(--ntd-blend) * 9px));
    -webkit-mask-image: linear-gradient(to right, transparent 0, rgba(0,0,0,.08) calc(var(--ntd-fx) * .2), rgba(0,0,0,.28) calc(var(--ntd-fx) * .4), rgba(0,0,0,.58) calc(var(--ntd-fx) * .6), rgba(0,0,0,.86) calc(var(--ntd-fx) * .8), #000 var(--ntd-fx), #000 calc(100% - var(--ntd-fx)), rgba(0,0,0,.86) calc(100% - var(--ntd-fx) * .8), rgba(0,0,0,.58) calc(100% - var(--ntd-fx) * .6), rgba(0,0,0,.28) calc(100% - var(--ntd-fx) * .4), rgba(0,0,0,.08) calc(100% - var(--ntd-fx) * .2), transparent 100%), linear-gradient(to bottom, transparent 0, rgba(0,0,0,.08) calc(var(--ntd-fx) * .2), rgba(0,0,0,.28) calc(var(--ntd-fx) * .4), rgba(0,0,0,.58) calc(var(--ntd-fx) * .6), rgba(0,0,0,.86) calc(var(--ntd-fx) * .8), #000 var(--ntd-fx), #000 calc(100% - var(--ntd-fx)), rgba(0,0,0,.86) calc(100% - var(--ntd-fx) * .8), rgba(0,0,0,.58) calc(100% - var(--ntd-fx) * .6), rgba(0,0,0,.28) calc(100% - var(--ntd-fx) * .4), rgba(0,0,0,.08) calc(100% - var(--ntd-fx) * .2), transparent 100%); -webkit-mask-composite: source-in;
            mask-image: linear-gradient(to right, transparent 0, rgba(0,0,0,.08) calc(var(--ntd-fx) * .2), rgba(0,0,0,.28) calc(var(--ntd-fx) * .4), rgba(0,0,0,.58) calc(var(--ntd-fx) * .6), rgba(0,0,0,.86) calc(var(--ntd-fx) * .8), #000 var(--ntd-fx), #000 calc(100% - var(--ntd-fx)), rgba(0,0,0,.86) calc(100% - var(--ntd-fx) * .8), rgba(0,0,0,.58) calc(100% - var(--ntd-fx) * .6), rgba(0,0,0,.28) calc(100% - var(--ntd-fx) * .4), rgba(0,0,0,.08) calc(100% - var(--ntd-fx) * .2), transparent 100%), linear-gradient(to bottom, transparent 0, rgba(0,0,0,.08) calc(var(--ntd-fx) * .2), rgba(0,0,0,.28) calc(var(--ntd-fx) * .4), rgba(0,0,0,.58) calc(var(--ntd-fx) * .6), rgba(0,0,0,.86) calc(var(--ntd-fx) * .8), #000 var(--ntd-fx), #000 calc(100% - var(--ntd-fx)), rgba(0,0,0,.86) calc(100% - var(--ntd-fx) * .8), rgba(0,0,0,.58) calc(100% - var(--ntd-fx) * .6), rgba(0,0,0,.28) calc(100% - var(--ntd-fx) * .4), rgba(0,0,0,.08) calc(100% - var(--ntd-fx) * .2), transparent 100%); mask-composite: intersect;
  }
  ${R} .ntd-fade-blur.u-ready { transition: opacity .45s ease, left .4s ease, top .4s ease, width .4s ease, height .4s ease; }
  ${R} .ntd-fade-blur.u-on { opacity: 1; }
  /* Nitro Type dims the buttons above the track to 30% during the countdown and race; they stay fully visible */
  ${R} .race-header-controls.is-countdown, ${R} .race-header-controls.is-racing { opacity: 1 !important; }
  /* Nitro Type's sticker picker grows upward; it stops just under the header buttons (height set by the script) */
  ${R} .raceChat-pickerContainer { overscroll-behavior: contain; }

  /* room under the race for the fade, so the stats and challenges start below it and stay crisp */
  ${R}[data-ntd-blend] #raceContainer { margin-bottom: var(--ntd-fb) !important; }
  ${R}[data-ntd-blend] .racev3-track { background: transparent !important; background-image: none !important; }

  /* v10: the whole race sits a little lower, so the buttons above the track clear the page's own top-right buttons */
  ${R} #raceContainer { margin-top: 38px !important; }
  /* the buttons above the track (SFX, Music, Radio, Widescreen, Track...) each get their own glass pill */
  ${R} .race-header-controls::after { background: none !important; }
  ${R} .race-header-controls--option:not(:empty) {
    background: color-mix(in srgb, var(--ntd-panel) 78%, transparent) !important; background-image: none !important;
    border: 1px solid var(--ntd-line) !important; border-radius: 999px !important;
    box-shadow: 0 4px 14px rgba(0,0,0,.3), inset 0 1px 0 rgba(255,255,255,.06) !important;
    backdrop-filter: blur(10px) saturate(1.2); padding-left: 10px !important; padding-right: 10px !important;
    color: var(--ntd-text) !important; transition: border-color .15s, background .15s;
  }
  ${R} .race-header-controls--option:not(:empty):hover { border-color: color-mix(in srgb, var(--ntd-accent) 60%, transparent) !important; }
  ${R} .race-header-controls--option.is-on {
    border-color: color-mix(in srgb, var(--ntd-accent) 55%, transparent) !important;
    box-shadow: 0 4px 14px rgba(0,0,0,.3), 0 0 12px color-mix(in srgb, var(--ntd-accent) 30%, transparent) !important;
  }
  ${R} .race-header-controls * { color: inherit; }
  /* v12: Music + Nitro Radio are one split button in the game. They become one pill (with a thin divider), so the
     radio half no longer shows its own square box. Mod Suite's music player controls sit inside the same pill. */
  ${R} .race-header-controls--music {
    display: flex !important; align-items: center; overflow: visible;
    background: color-mix(in srgb, var(--ntd-panel) 78%, transparent) !important; background-image: none !important;
    border: 1px solid var(--ntd-line) !important; border-radius: 999px !important;
    box-shadow: 0 4px 14px rgba(0,0,0,.3), inset 0 1px 0 rgba(255,255,255,.06) !important;
    backdrop-filter: blur(10px) saturate(1.2); transition: border-color .15s;
  }
  ${R} .race-header-controls--music:hover { border-color: color-mix(in srgb, var(--ntd-accent) 60%, transparent) !important; }
  ${R} .race-header-controls--music > .race-header-controls--option,
  ${R} .race-header-controls--music .race-header-controls--station-selector,
  ${R} .race-header-controls--music .music-selector {
    background: transparent !important; background-image: none !important; border: 0 !important;
    box-shadow: none !important; backdrop-filter: none !important; border-radius: 999px !important;
  }
  ${R} .race-header-controls--music .music-selector { position: relative; }
  ${R} .race-header-controls--music .music-selector::before {
    content: ''; position: absolute; left: 0; top: 22%; bottom: 22%; width: 1px; background: var(--ntd-line);
  }
  /* anything left empty (hidden by another add-on) shows no box */
  ${R} .race-header-controls--option:empty, ${R} .race-header-controls--station-selector:empty {
    background: none !important; border-color: transparent !important; box-shadow: none !important; backdrop-filter: none !important;
  }

  /* v14: Race size. The race, the dashboard and everything under it (stats, challenges, season progress) are scaled
     up together so they fill the screen instead of sitting in a narrow column. */
  /* v14.3: only the race itself is scaled. The stats under it keep their normal, readable size,
     so every spare pixel of height goes to the track. */
  ${R}[data-ntd-size] #raceContainer { zoom: var(--ntd-zoom, 1); margin-bottom: 8px !important; }
  /* the page's center column grows with it, so everything stays centered (the top bar lines up with the race too) */
  ${R}[data-ntd-size] .structure { grid-template-columns: [main-start] calc(1024px * var(--ntd-zoom, 1)) [end] !important; }
  ${R}[data-ntd-size] main.structure-content { width: auto !important; max-width: none !important; }

  /* v16.1: the stats are open columns under the race, like a ledger: Daily challenges | Your racing | Career.
     No boxes or outlines: thin rules that fade at the ends split the columns and underline each title, bars are
     rounded, text is soft. When all daily challenges are done and hidden, the two remaining columns spread into
     one wider, shorter row, and each group (last race, average, session and goal, career, season) stays together. */
  ${R} .nt-stats-root, ${R} .nt-stats-root .nt-stats-body, ${R} .nt-stats-root .nt-stats-toolbar,
  ${R} .nt-stats-root .nt-stats-daily-challenges, ${R} .nt-stats-root .nt-stats-season-progress,
  ${R} .nt-stats-root .nt-stats-left-section, ${R} .nt-stats-root .nt-stats-right-section,
  ${R} .nt-stats-root .nt-stats-info, ${R} .nt-stats-root .card, ${R} .nt-stats-root .card-cap,
  ${R} .nt-stats-root [data-ntd-bg="p1"], ${R} .nt-stats-root[data-ntd-bg] {
    background: transparent !important; background-color: transparent !important; background-image: none !important;
    box-shadow: none !important; border-color: transparent !important; backdrop-filter: none !important;
  }
  ${R} .nt-stats-root .card::before, ${R} .nt-stats-root .card::after { background-image: none !important; box-shadow: none !important; }
  ${R} .nt-stats-root[data-ntd-stats] {
    --ntd-sf: clamp(1, var(--ntd-zoom, 1), 1.1);
    --ntd-g: 40px;                                            /* space between columns (the rule sits in the middle) */
    --ntd-cw3: calc((100% - 2 * var(--ntd-g)) / 3);           /* one column: a third of the race */
    --ntd-hd: calc(28px * var(--ntd-sf));                     /* title row */
    --ntd-val: color-mix(in srgb, var(--ntd-soft) 84%, var(--ntd-muted));   /* numbers: soft, not white */
    --ntd-lab: color-mix(in srgb, var(--ntd-muted) 80%, transparent);       /* labels: quiet */
    --ntd-rule: var(--ntd-line);
    display: grid !important; container-type: inline-size; position: relative;
    grid-template-columns: [c1s] var(--ntd-cw3) [c1e] var(--ntd-g) [c2s] calc(var(--ntd-cw3) / 2) [c2m] calc(var(--ntd-cw3) / 2) [c2e]
      var(--ntd-g) [c3s] calc(var(--ntd-cw3) * .56) [c3m] calc(var(--ntd-cw3) * .44) [c3x c3e] !important;
    grid-template-rows: [hd] var(--ntd-hd) [sp] calc(5px * var(--ntd-sf)) [r1] auto [r2] auto [r3] auto [r4] auto [cb] 6px [tb] auto !important;
    gap: 0 !important; align-items: center !important; justify-content: center !important;
    padding: 0 !important; margin-top: 8px !important; color: var(--ntd-val) !important; text-shadow: none !important;
    font-size: calc(13.5px * var(--ntd-sf)); line-height: 1.25; border: 0 !important; border-radius: 0 !important;
    text-align: left !important;
  }
  /* on small windows the race can be narrower than the stats need: the stats keep 1000px, centered.
     1.0.4: a window narrower than that shrinks the stats evenly to fit (--ntd-szoom, set by the script), so nothing is cut off */
  ${R}[data-ntd-size] .nt-stats-root[data-ntd-stats] { width: auto !important; max-width: none !important; margin-inline: min(0px, calc((100% - var(--ntd-smin, 1000px)) / 2)) !important; zoom: var(--ntd-szoom, 1); }
  ${R} .nt-stats-root[data-ntd-stats] :is(.nt-stats-body, .nt-stats-right-section, .nt-stats-info),
  ${R} .nt-stats-root[data-ntd-stats] .nt-stats-metric-row:not(:has(.nt-stats-metric-avg-speed)) { display: contents !important; }

  /* thin vertical rules between the columns, fading out at the top and bottom */
  ${R} .nt-stats-root[data-ntd-stats]::before, ${R} .nt-stats-root[data-ntd-stats]::after {
    content: ''; display: block; position: static; grid-row: hd / cb; align-self: stretch; justify-self: center; width: 1px;
    background: linear-gradient(180deg, transparent, var(--ntd-rule) 22%, var(--ntd-rule) 78%, transparent) !important;
  }
  ${R} .nt-stats-root[data-ntd-stats]::before { grid-column: c1e / c2s; }
  ${R} .nt-stats-root[data-ntd-stats]::after  { grid-column: c2e / c3s; }

  /* column titles: a short bar in your color, the title, and a rule underneath that fades to the right */
  ${R} .nt-stats-root[data-ntd-stats] .nt-stats-info::before, ${R} .nt-stats-root[data-ntd-stats] .nt-stats-info::after,
  ${R} .nt-stats-root:where([data-ntd-stats]) .daily-challenge-list--heading {
    display: flex !important; align-items: center; gap: 8px; box-sizing: border-box; height: var(--ntd-hd); min-width: 0;
    margin: 0 !important; padding: 0 0 0 11px !important; white-space: nowrap; overflow: hidden;
    font-size: calc(14px * var(--ntd-sf)) !important; font-weight: 700 !important; letter-spacing: .2px; line-height: 1.2 !important; color: var(--ntd-soft) !important;
    background: linear-gradient(180deg, var(--ntd-accent), var(--ntd-accent2)) 0 calc(50% - 1px) / 3px calc(13px * var(--ntd-sf)) no-repeat,
      linear-gradient(90deg, var(--ntd-rule), var(--ntd-rule) 55%, transparent) 0 100% / 100% 1px no-repeat !important;
  }
  ${R} .nt-stats-root:where([data-ntd-stats]) .daily-challenge-list--heading::before { display: none !important; }
  ${R} .nt-stats-root[data-ntd-stats] .nt-stats-info::before { content: 'Your racing'; grid-area: hd / c2s / hd / c2e; }
  ${R} .nt-stats-root[data-ntd-stats] .nt-stats-info::after  { content: 'Career'; grid-area: hd / c3s / hd / c3e; }

  /* ---- column 1: Daily Challenges ---- */
  ${R} .nt-stats-root[data-ntd-stats] .nt-stats-left-section {
    grid-column: c1s / c1e; grid-row: hd / cb; align-self: stretch !important; min-width: 0; margin: 0 !important; padding: 0 !important;
    display: flex !important; flex-direction: column; row-gap: 0 !important;
  }
  ${R} .nt-stats-root:where([data-ntd-stats]) :is(.nt-stats-daily-challenges, .daily-challenge-list) {
    flex: 1; display: flex !important; flex-direction: column; width: auto !important; max-width: none !important; margin: 0 !important; padding: 0 !important;
  }
  ${R} .nt-stats-root:where([data-ntd-stats]) :is(.daily-challenge-list--arriving, .daily-challenge-list--arriving-label) {
    color: var(--ntd-lab) !important; font-size: calc(11.5px * var(--ntd-sf)) !important; font-weight: 600 !important; margin-left: auto !important;
  }
  ${R} .nt-stats-root:where([data-ntd-stats]) .daily-challenge-list--challenges {
    flex: 1; display: flex !important; flex-direction: column; justify-content: space-around; gap: calc(7px * var(--ntd-sf));
    margin: 0 !important; padding: calc(5px * var(--ntd-sf)) 0 0 !important;
  }
  /* each challenge: name, then "Earn 3.2k XP" / "9 / 13" / "✓ Done" on the same line, bar underneath */
  ${R} .nt-stats-root:where([data-ntd-stats]) .daily-challenge-progress {
    display: grid !important; grid-template-columns: minmax(0, 1fr) auto auto; column-gap: 10px !important; row-gap: 5px !important;
    align-items: baseline !important; margin: 0 !important; padding: 0 !important; min-height: 0 !important;
  }
  ${R} .nt-stats-root:where([data-ntd-stats]) :is(.daily-challenge-progress--info, .daily-challenge-progress--requirements) { display: contents !important; }
  ${R} .nt-stats-root:where([data-ntd-stats]) .daily-challenge-progress--name {
    grid-area: 1 / 1; min-width: 0 !important; overflow: hidden !important; position: relative;
    color: var(--ntd-val) !important; font-size: calc(13.5px * var(--ntd-sf)) !important;
  }
  ${R} .nt-stats-root:where([data-ntd-stats]) .daily-challenge-progress--name * { font-size: inherit !important; }
  ${R} .nt-stats-root:where([data-ntd-stats]) .daily-challenge-progress--name > div { height: auto !important; position: static !important; }
  ${R} .nt-stats-root:where([data-ntd-stats]) .daily-challenge-progress--name > div > div {
    position: static !important; transform: none !important; left: auto !important;
    white-space: normal !important; overflow-wrap: anywhere; line-height: 1.25; display: block !important;   /* a long name wraps, never cut */
  }
  ${R} .nt-stats-root:where([data-ntd-stats]) .daily-challenge-progress--status {
    grid-area: 1 / 2; position: static !important; white-space: nowrap !important; transform: none !important; font-style: normal !important;
    color: var(--ntd-lab) !important; font-size: calc(11.5px * var(--ntd-sf)) !important; margin: 0 !important;
  }
  ${R} .nt-stats-root:where([data-ntd-stats]) .daily-challenge-progress--progress { grid-column: 1 / -1; grid-row: 2; margin: 0 !important; }
  ${R} .nt-stats-root:where([data-ntd-stats]) .daily-challenge-progress--progress-bar-container { height: 5px !important; margin: 0 !important; }
  ${R} .nt-stats-root:where([data-ntd-stats]) .daily-challenge-progress--badge {
    grid-area: 1 / 3; width: auto !important; min-width: 0 !important; height: auto !important; margin: 0 !important; padding: 0 !important;
    display: flex !important; align-items: baseline; gap: 4px; white-space: nowrap; text-align: right; background: none !important;
  }
  ${R} .nt-stats-root:where([data-ntd-stats]) .daily-challenge-progress--badge :is(.daily-challenge-progress--xp, .daily-challenge-progress--xp *) {
    color: var(--ntd-val) !important; font-size: calc(12.5px * var(--ntd-sf)) !important; font-weight: 700 !important; line-height: 1.2 !important;
  }
  ${R} .nt-stats-root:where([data-ntd-stats]) .daily-challenge-progress--badge .daily-challenge-progress--divider { margin: 0 2px; color: var(--ntd-lab) !important; }
  ${R} .nt-stats-root:where([data-ntd-stats]) .daily-challenge-progress--badge .daily-challenge-progress--label { display: none !important; }
  ${R} .nt-stats-root:where([data-ntd-stats]) .daily-challenge-progress.is-complete .daily-challenge-progress--status,
  ${R} .nt-stats-root:where([data-ntd-stats]) .daily-challenge-progress.is-complete .daily-challenge-progress--badge > * { display: none !important; }
  ${R} .nt-stats-root:where([data-ntd-stats]) .daily-challenge-progress.is-complete .daily-challenge-progress--badge {
    overflow: visible !important; border: 0 !important; border-radius: 0 !important; box-shadow: none !important; background: none !important;
  }
  /* Nitro Type draws its own green circle in this spot: wipe every bit of it before writing "✓ Done" */
  ${R} .nt-stats-root:where([data-ntd-stats]) .daily-challenge-progress.is-complete .daily-challenge-progress--badge::before {
    all: unset !important; content: '✓ Done' !important; display: inline !important; white-space: nowrap !important;
    color: hsl(150 34% 60%) !important; font-size: calc(12px * var(--ntd-sf)) !important; font-weight: 700 !important; line-height: 1.2 !important;
  }
  ${R} .nt-stats-root:where([data-ntd-stats]) .daily-challenge-progress.is-complete .daily-challenge-progress--badge::after { content: none !important; display: none !important; }
  ${R} .nt-stats-root:where([data-ntd-stats]) .daily-challenge-progress.is-complete .daily-challenge-progress--name { color: var(--ntd-lab) !important; }

  /* ---- numbers and their labels (Mod Suite leaves some blank) ---- */
  ${R} .nt-stats-root:where([data-ntd-stats]) .nt-stats-metric-separator, ${R} .nt-stats-root:where([data-ntd-stats]) .nt-stats-metric-heading { display: none !important; }
  ${R} .nt-stats-root:where([data-ntd-stats]) .nt-stats-metric[hidden] { display: none !important; }
  ${R} .nt-stats-root:where([data-ntd-stats]) .nt-stats-metric { white-space: nowrap; margin: 0 !important; text-align: left !important; }
  ${R} .nt-stats-root:where([data-ntd-stats]) .nt-stats-info { text-align: left !important; }
  ${R} .nt-stats-root:where([data-ntd-stats]) .nt-stats-metric::before {
    font-size: calc(10.5px * var(--ntd-sf)); font-weight: 700; text-transform: uppercase; letter-spacing: .08em; color: var(--ntd-lab);
  }
  ${R} .nt-stats-root:where([data-ntd-stats]) .nt-stats-metric-value { color: var(--ntd-val) !important; font-weight: 600 !important; font-variant-numeric: tabular-nums; }
  ${R} .nt-stats-root:where([data-ntd-stats]) .nt-stats-metric-suffix { color: var(--ntd-lab) !important; font-weight: 600 !important; font-size: .74em !important; margin-left: 3px; letter-spacing: .03em; }
  ${R} .nt-stats-root:where([data-ntd-stats]) .nt-stats-metric-suffix-no-space { margin-left: 1px; }

  /* ---- column 2: Your racing. "Last race" and "Average" side by side: big speed, then accuracy, time, place ---- */
  ${R} .nt-stats-root:where([data-ntd-stats]) .nt-stats-metric-row:has(.nt-stats-metric-avg-speed) {
    grid-column: c2s / c2e; grid-row: hd / r3; align-self: stretch; min-width: 0; margin: 0 !important;
    padding: calc(var(--ntd-hd) + 6px * var(--ntd-sf)) 0 calc(2px * var(--ntd-sf)) !important;
    display: grid !important; grid-template-columns: [l1] auto [l2] auto [l3] auto [mid] minmax(calc(34px * var(--ntd-sf)), 1fr) [a1] auto [a2] auto [aend];
    grid-template-rows: [lab] auto [big] auto [sub] auto; align-content: center; align-items: baseline; gap: calc(2px * var(--ntd-sf)) 0 !important;
  }
  ${R} .nt-stats-root:where([data-ntd-stats]) .nt-stats-metric-row:has(.nt-stats-metric-avg-speed)::before,
  ${R} .nt-stats-root:where([data-ntd-stats]) .nt-stats-metric-row:has(.nt-stats-metric-avg-speed)::after {
    font-size: calc(10.5px * var(--ntd-sf)); font-weight: 700; text-transform: uppercase; letter-spacing: .08em; color: var(--ntd-lab); white-space: nowrap;
  }
  ${R} .nt-stats-root:where([data-ntd-stats]) .nt-stats-metric-row:has(.nt-stats-metric-avg-speed)::before { content: 'Last race'; grid-area: lab / l1 / lab / mid; }
  ${R} .nt-stats-root:where([data-ntd-stats]) .nt-stats-metric-row:has(.nt-stats-metric-avg-speed)::after  { content: 'Average'; grid-area: lab / a1 / lab / aend; }
  ${R} .nt-stats-root:where([data-ntd-stats]) .nt-stats-metric-row:has(.nt-stats-metric-avg-speed) .nt-stats-metric { display: block !important; min-width: 0; }
  ${R} .nt-stats-root:where([data-ntd-stats]) .nt-stats-metric-last-speed    { grid-area: big / l1 / big / mid; position: relative; }
  ${R} .nt-stats-root:where([data-ntd-stats]) .nt-stats-metric-avg-speed     { grid-area: big / a1 / big / aend; }
  ${R} .nt-stats-root:where([data-ntd-stats]) .nt-stats-metric-last-accuracy { grid-area: sub / l1; }
  ${R} .nt-stats-root:where([data-ntd-stats]) .nt-stats-metric-last-time     { grid-area: sub / l2; }
  ${R} .nt-stats-root:where([data-ntd-stats]) .nt-stats-metric-last-place    { grid-area: sub / l3; }
  ${R} .nt-stats-root:where([data-ntd-stats]) .nt-stats-metric-avg-accuracy  { grid-area: sub / a1; }
  ${R} .nt-stats-root:where([data-ntd-stats]) .nt-stats-metric-avg-time      { grid-area: sub / a2; }
  ${R} .nt-stats-root:where([data-ntd-stats]) :is(.nt-stats-metric-last-accuracy, .nt-stats-metric-last-time, .nt-stats-metric-avg-accuracy) { margin-right: calc(13px * var(--ntd-sf)) !important; }
  ${R} .nt-stats-root:where([data-ntd-stats]) .nt-stats-metric-row:has(.nt-stats-metric-avg-speed) .nt-stats-metric:not(.nt-stats-metric-last-speed, .nt-stats-metric-avg-speed) .nt-stats-metric-value { font-size: calc(14px * var(--ntd-sf)) !important; }
  ${R} .nt-stats-root:where([data-ntd-stats]) .nt-stats-metric-row :is(.nt-stats-metric-last-speed, .nt-stats-metric-avg-speed) .nt-stats-metric-value {
    font-size: calc(26px * var(--ntd-sf)) !important; font-weight: 700 !important; letter-spacing: -.01em; line-height: 1.1;
  }
  /* how the last race compares with your average: a small colored number beside "Last race" */
  ${R} .nt-stats-root:where([data-ntd-stats]) .nt-stats-metric-last-speed::after {
    content: attr(data-ntd-delta); position: absolute; right: 0; bottom: calc(100% + 2px * var(--ntd-sf)); white-space: nowrap;
    font-size: calc(11.5px * var(--ntd-sf)); font-weight: 700; line-height: 1.2; color: hsl(355 48% 66%);
  }
  ${R} .nt-stats-root:where([data-ntd-stats]) .nt-stats-metric-last-speed[data-ntd-dir="up"]::after { color: hsl(150 34% 60%); }

  /* label on the left, number on the right, a thin rule under each */
  ${R} .nt-stats-root:where([data-ntd-stats]) :is(.nt-stats-metric-session-races, .nt-race-goal-metric, .nt-stats-metric-total-races, .nt-stats-metric-team-races,
    .nt-stats-metric-playtime, .nt-stats-metric-rta) {
    display: flex !important; align-items: baseline; justify-content: space-between; column-gap: 10px; min-width: 0;
    padding: calc(5px * var(--ntd-sf)) 0 !important;
    background: linear-gradient(90deg, transparent, var(--ntd-rule) 8%, var(--ntd-rule) 92%, transparent) 0 100% / 100% 1px no-repeat !important;
  }
  ${R} .nt-stats-root:where([data-ntd-stats]) :is(.nt-stats-metric-session-races, .nt-race-goal-metric, .nt-stats-metric-total-races, .nt-stats-metric-team-races,
    .nt-stats-metric-playtime, .nt-stats-metric-rta) .nt-stats-metric-value { font-size: calc(14px * var(--ntd-sf)) !important; }
  ${R} .nt-stats-root:where([data-ntd-stats]) .nt-stats-metric-session-races::before { content: 'Session'; }
  /* v17.1: a slim rounded bar under Goal shows how far along you are (75/200 fills a bit over a third) */
  ${R} .nt-stats-root:where([data-ntd-stats]) .nt-race-goal-metric[data-ntd-goal] { position: relative; }
  ${R} .nt-stats-root:where([data-ntd-stats]) .nt-race-goal-metric[data-ntd-goal]::after {
    content: ''; position: absolute; left: 0; right: 0; bottom: 0; height: 3px; border-radius: 999px; pointer-events: none;
    background: linear-gradient(90deg, color-mix(in srgb, var(--ntd-accent) 70%, var(--ntd-soft)), color-mix(in srgb, var(--ntd-accent2, var(--ntd-accent)) 70%, var(--ntd-soft)))
        0 0 / calc(var(--ntd-goal, 0) * 100%) 100% no-repeat,
      hsl(var(--ntd-h) 30% 72% / .11);
    transition: background-size .6s ease;
  }
  ${R} .nt-stats-root:where([data-ntd-stats]) .nt-race-goal-metric[data-ntd-goaldone] .nt-stats-metric-value { color: hsl(150 34% 62%) !important; }
  ${R} .nt-stats-root:where([data-ntd-stats]) .nt-race-goal-metric::before { content: 'Goal'; }
  ${R} .nt-stats-root:where([data-ntd-stats]) .nt-stats-metric-total-races::before { content: 'Races'; }
  ${R} .nt-stats-root:where([data-ntd-stats]) .nt-stats-metric-team-races::before  { content: 'Team'; }
  ${R} .nt-stats-root:where([data-ntd-stats]) .nt-stats-metric-playtime::before    { content: 'Played'; }
  ${R} .nt-stats-root:where([data-ntd-stats]) .nt-stats-metric-rta::before         { content: 'Real time'; }
  /* 1.0.6: Session and Real time (how long this session has run) side by side under the race numbers, Goal on the
     line below across both, each with the rule on top */
  ${R} .nt-stats-root:where([data-ntd-stats]) :is(.nt-stats-metric-session-races, .nt-stats-metric-rta, .nt-race-goal-metric) { align-self: end; background-position: 0 0 !important; }
  ${R} .nt-stats-root:where([data-ntd-stats]) .nt-stats-metric-session-races { grid-area: r3 / c2s / r3 / c2m; margin-right: 10px !important; }
  ${R} .nt-stats-root:where([data-ntd-stats]) .nt-stats-metric-rta           { grid-area: r3 / c2m / r3 / c2e; margin-left: 10px !important; }
  ${R} .nt-stats-root:where([data-ntd-stats]) .nt-race-goal-metric          { grid-area: r4 / c2s / r4 / c2e; }

  /* ---- column 3: Career and season ---- */
  ${R} .nt-stats-root:where([data-ntd-stats]) .nt-stats-metric-total-races { grid-area: r1 / c3s / r1 / c3m; margin-right: 10px !important; }
  ${R} .nt-stats-root:where([data-ntd-stats]) .nt-stats-metric-team-races  { grid-area: r1 / c3m / r1 / c3e; margin-left: 10px !important; }
  ${R} .nt-stats-root:where([data-ntd-stats]) .nt-stats-metric-playtime    { grid-area: r2 / c3s / r2 / c3e; }
  /* season XP total: small, at the right end of the Career title */
  ${R} .nt-stats-root:where([data-ntd-stats]) .nt-stats-metric-season-xp {
    grid-area: hd / c3m / hd / c3e; justify-self: end; display: flex !important; align-items: baseline; gap: 6px;
    font-size: calc(12.5px * var(--ntd-sf)); padding-bottom: 1px;
  }
  ${R} .nt-stats-root:where([data-ntd-stats]) .nt-stats-metric-season-xp::before { content: 'Season XP'; }
  ${R} .nt-stats-root:where([data-ntd-stats]) .nt-stats-season-progress {
    grid-area: r3 / c3s / cb / c3e; min-width: 0; margin: 0 !important; padding: calc(6px * var(--ntd-sf)) 0 0 !important;
    border: 0 !important; border-radius: 0 !important; align-self: end !important;
  }
  ${R} .nt-stats-root:where([data-ntd-stats]) .season-progress-widget {
    display: grid !important; grid-template-columns: minmax(0, 1fr) auto !important; column-gap: 14px !important;
    align-items: center !important; width: auto !important; max-width: none !important; color: var(--ntd-val) !important;
  }
  ${R} .nt-stats-root:where([data-ntd-stats]) .season-progress-widget--info {
    min-width: 0 !important; display: grid !important; grid-template-columns: auto auto !important; justify-content: space-between !important;
    align-items: baseline !important; row-gap: 6px !important; column-gap: 10px !important; font-size: calc(13px * var(--ntd-sf)) !important;
  }
  ${R} .nt-stats-root:where([data-ntd-stats]) .season-progress-widget--info > * { position: static !important; margin: 0 !important; }
  ${R} .nt-stats-root:where([data-ntd-stats]) .season-progress-widget--title { display: none !important; }
  ${R} .nt-stats-root:where([data-ntd-stats]) .season-progress-widget--current-level { grid-area: 1 / 1 !important; white-space: nowrap !important; display: flex !important; gap: 6px; align-items: baseline; font-weight: 700; }
  ${R} .nt-stats-root:where([data-ntd-stats]) .season-progress-widget--current-xp { grid-area: 1 / 2 !important; white-space: nowrap !important; font-weight: 600; justify-self: end; }
  ${R} .nt-stats-root:where([data-ntd-stats]) .season-progress-widget--level-progress { grid-area: 2 / 1 / 3 / 3 !important; width: 100% !important; height: 6px !important; }
  ${R} .nt-stats-root:where([data-ntd-stats]) .season-progress-widget--current-level--prefix {
    color: var(--ntd-lab) !important; font-weight: 700; font-size: calc(10.5px * var(--ntd-sf)); text-transform: uppercase; letter-spacing: .08em;
  }
  ${R} .nt-stats-root:where([data-ntd-stats]) .season-progress-widget--current-level--number { color: color-mix(in srgb, var(--ntd-accent2) 50%, var(--ntd-soft)) !important; }
  ${R} .nt-stats-root:where([data-ntd-stats]) .season-progress-widget--next-reward { flex: none; zoom: .42; }
  ${R} .nt-stats-root:where([data-ntd-stats]) :is(.season-reward-mini-preview, .season-reward-mini-preview--frame) { border-radius: 14px !important; }

  /* progress bars: slim and rounded, in your color gradient, no glow */
  ${R} .nt-stats-root:where([data-ntd-stats]) :is(.daily-challenge-progress--progress-bar-container, .daily-challenge-progress--progress, .season-progress-widget--level-progress) {
    background: hsl(var(--ntd-h) 30% 72% / .11) !important; background-image: none !important;
    border-radius: 999px !important; box-shadow: none !important; overflow: hidden !important; border: 0 !important;
  }
  ${R} .nt-stats-root:where([data-ntd-stats]) :is(.daily-challenge-progress--progress-bar, .season-progress-widget--level-progress-bar) {
    background: linear-gradient(90deg, color-mix(in srgb, var(--ntd-accent) 70%, var(--ntd-soft)), color-mix(in srgb, var(--ntd-accent2) 70%, var(--ntd-soft))) !important;
    background-size: 100% 100% !important; background-position: 0 0 !important; background-repeat: no-repeat !important;
    border-radius: 999px !important; box-shadow: none !important;
  }

  /* ---- the note, cash and Mystery Box: one quiet line under the columns ---- */
  ${R} .nt-stats-root[data-ntd-stats] .nt-stats-toolbar {
    grid-column: c1s / c3e; grid-row: tb; display: flex !important; justify-content: space-between !important; align-items: center !important;
    gap: 10px; padding: 0 !important; margin: 6px 0 0 !important; min-height: 0 !important; color: var(--ntd-lab) !important;
  }
  ${R} .nt-stats-root[data-ntd-stats] .nt-stats-toolbar > span:first-child { font-size: calc(11px * var(--ntd-sf)) !important; color: var(--ntd-lab) !important; }
  ${R} .nt-stats-root:where([data-ntd-stats]) .nt-stats-toolbar-status { display: flex !important; gap: 6px; }
  ${R} .nt-stats-root:where([data-ntd-stats]) .nt-stats-toolbar-status-item, ${R} .nt-stats-root:where([data-ntd-stats]) .nt-stats-toolbar-status-item-alt {
    background: var(--ntd-glass) !important; border: 0 !important; border-radius: 999px !important; margin: 0 !important;
    padding: 2px 11px !important; font-size: calc(11.5px * var(--ntd-sf)) !important; color: var(--ntd-val) !important;
  }

  /* narrow race (small windows): the race numbers get a little smaller so nothing ever touches */
  @container (max-width: 1150px) {
    ${R} .nt-stats-root:where([data-ntd-stats]) .nt-stats-metric-row :is(.nt-stats-metric-last-speed, .nt-stats-metric-avg-speed) .nt-stats-metric-value { font-size: calc(22px * var(--ntd-sf)) !important; }
    ${R} .nt-stats-root:where([data-ntd-stats]) :is(.nt-stats-metric-last-speed, .nt-stats-metric-avg-speed) .nt-stats-metric-suffix { display: none !important; }
    ${R} .nt-stats-root:where([data-ntd-stats]) .nt-stats-metric-row:has(.nt-stats-metric-avg-speed) .nt-stats-metric:not(.nt-stats-metric-last-speed, .nt-stats-metric-avg-speed) .nt-stats-metric-value { font-size: calc(13px * var(--ntd-sf)) !important; }
    ${R} .nt-stats-root:where([data-ntd-stats]) :is(.nt-stats-metric-last-accuracy, .nt-stats-metric-last-time, .nt-stats-metric-avg-accuracy) { margin-right: 9px !important; }
    ${R} .nt-stats-root:where([data-ntd-stats]) :is(.nt-stats-metric-total-races, .nt-stats-metric-team-races, .nt-stats-metric-playtime) .nt-stats-metric-value { font-size: calc(13px * var(--ntd-sf)) !important; }
  }

  /* ---- all daily challenges done: their column steps aside ---- */
  @keyframes ntd-soft-in { from { opacity: 0; } to { opacity: 1; } }
  /* v17.2: leaving the race page: the track fades out instead of flashing white */
  ${R} .racev3-track > canvas { transition: opacity .18s ease; }
  ${R}[data-ntd-leaving] .racev3-track > canvas { opacity: 0 !important; }
  ${R}[data-ntd-dclive][data-ntd-dcdone] .nt-stats-root[data-ntd-stats] { animation: ntd-soft-in .4s ease both; }
  ${R}[data-ntd-dcdone] .nt-stats-root[data-ntd-stats] .nt-stats-left-section,
  ${R}[data-ntd-dcdone] .nt-stats-root[data-ntd-stats]::before { display: none !important; }
  ${R}[data-ntd-dcdone] .nt-stats-root[data-ntd-stats] .nt-stats-toolbar { grid-column: c2s / c3e; }
  /* small windows: the two columns keep their width, centered */
  ${R}[data-ntd-dcdone][data-ntd-snarrow] .nt-stats-root[data-ntd-stats] {
    grid-template-columns: [c2s] calc(var(--ntd-cw3) / 2) [c2m] calc(var(--ntd-cw3) / 2) [c2e]
      var(--ntd-g) [c3s] calc(var(--ntd-cw3) * .56) [c3m] calc(var(--ntd-cw3) * .44) [c3x c3e] !important;
  }
  /* wider windows: one long, short row. Your racing: last race and average | session and real time, goal under them.
     Career: races and team, played under them | season. (1.0.6: real time moved next to session) Each group sized to fit, the whole row centered.
     1.0.5: used whenever the window has room for it (about 1210px since 1.0.6), however big the race is: the row may reach
     a little past the race's sides (it has no box, so nothing looks cut). Its text grows with a big race only as
     far as the window has room (--ntd-sfmax, set by the script). */
  ${R}[data-ntd-dcdone]:not([data-ntd-snarrow]) .nt-stats-root[data-ntd-stats] {
    --ntd-sf: clamp(1, var(--ntd-zoom, 1), var(--ntd-sfmax, 1.1));
    --ntd-smin: calc(1210px + (var(--ntd-sf) - 1) * 1600px);
    --ntd-sg: calc(34px * var(--ntd-sf));
    grid-template-columns: [c2s] auto [c2m] auto [c2r] auto [c2e] var(--ntd-g) [c3s] auto [c3m] auto [c3x] minmax(calc(210px * var(--ntd-sf)), auto) [c3e] !important;
    grid-template-rows: [hd] var(--ntd-hd) [sp] calc(5px * var(--ntd-sf)) [r1] auto [r2] auto [r3] 0 [r4] 0 [cb] 6px [tb] auto !important;
  }
  ${R}[data-ntd-dcdone]:not([data-ntd-snarrow]):not([data-ntd-size]) .nt-stats-root[data-ntd-stats] {
    width: auto !important; max-width: none !important; margin-inline: min(0px, calc((100% - var(--ntd-smin)) / 2)) !important;
  }
  ${R}[data-ntd-dcdone]:not([data-ntd-snarrow]) .nt-stats-root:where([data-ntd-stats]) .nt-stats-metric-row:has(.nt-stats-metric-avg-speed) { grid-area: hd / c2s / r3 / c2m; }
  ${R}[data-ntd-dcdone]:not([data-ntd-snarrow]) .nt-stats-root:where([data-ntd-stats]) :is(.nt-stats-metric-session-races, .nt-stats-metric-rta, .nt-race-goal-metric) {
    margin: 0 0 0 var(--ntd-sg) !important; min-width: calc(120px * var(--ntd-sf)); align-self: center; background-position: 0 100% !important;
  }
  ${R}[data-ntd-dcdone]:not([data-ntd-snarrow]) .nt-stats-root:where([data-ntd-stats]) .nt-stats-metric-session-races { grid-area: r1 / c2m / r1 / c2r; }
  ${R}[data-ntd-dcdone]:not([data-ntd-snarrow]) .nt-stats-root:where([data-ntd-stats]) .nt-stats-metric-rta           { grid-area: r1 / c2r / r1 / c2e; }
  ${R}[data-ntd-dcdone]:not([data-ntd-snarrow]) .nt-stats-root:where([data-ntd-stats]) .nt-race-goal-metric          { grid-area: r2 / c2m / r2 / c2e; }
  ${R}[data-ntd-dcdone]:not([data-ntd-snarrow]) .nt-stats-root:where([data-ntd-stats]) :is(.nt-stats-metric-total-races, .nt-stats-metric-playtime) { margin: 0 calc(var(--ntd-sg) / 2) 0 0 !important; }
  ${R}[data-ntd-dcdone]:not([data-ntd-snarrow]) .nt-stats-root:where([data-ntd-stats]) .nt-stats-metric-team-races { margin: 0 calc(var(--ntd-sg) / 2) !important; }
  ${R}[data-ntd-dcdone]:not([data-ntd-snarrow]) .nt-stats-root:where([data-ntd-stats]) :is(.nt-stats-metric-total-races, .nt-stats-metric-team-races) { min-width: calc(120px * var(--ntd-sf)); }
  ${R}[data-ntd-dcdone]:not([data-ntd-snarrow]) .nt-stats-root:where([data-ntd-stats]) .nt-stats-metric-total-races { grid-area: r1 / c3s / r1 / c3m; }
  ${R}[data-ntd-dcdone]:not([data-ntd-snarrow]) .nt-stats-root:where([data-ntd-stats]) .nt-stats-metric-team-races  { grid-area: r1 / c3m / r1 / c3x; }
  ${R}[data-ntd-dcdone]:not([data-ntd-snarrow]) .nt-stats-root:where([data-ntd-stats]) .nt-stats-metric-playtime    { grid-area: r2 / c3s / r2 / c3x; }
  ${R}[data-ntd-dcdone]:not([data-ntd-snarrow]) .nt-stats-root:where([data-ntd-stats]) .nt-stats-metric-season-xp   { grid-area: hd / c3x / hd / c3e; }
  ${R}[data-ntd-dcdone]:not([data-ntd-snarrow]) .nt-stats-root:where([data-ntd-stats]) .nt-stats-season-progress {
    grid-area: r1 / c3x / r3 / c3e; align-self: center !important; padding: 0 0 0 calc(var(--ntd-sg) / 2) !important;
  }

  /* ================= String lights over the track (only used with Nitro Type's original tracks;
     the Winter Night track has them built in) ================= */
  ${R} .ntd-lights { position: absolute; left: 0; right: 0; top: 0; height: 44px; pointer-events: none; z-index: 3; }
  ${R} .ntd-lights svg { position: absolute; inset: 0; width: 100%; height: 100%; overflow: visible; }
  ${R} .ntd-lights i {
    position: absolute; width: 7px; height: 11px; margin-left: -3.5px;
    border-radius: 50% 50% 48% 48% / 40% 40% 60% 60%;
    background: radial-gradient(circle at 40% 35%, #fff 0 12%, var(--c) 45%);
    box-shadow: 0 0 6px 1px var(--c), 0 0 16px 4px color-mix(in srgb, var(--c) 45%, transparent);
    animation: ntd-twinkle var(--t) ease-in-out var(--d) infinite alternate;
  }
  ${R} .ntd-lights i::before { content: ''; position: absolute; top: -3px; left: 1.5px; width: 4px; height: 4px; border-radius: 1px; background: #33405a; }
  @keyframes ntd-twinkle { 0% { opacity: 1; filter: brightness(1.15); } 100% { opacity: .38; filter: brightness(.75); } }

  /* ---- Details ---- */
  ${R} ::selection { background: rgba(95,127,230,.4); color: #fff; }
  ${R} ::-webkit-scrollbar { width: 10px; height: 10px; }
  ${R} ::-webkit-scrollbar-track { background: transparent; }
  ${R} ::-webkit-scrollbar-thumb { background: #262d42; border-radius: 8px; }

  /* ================= Settings UI (v9 redesign) ================= */
  #nt-dark-ui { position: fixed; right: 10px; bottom: 10px; z-index: 2147483647;
    font: 500 12px/1.3 system-ui, -apple-system, 'Segoe UI', sans-serif; color: #e4e7f1;
    display: flex; flex-direction: column; align-items: flex-end; gap: 8px;
    pointer-events: none; }   /* 1.0.5: the closed menu still takes up room here; clicks go through to the page */
  #nt-dark-ui .ntd-open-btn { pointer-events: auto; }
  #nt-dark-ui * { box-sizing: border-box; }
  #nt-dark-ui #ntd-panel button { font: inherit; }

  /* v10: the button is a mirror image of Mod Suite's "Configure" button (same look, same spot on the other side) */
  #nt-dark-ui .ntd-open-btn {
    appearance: none; position: relative; isolation: isolate; overflow: hidden; box-sizing: border-box; margin: 0;
    border: 0; border-radius: 8px; padding: 7px 10px; cursor: pointer;
    color: #dff7ff; background-color: rgba(0, 0, 0, 0.82);
    box-shadow: inset 0 -3px 0 rgba(2, 2, 2, 0.25); filter: none;
    font: 400 13.33px/normal Arial, sans-serif;
    transition: background-color .1s linear, color .1s linear, box-shadow .1s linear, transform .1s linear;
  }
  #nt-dark-ui .ntd-open-btn::before {
    content: ""; position: absolute; top: 50%; right: 105%; z-index: 0; width: 100%; height: 100px; pointer-events: none; opacity: 0;
    background: linear-gradient(90deg, transparent, rgba(255, 255, 255, 0.4), transparent);
    transform: translateY(-50%) skewX(-10deg); transition: transform .2s linear, opacity .2s linear;
  }
  #nt-dark-ui .ntd-open-btn:hover { background-color: rgba(15, 25, 36, 0.94);
    box-shadow: inset 0 -3px 0 rgba(2, 2, 2, 0.3), 0 0.5em 0.5em -0.4em rgba(2, 2, 2, 0.75); }
  #nt-dark-ui .ntd-open-btn:hover::before { opacity: 1; transform: translateX(185%) translateY(-50%) skewX(-10deg);
    transition: transform .3s ease-out, opacity .1s linear; }
  #nt-dark-ui .ntd-open-btn:active:hover { box-shadow: inset 0 3px 1px rgba(2, 2, 2, 0.25); transform: translateY(0); transition: none; }
  #nt-dark-ui .ntd-open-btn:focus-visible { outline: 2px solid rgba(83, 185, 246, 0.95); outline-offset: 2px; }

  /* 1.0.1: the menu. One fixed size on every race size and window size: every row is labeled, nothing is cramped,
     and it only scrolls if the window is shorter than the menu itself. */
  #ntd-panel { width: 352px; max-width: calc(100vw - 20px); padding: 10px; border-radius: 18px; max-height: calc(100vh - 64px); overflow-y: auto; scrollbar-width: thin;
    background: hsl(var(--ntd-h, 230) 30% 7% / .95); border: 1px solid hsl(var(--ntd-h, 230) 40% 80% / .1);
    backdrop-filter: blur(20px) saturate(1.3);
    box-shadow: 0 26px 64px rgba(0,0,0,.55), inset 0 1px 0 rgba(255,255,255,.05);
    font-size: 12px; line-height: 1.3;
    opacity: 0; visibility: hidden; pointer-events: none; transform: translateY(10px) scale(.98); transform-origin: 100% 100%;
    transition: opacity .18s ease, transform .2s cubic-bezier(.2,.8,.3,1), visibility 0s linear .2s; }
  #ntd-panel.u-open { opacity: 1; visibility: visible; pointer-events: auto; transform: none; transition: opacity .18s ease, transform .2s cubic-bezier(.2,.8,.3,1); }

  /* the color bar: the color's name, when it changes next, and Next color */
  #ntd-panel .u-top { position: relative; display: flex; align-items: center; gap: 10px; height: 58px; padding: 0 10px 0 14px; border-radius: 13px; overflow: hidden;
    background: var(--ntd-swatch, #7c5cff); box-shadow: inset 0 0 0 1px rgba(255,255,255,.14); }
  #ntd-panel .u-top::after { content: ""; position: absolute; inset: 0; pointer-events: none; background: linear-gradient(90deg, rgba(0,0,0,.45), rgba(0,0,0,.1)); }
  #ntd-panel .u-top > * { position: relative; z-index: 1; }
  #ntd-panel .u-name { margin-right: auto; min-width: 0; }
  #ntd-panel .u-name b { display: block; font-size: 16px; font-weight: 700; color: #fff; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
  #ntd-panel .u-name small { display: block; height: 14px; font-size: 11px; color: rgba(255,255,255,.8); margin-top: 2px; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
  #ntd-panel .u-pill { all: unset; flex: none; box-sizing: border-box; display: inline-flex; align-items: center; justify-content: center; gap: 6px;
    height: 32px; padding: 0 12px; border-radius: 999px; cursor: pointer; white-space: nowrap;
    font-size: 12px; font-weight: 700; color: #fff; text-decoration: none;
    background: rgba(0,0,0,.32); border: 1px solid rgba(255,255,255,.24); backdrop-filter: blur(6px);
    transition: background .15s, transform .15s, box-shadow .15s; }
  #ntd-panel .u-pill:hover { background: rgba(0,0,0,.5); transform: translateY(-1px); }

  /* sections */
  #ntd-panel .u-sec { margin-top: 12px; padding: 0 4px; }
  #ntd-panel .u-sec + .u-sec { padding-top: 12px; border-top: 1px solid rgba(255,255,255,.07); }
  #ntd-panel .u-h { margin: 0 0 9px; font-size: 10.5px; font-weight: 800; letter-spacing: .09em; text-transform: uppercase; color: #7f879c; }

  /* colors */
  #ntd-panel .u-swatches { display: grid; grid-template-columns: repeat(9, 1fr); gap: 8px; margin: 0 2px 2px; }
  #ntd-panel .u-swatches button { all: unset; position: relative; cursor: pointer; aspect-ratio: 1; border-radius: 50%; background: var(--sw);
    box-shadow: inset 0 0 0 1px rgba(255,255,255,.2), 0 2px 6px rgba(0,0,0,.35); transition: transform .15s, box-shadow .15s, opacity .15s; }
  #ntd-panel .u-swatches button:hover { transform: scale(1.12); }
  #ntd-panel .u-swatches button.u-on { box-shadow: 0 0 0 2px #0d101a, 0 0 0 4px #fff, 0 2px 10px rgba(0,0,0,.45); }
  #ntd-panel .u-swatches button.u-skip { opacity: .28; }
  #ntd-panel .u-swatches button.u-skip::after { content: "✕"; position: absolute; inset: 0; display: grid; place-items: center;
    color: #fff; font-size: 12px; font-weight: 800; text-shadow: 0 1px 3px rgba(0,0,0,.8); }
  #ntd-panel.u-editing .u-swatches button { box-shadow: inset 0 0 0 1px rgba(255,255,255,.2), 0 0 0 1px rgba(255,255,255,.28); }

  /* one row per setting: a label on the left, its choices on the right */
  #ntd-panel .u-row { display: grid; grid-template-columns: 84px minmax(0, 1fr); align-items: center; gap: 10px; min-height: 34px; margin-top: 8px; }
  #ntd-panel .u-row > span { font-size: 12px; font-weight: 600; color: #aab1c4; white-space: nowrap; }
  #ntd-panel .u-seg { display: flex; gap: 3px; padding: 3px; border-radius: 11px; background: rgba(255,255,255,.045); border: 1px solid rgba(255,255,255,.06); }
  #ntd-panel .u-seg button { all: unset; flex: 1 1 0; min-width: 0; text-align: center; padding: 7px 5px; border-radius: 8px; cursor: pointer; white-space: nowrap;
    font-weight: 600; font-size: 12px; color: #a7aec2; transition: background .15s, color .15s; }
  #ntd-panel .u-seg button:hover { color: #fff; background: rgba(255,255,255,.06); }
  #ntd-panel .u-seg button { overflow: hidden; text-overflow: ellipsis; }   /* 1.0.6: never spills out of its button */
  @media (max-width: 380px) { #ntd-panel .u-row { grid-template-columns: 70px minmax(0, 1fr); gap: 6px; } #nt-dark-ui #ntd-panel .u-seg button { padding-inline: 2px; font-size: 11px; } }
  #ntd-panel .u-seg button.u-on { color: #fff; background: var(--ntd-swatch, #7c5cff); box-shadow: 0 2px 10px rgba(0,0,0,.35), inset 0 0 0 1px rgba(255,255,255,.15); }
  /* skip colors: a button plus a one-line hint in the same row, so the menu never grows */
  #ntd-panel .u-skiprow { display: flex; align-items: center; gap: 10px; min-width: 0; }
  #ntd-panel .u-btn { all: unset; flex: none; box-sizing: border-box; height: 30px; padding: 0 14px; border-radius: 9px; cursor: pointer; white-space: nowrap;
    font-size: 12px; font-weight: 700; color: #dfe3ee; background: rgba(255,255,255,.07); border: 1px solid rgba(255,255,255,.09); transition: background .15s; }
  #ntd-panel .u-btn:hover { background: rgba(255,255,255,.12); }
  #ntd-panel .u-btn.u-on { color: #fff; background: var(--ntd-swatch, #7c5cff); border-color: rgba(255,255,255,.18); }
  #ntd-panel .u-hint { min-width: 0; font-size: 11px; color: #8a92a6; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
  #ntd-panel .u-hint.u-warn { color: #ff8a9a; }

  /* footer: the on / off switch, and Support in the corner */
  #ntd-panel .u-foot { display: flex; align-items: center; justify-content: space-between; gap: 10px; margin-top: 14px; padding: 12px 4px 2px;
    border-top: 1px solid rgba(255,255,255,.07); }
  #ntd-panel .u-power { all: unset; display: inline-flex; align-items: center; gap: 9px; cursor: pointer; padding: 4px 6px 4px 2px; border-radius: 10px;
    font-size: 12px; font-weight: 700; color: #dfe3ee; white-space: nowrap; }
  #ntd-panel .u-power:hover { background: rgba(255,255,255,.05); }
  #ntd-panel .u-sw { position: relative; flex: none; width: 38px; height: 22px; border-radius: 999px; background: rgba(255,255,255,.14); transition: background .2s; }
  #ntd-panel .u-sw::after { content: ""; position: absolute; top: 3px; left: 3px; width: 16px; height: 16px; border-radius: 50%; background: #fff;
    box-shadow: 0 1px 4px rgba(0,0,0,.4); transition: transform .2s cubic-bezier(.2,.8,.3,1); }
  #ntd-panel .u-power[aria-pressed="true"] .u-sw { background: var(--ntd-swatch, #7c5cff); }
  #ntd-panel .u-power[aria-pressed="true"] .u-sw::after { transform: translateX(16px); }
  #ntd-panel .u-power small { font-weight: 500; color: #7f879c; }

  /* 1.0.6: tracks you can hide in Mod Suite's Track Selector (styled like Mod Suite's own rows) */
  .ntcfg-track-option.ntd-tm-hide { display: none !important; }
  .ntcfg-track-popover-items.ntd-tm-editing .ntcfg-track-option-indicator { display: none !important; }
  .ntcfg-track-popover-items.ntd-tm-editing .ntcfg-track-option::after { content: ""; flex: none; width: 26px; height: 15px; border-radius: 999px;
    background: radial-gradient(circle at 18.5px 50%, #fff 5px, transparent 5.6px), hsl(150 55% 40%); }
  .ntcfg-track-popover-items.ntd-tm-editing .ntcfg-track-option.ntd-tm-off::after { background: radial-gradient(circle at 7.5px 50%, #fff 5px, transparent 5.6px), rgba(255, 255, 255, .2); }
  .ntcfg-track-popover-items.ntd-tm-editing .ntcfg-track-option.ntd-tm-off .ntcfg-track-option-name { opacity: .42; }
  .ntd-tm-foot { display: flex; align-items: center; gap: 8px; padding: 1px 0 3px; }
  .ntd-tm-hint { display: none; flex: 1 1 auto; min-width: 0; padding-left: 4px; font-size: 10.5px; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; color: rgba(231, 238, 248, .55); }
  .ntd-tm-foot.u-on .ntd-tm-hint { display: block; }
  .ntd-tm-edit { appearance: none; flex: 1 1 auto; margin: 0; border: 0; border-radius: 4px; padding: 6px 4px; cursor: pointer; font: inherit; font-size: 11.5px; font-weight: 600;
    text-align: left; white-space: nowrap; color: rgba(231, 238, 248, .62); background: transparent; }
  .ntd-tm-edit:hover, .ntd-tm-edit:focus-visible { color: #E7EEF8; background: rgba(255, 255, 255, .05); outline: none; }
  .ntd-tm-foot.u-on .ntd-tm-edit { flex: none; padding: 6px 10px; text-align: center; color: #63F2A6; background: rgba(99, 242, 166, .1); }
  #ntd-panel .u-support { all: unset; box-sizing: border-box; display: inline-flex; align-items: center; gap: 7px; height: 36px; padding: 0 16px;
    border-radius: 999px; cursor: pointer; white-space: nowrap; text-decoration: none;
    font-size: 13px; font-weight: 800; color: #fff; letter-spacing: .01em;
    background: linear-gradient(135deg, #ff4f86, #ff8a4c); box-shadow: 0 6px 18px rgba(255, 79, 134, .35), inset 0 1px 0 rgba(255,255,255,.3);
    transition: transform .15s, box-shadow .15s, filter .15s; }
  #ntd-panel .u-support:hover { transform: translateY(-1px); filter: brightness(1.06); box-shadow: 0 9px 24px rgba(255, 79, 134, .45), inset 0 1px 0 rgba(255,255,255,.3); }
  #ntd-panel .u-support b { font-size: 15px; line-height: 1; }

  #ntd-panel.u-site .u-race { display: none; }
  /* off: just the bar and the footer stay, to turn it back on */
  #ntd-panel.u-off .u-sec, #ntd-panel.u-off #ntd-next { display: none !important; }
  #ntd-panel.u-off .u-top { background: hsl(230 10% 22%) !important; }
  /* off: anything the theme added to the page stays out of sight */
  html:not(.nt-dark-console) :is(.ntd-xtra, #ntd-fx) { display: none !important; }

  `;

  // Tampermonkey starts us at document-start; make sure <html> exists before touching it
  const whenRoot = (fn) => {
    if (document.documentElement) return fn();
    const mo = new MutationObserver(() => {
      if (document.documentElement) { mo.disconnect(); fn(); }
    });
    mo.observe(document, { childList: true });
  };

  const style = document.createElement('style');
  style.id = 'nt-dark-console-style';
  style.textContent = css;
  whenRoot(() => (document.head || document.documentElement).appendChild(style));
  // v8: keep our stylesheet last, so it also wins ties against styles other add-ons inject after us
  let lastStyleMove = 0;
  function keepStyleLast() {
    const head = document.head;
    if (head && head.lastElementChild !== style && Date.now() - lastStyleMove > 1000) { lastStyleMove = Date.now(); head.appendChild(style); }
  }

  /* ------------------------------------------------------------------ *
   *  2. COLOR HELPERS
   * ------------------------------------------------------------------ */
  const parse = (s) => {
    if (!s) return null;
    const m = s.match(/rgba?\(([^)]+)\)/);
    if (!m) return null;
    const p = m[1].split(/[\s,\/]+/).filter(Boolean);
    const r = +p[0], g = +p[1], b = +p[2];
    if ([r, g, b].some(isNaN)) return null;
    let a = p.length > 3 ? parseFloat(p[3]) : 1;
    if (p.length > 3 && String(p[3]).endsWith('%')) a /= 100;
    return { r, g, b, a: isNaN(a) ? 1 : a };
  };
  const lum = (c) => (0.299 * c.r + 0.587 * c.g + 0.114 * c.b) / 255;
  const neutral = (c) => Math.max(c.r, c.g, c.b) - Math.min(c.r, c.g, c.b) <= 40;
  const gradStops = (bi) => (bi.match(/rgba?\([^)]+\)/g) || []).map(parse).filter(Boolean);

  function toHsl(c) {
    const r = c.r / 255, g = c.g / 255, b = c.b / 255;
    const mx = Math.max(r, g, b), mn = Math.min(r, g, b), d = mx - mn;
    const l = (mx + mn) / 2;
    let h = 0, s = 0;
    if (d) {
      s = l > 0.5 ? d / (2 - mx - mn) : d / (mx + mn);
      if (mx === r) h = (g - b) / d + (g < b ? 6 : 0);
      else if (mx === g) h = (b - r) / d + 2;
      else h = (r - g) / d + 4;
      h *= 60;
    }
    return { h, s, l };
  }
  function mapColor(c, strong) {
    const { h, s, l } = toHsl(c);
    let H = h, S, L;
    if (neutral(c)) { H = 225; S = 0.18; L = l > 0.45 ? 0.2 : Math.max(0.07, l * 0.8); }
    else if (strong) { S = Math.min(s * 0.58, 0.5); L = Math.min(0.25, Math.max(0.12, l * 0.34)); }
    else { S = s * 0.75; L = Math.min(0.55, Math.max(0.2, l * 0.75)); }
    return `hsla(${H.toFixed(0)},${(S * 100).toFixed(0)}%,${(L * 100).toFixed(0)}%,${c.a})`;
  }

  /* ------------------------------------------------------------------ *
   *  3. AUTO-DETECTION (recolors the page)
   * ------------------------------------------------------------------ */
  const SKIP = new Set(['SCRIPT', 'STYLE', 'LINK', 'META', 'NOSCRIPT', 'CANVAS', 'VIDEO', 'AUDIO',
                        'IFRAME', 'PICTURE', 'SOURCE', 'BR', 'HR', 'HTML', 'HEAD']);

  let seen = new WeakSet();
  let q = [], qi = 0, raf = 0;
  const singles = new Set();
  const curQ = new Set();
  let trackBottom = 0, colWidth = 0;
  let active = false;
  let flat = false;        // true = remove the page's scenery (Flat dark); false = keep the theme background
  let hueAuto = 225;       // hue detected from the active theme
  let hueLocked = false;   // once found, the hue stays put (no color drift between scenes)
  let accentK = 'auto';
  const hueW = new Array(24).fill(0);

  function measure() {
    const d = document.querySelector('.dash') || document.querySelector('[class*="dash"]');
    if (d) {
      const r = d.getBoundingClientRect();
      trackBottom = r.top + window.scrollY;
      colWidth = r.width;
    } else {
      trackBottom = window.innerHeight * 0.5;
      colWidth = 0;
    }
  }

  function effBg(el) {
    let p = el;
    for (let i = 0; p && i < 30; i++, p = p.parentElement) {
      if (p.tagName === 'HTML' || p.tagName === 'BODY') break;
      const tag = p.getAttribute('data-ntd-bg');
      if (tag) {
        return tag === 'p2' ? 0.12 : tag === 'p1' ? 0.08 : 0.06;
      }
      if (p.hasAttribute('data-ntd-tc')) {
        const c = parse(getComputedStyle(p).backgroundColor);
        if (c) return lum(c);
      }
      const cs = getComputedStyle(p);
      const bi = cs.backgroundImage;
      if (bi && bi !== 'none') {
        if (bi.includes('url(')) {
          return p.hasAttribute('data-ntd-img') ? 0.12 : 0.25;
        }
        const stops = gradStops(bi);
        if (stops.length) return stops.reduce((s, c) => s + lum(c), 0) / stops.length;
      }
      const c = parse(cs.backgroundColor);
      if (c && c.a >= 0.6) return lum(c);
    }
    return 0.04;
  }

  // Every theme mark we may put on an element. They are cleared before an element is re-checked,
  // so an element that changes state never keeps a stale tint.
  const MARKS = ['data-ntd-bg', 'data-ntd-r', 'data-ntd-bd', 'data-ntd-bc', 'data-ntd-tc', 'data-ntd-tg', 'data-ntd-tx',
                 'data-ntd-fg', 'data-ntd-img', 'data-ntd-trk', 'data-ntd-dim', 'data-ntd-gone', 'data-ntd-pa', 'data-ntd-pb', 'data-ntd-sf'];
  function clearMarks(el) {
    for (const a of MARKS) if (el.hasAttribute(a)) el.removeAttribute(a);
    if (el.style && el.style.length) for (const v of ['--ntd-c', '--ntd-bi', '--ntd-bcv', '--ntd-txv']) el.style.removeProperty(v);
  }

  function process(el) {
    if (seen.has(el)) return false;
    seen.add(el);
    const prevBg = ours(el) ? null : el.getAttribute('data-ntd-bg');   // what it was last time we looked
    if (!ours(el)) clearMarks(el);
    const vw = window.innerWidth, vh = window.innerHeight;

    if (ours(el)) return false;
    if (el.tagName === 'IMG') {
      const big = el.offsetWidth >= vw * 0.95 && el.offsetHeight >= vh * 0.9; // full-page background picture: leave it
      if (!big && el.offsetWidth >= vw * 0.3 && el.offsetHeight >= 20) el.setAttribute('data-ntd-dim', '');
      return false;
    }
    if (el instanceof SVGElement) {
      if (el.tagName.toLowerCase() === 'svg') {
        const par = el.parentElement;
        const mark = par && par.getAttribute('data-ntd-bg');
        if (mark === 'bubble' && getComputedStyle(el).position === 'absolute' && el.getBoundingClientRect().width < 80) {
          el.setAttribute('data-ntd-gone', '');
        } else if (mark && mark !== 'open' && mark !== 'scene' && getComputedStyle(el).position === 'absolute') {
          el.querySelectorAll('path,polygon,rect,circle,polyline').forEach((n) => {
            const f = parse(getComputedStyle(n).fill);
            if (f && f.a > 0.3 && neutral(f) && lum(f) > 0.75) n.setAttribute('data-ntd-sf', '');
          });
        }
      }
      return false;
    }
    if (SKIP.has(el.tagName)) return false;

    const cs = getComputedStyle(el);
    const isBody = el.tagName === 'BODY';
    const w = el.offsetWidth, h = el.offsetHeight;
    const area = w * h;

    let hasText = false;
    for (const n of el.childNodes) {
      if (n.nodeType === 3 && n.nodeValue.trim()) { hasText = true; break; }
    }

    const inCopy = !!el.closest('[class*="dash-copy"]');

    // little white tail pieces inside a sticker bubble: remove (uniform bubble looks cleaner)
    {
      const par = el.parentElement;
      if (par && par.getAttribute('data-ntd-bg') === 'bubble' && cs.position === 'absolute' && !hasText &&
          w < 80 && h < 80 && !el.querySelector('img')) {
        el.setAttribute('data-ntd-gone', '');
        return false;
      }
    }
    const aboveDash = () => el.getBoundingClientRect().bottom <= trackBottom + 2;

    if (!isBody && !inCopy) {
      const bi = cs.backgroundImage;
      const bg = parse(cs.backgroundColor);
      const below = () => el.getBoundingClientRect().top + window.scrollY >= trackBottom - 2;
      let kind = null;
      let forceOpen = false;

      if (bi && bi !== 'none') {
        if (bi.includes('url(')) {
          if (h >= vh * 0.9 && w >= vw * 0.95) {
            if (flat) kind = 'scene';          // in "keep" mode the theme background is never touched
          } else if (w >= vw * 0.4 && h >= 4) {
            el.setAttribute('data-ntd-img', '');
            if (aboveDash()) el.setAttribute('data-ntd-trk', '');
          }
        } else {
          const stops = gradStops(bi);
          if (stops.length) {
            if (stops.every((c) => c.a >= 0.5 && neutral(c))) {
              const avg = stops.reduce((s, c) => s + lum(c), 0) / stops.length;
              if (avg > 0.45) kind = 'panel';
            } else {
              const strong = area >= 2400;
              const mapped = bi.replace(/rgba?\([^)]+\)/g, (m) => {
                const c = parse(m);
                return c ? mapColor(c, strong) : m;
              });
              el.style.setProperty('--ntd-bi', mapped);
              el.setAttribute('data-ntd-tg', '');
            }
          }
        }
      }

      if (!kind && bg && bg.a >= 0.12) {
        if (neutral(bg)) {
          const L = lum(bg);
          if (L > 0.45) {
            const hasContent = hasText || (el.textContent || '').trim() !== '';
            if (below() || hasContent) kind = bg.a >= 0.5 ? 'panel' : 'glass';
            else kind = 'dim';
          } else if (bg.a >= 0.5 && below()) {
            kind = 'panel';
            if (w >= vw * 0.5 && h >= 60 && /Season Progress/.test(el.textContent || '')) forceOpen = true;
          } else if (bg.a >= 0.12 && w >= vw * 0.5 && h >= 60 && /Season Progress/.test(el.textContent || '')) {
            // the stats + quests area: always transparent, even on screens that have no dashboard (results)
            kind = 'panel'; forceOpen = true;
          }
        } else {
          el.style.setProperty('--ntd-c', mapColor(bg, area >= 2400));
          el.setAttribute('data-ntd-tc', '');
          const onTrack = w >= vw * 0.4 && aboveDash();
          if (onTrack) el.setAttribute('data-ntd-trk', '');
          else if (area >= 1500 && w >= 24 && h >= 24) {   // vote for the page's dominant color (its theme hue)
            const hh = toHsl(bg);
            if (hh.s > 0.3 && hh.l > 0.1 && hh.l < 0.9) hueW[Math.floor(hh.h / 15) % 24] += area;
          }
        }
      }

      if (!kind && prevBg === 'open' && bg && bg.a >= 0.12 && neutral(bg)) { kind = 'panel'; forceOpen = true; }

      // sticker speech bubble: small floating box holding a picture, no text
      if ((kind === 'dim' || kind === 'glass' || kind === 'panel') && !hasText && w >= 40 && w <= 260 && h >= 40 && h <= 260 &&
          (cs.position === 'absolute' || cs.position === 'fixed') && el.querySelector('img')) {
        kind = 'bubble';
      }

      if (kind === 'scene' || kind === 'glass' || kind === 'dim' || kind === 'bubble') {
        el.setAttribute('data-ntd-bg', kind);
      } else if (kind === 'panel') {
        let mark;
        if (forceOpen || (w >= vw * 0.6 && h >= 60)) mark = 'open';
        else {
          const par = el.parentElement;
          mark = par && par.closest('[data-ntd-bg="p1"],[data-ntd-bg="p2"]') ? 'p2' : 'p1';
        }
        el.setAttribute('data-ntd-bg', mark);
        if (mark !== 'open' && h >= 18 && w < vw * 0.9 && parseFloat(cs.borderTopLeftRadius) < 6) {
          el.setAttribute('data-ntd-r', '');
        }
      }

      for (const s of ['Top', 'Right', 'Bottom', 'Left']) {
        if (parseFloat(cs['border' + s + 'Width']) > 0 && cs['border' + s + 'Style'] !== 'none') {
          const c = parse(cs['border' + s + 'Color']);
          if (!c || c.a <= 0.1) continue;
          if (neutral(c) && lum(c) > 0.35) { el.setAttribute('data-ntd-bd', ''); break; }
          if (!neutral(c) && lum(c) > 0.3) {
            el.style.setProperty('--ntd-bcv', mapColor(c, false));
            el.setAttribute('data-ntd-bc', '');
            break;
          }
        }
      }
    }

    // Sticker pointers (small white triangles/squares drawn with ::before/::after above the dashboard): hide them
    if (!isBody && !inCopy && aboveDash()) {
      for (const ps of ['::before', '::after']) {
        const pcs = getComputedStyle(el, ps);
        if (pcs.content === 'none' || pcs.content === 'normal' || pcs.position !== 'absolute') continue;
        if (parseFloat(pcs.width) > 120 || parseFloat(pcs.height) > 120) continue; // big overlays are left alone
        let hit = false;
        const pbg = parse(pcs.backgroundColor);
        if (pbg && pbg.a >= 0.12 && neutral(pbg) && lum(pbg) > 0.45) hit = true;
        for (const sd of ['Top', 'Right', 'Bottom', 'Left']) {
          if (parseFloat(pcs['border' + sd + 'Width']) > 0 && pcs['border' + sd + 'Style'] !== 'none') {
            const c = parse(pcs['border' + sd + 'Color']);
            if (c && c.a > 0.1 && neutral(c) && lum(c) > 0.45) hit = true;
          }
        }
        if (hit) el.setAttribute(ps === '::before' ? 'data-ntd-pb' : 'data-ntd-pa', '');
      }
    }

    if (hasText || el.tagName === 'INPUT' || el.tagName === 'TEXTAREA') {
      const col = parse(cs.color);
      if (col && col.a > 0.3) {
        const L = lum(col);
        if (neutral(col)) {
          if (L < 0.5) {
            if (effBg(el) < 0.42) el.setAttribute('data-ntd-fg', L < 0.3 ? '1' : '2');
          } else if (L >= 0.88) {
            if (effBg(el) < 0.42) el.setAttribute('data-ntd-fg', '3');
          }
        } else if (L > 0.6 && effBg(el) < 0.42) {
          el.style.setProperty('--ntd-txv', mapColor(col, false));
          el.setAttribute('data-ntd-tx', '');
        }
      }
    }
    return true;
  }

  function killScene() {
    if (!flat) return;
    const vw = window.innerWidth, vh = window.innerHeight;
    if (colWidth && colWidth >= vw * 0.9) return;
    const pts = [[6, vh * 0.5], [6, vh * 0.15], [6, vh * 0.85], [vw - 6, vh * 0.5], [vw - 6, vh * 0.2], [vw - 6, vh * 0.85]];
    for (const [x, y] of pts) {
      for (const e of document.elementsFromPoint(x, y)) {
        if (ours(e)) continue;
        const tag = e.tagName;
        if (tag === 'IMG' || tag === 'VIDEO' || tag === 'CANVAS') {
          if (e.offsetWidth >= vw * 0.5 && e.offsetHeight >= vh * 0.5) e.setAttribute('data-ntd-hide', '');
          continue;
        }
        const cs = getComputedStyle(e);
        if (tag !== 'HTML' && tag !== 'BODY' && cs.backgroundImage.includes('url(') && e.offsetWidth >= vw * 0.9) {
          e.setAttribute('data-ntd-bg', 'scene');
        }
        for (const ps of ['::before', '::after']) {
          const p = getComputedStyle(e, ps);
          if (p.content !== 'none' && p.backgroundImage.includes('url(')) e.setAttribute('data-ntd-pseudo', '');
        }
      }
    }
  }

  // Cursor tracker: whichever letter the game highlights blue stays visible
  let sawCursor = false;     // once a normal (blue) cursor has been seen, a red highlight means a mistake
  function cursorCheck(t) {
    if (!t.isConnected) return;
    t.removeAttribute('data-ntd-cur');
    t.removeAttribute('data-ntd-err');
    if (/incorrect|wrong|mistake|error/i.test(String(t.className && t.className.baseVal !== undefined ? t.className.baseVal : t.className))) {
      t.setAttribute('data-ntd-err', '');
      return;
    }
    const c = parse(getComputedStyle(t).backgroundColor);
    if (c && c.a >= 0.25 && !neutral(c)) {
      const hh = toHsl(c);
      if (hh.h >= 185 && hh.h <= 265) { t.setAttribute('data-ntd-cur', ''); sawCursor = true; }
      else if (sawCursor && (hh.h >= 330 || hh.h <= 22) && hh.s > 0.4) t.setAttribute('data-ntd-err', '');
    }
  }
  function scanCursor() {
    document.querySelectorAll('[class*="dash-copy"] *').forEach(cursorCheck);
  }

  function flush() {
    raf = 0;
    if (!active) { q = []; qi = 0; singles.clear(); curQ.clear(); return; }
    measure();

    let kc = 0;
    for (const t of curQ) {
      curQ.delete(t);
      cursorCheck(t);
      if (++kc >= 250) break;
    }
    let k = 0;
    for (const t of singles) {
      singles.delete(t);
      if (t.isConnected) { seen.delete(t); process(t); }
      if (++k >= 150) break;
    }
    let n = 0;
    while (qi < q.length && n < 300) {
      const el = q[qi++];
      if (!el.isConnected) continue;
      n++;
      if (process(el)) for (const c of el.children) q.push(c);
    }
    if (qi >= q.length) { q = []; qi = 0; killScene(); scanCursor(); updateHue(); }
    if (qi < q.length || singles.size || curQ.size) schedule();
  }
  function schedule() { if (!raf) raf = requestAnimationFrame(flush); }

  function updateHue() {
    let best = -1, bw = 0, total = 0;
    for (let i = 0; i < 24; i++) { total += hueW[i]; if (hueW[i] > bw) { bw = hueW[i]; best = i; } }
    if (hueLocked || best < 0 || total < 2500) return;
    hueLocked = true;
    const h = best * 15 + 7;
    if (Math.abs(h - hueAuto) > 10) { hueAuto = h; applyAttrs(); }
  }

  function rescan() {
    seen = new WeakSet();
    hueW.fill(0);
    q = document.body ? [document.body] : [];
    qi = 0;
    schedule();
  }

  const COPYSEL = '[class*="dash-copy"]';
  // New or changed elements are styled right away (inside the mutation callback, before the browser paints),
  // so nothing shows up in its original bright style for a frame.
  let fresh = [];
  function drainFresh(budget) {
    const list = fresh; fresh = [];
    let n = 0;
    for (let i = 0; i < list.length; i++) {
      const el = list[i];
      if (!el.isConnected) continue;
      if (n >= budget) { q.push(el); continue; }   // overflow is finished in the next frame
      n++;
      if (process(el)) for (const c of el.children) list.push(c);
    }
  }
  const observer = new MutationObserver((muts) => {
    if (!active) return;
    if (nitroSeen) updateNitroState();       // first thing: the nitro animation starts in the same moment the game changes the page
    let copyChanged = false;
    for (const m of muts) {
      if (m.type === 'childList') {
        for (const n of m.addedNodes) {
          if (n.nodeType !== 1 || ours(n)) continue;
          fresh.push(n);
          if (n.closest(COPYSEL)) {
            copyChanged = true;
            curQ.add(n);
            n.querySelectorAll('*').forEach((d) => curQ.add(d));
          }
        }
      } else if (m.type === 'attributes') {
        const t = m.target;
        if (t.nodeType !== 1 || t.tagName === 'HTML' || ours(t)) continue;
        if (t.closest(COPYSEL)) curQ.add(t);
        else if (!t.closest('[class*="dash"]')) singles.add(t);
      }
    }
    if (muts.some((m) => m.type === 'childList' && m.addedNodes.length)) statsTag();   // tag the stats as soon as they appear (no flash)
    drainFresh(260);
    let k = 0;
    for (const t of singles) {
      singles.delete(t);
      if (t.isConnected) { seen.delete(t); process(t); }
      if (++k >= 90) break;
    }
    k = 0;
    for (const t of curQ) { curQ.delete(t); cursorCheck(t); if (++k >= 260) break; }
    if (q.length > qi || singles.size || curQ.size) schedule();
    if (gradSpec && copyChanged) requestAnimationFrame(() => paintGradient(false));
  });

  document.addEventListener('load', (e) => {
    if (active && e.target && e.target.tagName === 'IMG') { singles.add(e.target); schedule(); }
  }, true);

  let rz = 0;
  window.addEventListener('resize', () => {
    clearTimeout(rz);
    rz = setTimeout(() => { if (active) { rescan(); paintGradient(true); } }, 300);
  });

  /* ------------------------------------------------------------------ *
   *  5. GRADIENT TEXT + NITRO
   * ------------------------------------------------------------------ */
  // Gradient accents: every letter gets its own colors from its position across the passage. Nothing depends on the
  // size of the typing box, so the gradient stays correct however far the text scrolls.
  let gradSpec = null, gradKey = '';
  const clamp01 = (x) => Math.max(0, Math.min(1, x));
  const lerp = (a, b, t) => a + (b - a) * t;
  const lerpHue = (a, b, t) => (a + (((b - a + 540) % 360) - 180) * t + 360) % 360;

  // v11: stronger color across the passage, every hue at the same comfortable brightness (nothing glaring),
  // and the cursor glow always the cursor's own color at that point in the gradient.
  function letterColors(g, t) {
    const [e0, e1] = gradEnds(g);
    const h = Math.round(lerpHue(e0, e1, t));
    const s = Math.round(Math.max(48, Math.min(80, lerp(g.s, g.s2, t))));
    const gs = Math.min(92, s + 12);
    return {
      c: `hsl(${h} ${s}% ${fitL(h, s, 0.3)}%)`,                       // letters still to type
      d: `hsl(${h} ${Math.round(s * 0.36)}% ${fitL(h, s * 0.36, 0.15)}%)`,   // typed letters: a quiet, grayed version
      b: `hsl(${h} ${Math.min(90, s + 10)}% ${fitL(h, Math.min(90, s + 10), 0.15)}%)`,   // the cursor block (white letter stays easy to read)
      g: `${h} ${gs}% ${fitL(h, gs, 0.3)}%`                           // the cursor glow
    };
  }
  function clearGradient() {
    document.querySelectorAll('.dash-letter').forEach((l) => ['--ntd-lc', '--ntd-ld', '--ntd-lcb', '--ntd-lcg'].forEach((v) => l.style.removeProperty(v)));
    document.querySelectorAll('.dash-copy').forEach((c) => { c.__ntdSig = ''; });
  }
  function paintGradient(force) {
    if (!gradSpec || !active) return;
    const copy = document.querySelector('.dash-copy');
    if (!copy) return;
    const letters = copy.querySelectorAll('.dash-letter');
    if (!letters.length) return;
    const r = copy.getBoundingClientRect();
    const w = Math.max(1, r.width);
    const sig = letters.length + ':' + Math.round(w) + ':' + gradKey + ':d';
    if (!force && copy.__ntdSig === sig && letters[letters.length - 1].style.getPropertyValue('--ntd-lc')) return;
    const rects = [];
    letters.forEach((l) => rects.push(l.getBoundingClientRect()));      // read everything first, then write
    letters.forEach((l, i) => {
      const t = clamp01((rects[i].left + rects[i].width / 2 - r.left) / w);
      const c = letterColors(gradSpec, t);
      l.style.setProperty('--ntd-lc', c.c);
      l.style.setProperty('--ntd-ld', c.d);
      l.style.setProperty('--ntd-lcb', c.b);
      l.style.setProperty('--ntd-lcg', c.g);
    });
    copy.__ntdSig = sig;
  }

  // Nitro: the bottle is gradient-mapped (an SVG filter) and the number + label become gradient text,
  // in bold colors taken from your accent.
  const hslToRgb = (h, s, l) => {
    s /= 100; l /= 100;
    const k = (n) => (n + h / 30) % 12, a = s * Math.min(l, 1 - l);
    const f = (n) => l - a * Math.max(-1, Math.min(k(n) - 3, Math.min(9 - k(n), 1)));
    return [f(0), f(8), f(4)];
  };
  let nitroSpec = null, nitroEl = null, nitroBox = null, nitroLabel = null, nitroWatch = null, lastNitro = 0, nitroSeen = false, lastNitroState = 0;
  let nitroEmpty = false, nitroFullSince = 0, lastBlast = 0;
  function updateNitroFilter() {
    if (!nitroSpec) return;
    const stops = [hslToRgb(nitroSpec.h1, 80, 9), hslToRgb(nitroSpec.h1, 92, 52), hslToRgb(nitroSpec.h2, 96, 62), hslToRgb(nitroSpec.h2, 90, 90)];
    [['ntd-fr', 0], ['ntd-fg', 1], ['ntd-fb', 2]].forEach(([id, ch]) => {
      const el = document.getElementById(id);
      if (el) el.setAttribute('tableValues', stops.map((c) => c[ch].toFixed(3)).join(' '));
    });
  }
  function applyNitro(sp) {
    const h1 = sp.h, h2 = sp.h2 != null ? sp.h2 : (sp.h + 40) % 360;
    const de = document.documentElement;
    de.style.setProperty('--ntd-n1', `hsl(${h1} 95% 64%)`);
    de.style.setProperty('--ntd-n2', `hsl(${h2} 98% 70%)`);
    de.style.setProperty('--ntd-nglow', `hsl(${h1} 100% 58% / .75)`);
    // the dashboard's side panels: outer edge in the first color, blending to the second toward the middle (mirrored)
    de.style.setProperty('--ntd-p1', `hsl(${h1} 92% 50%)`);
    de.style.setProperty('--ntd-p2', `hsl(${h2} 96% 56%)`);
    nitroSpec = { h1, h2 };
    updateNitroFilter();
  }
  // After a nitro is used the game drops the "1 NITRO" number + label (and swaps the bottle for a dark empty one).
  // So: nitro is EMPTY when we have seen the label before and it is now gone / hidden, or when the number reads 0.
  const shown = (e) => {
    if (!e || !e.isConnected) return false;
    const r = e.getBoundingClientRect();
    if (r.width === 0 || r.height === 0) return false;
    const cs = getComputedStyle(e);
    return cs.visibility !== 'hidden' && cs.display !== 'none' && parseFloat(cs.opacity) > 0.05;
  };
  function updateNitroState() {
    if (!nitroSeen) return;
    let empty = !shown(nitroLabel);
    if (!empty && nitroBox && nitroBox !== nitroLabel && nitroBox.isConnected) {
      const rest = nitroBox.textContent.replace(nitroLabel.textContent, '').replace(/\s+/g, '');
      if (/^\d+$/.test(rest) && parseInt(rest, 10) === 0) empty = true;
    }
    [nitroEl, nitroBox].forEach((e) => {
      if (e && e.isConnected && e.hasAttribute('data-ntd-empty') !== empty) {
        if (empty) e.setAttribute('data-ntd-empty', ''); else e.removeAttribute('data-ntd-empty');
      }
    });
    const now = Date.now();
    if (!empty) { if (nitroEmpty || !nitroFullSince) nitroFullSince = now; }
    // it just went from "have a nitro" to "used it" while the race is on: play the animation right now
    if (empty && !nitroEmpty && nitroFullSince && now - nitroFullSince > 500) {
      const copy = document.querySelector('.dash-copy');
      if (copy && copy.isConnected) nitroBlast();
    }
    nitroEmpty = empty;
  }
  // ---- The nitro burst: shockwave rings + sparks from the bottle, speed streaks across the track, a glow around the dashboard,
  //      a core flare and a rising light pillar. All in your accent colors; built from plain elements so it starts instantly. ----
  function nitroBlast() {
    if (!nitroSpec || !active) return;
    if (window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    const now = Date.now();
    if (now - lastBlast < 1500) return;
    lastBlast = now;
    const root = document.querySelector('.dash');
    const rr = root ? root.getBoundingClientRect() : null;
    const b = nitroEl && nitroEl.isConnected ? nitroEl.getBoundingClientRect() : null;
    let ox, oy;
    if (b && b.width) { ox = b.left + b.width / 2; oy = b.top + b.height / 2; }
    else if (rr) { ox = rr.right - 70; oy = rr.top + 50; }
    else return;
    const c1 = `hsl(${nitroSpec.h1} 96% 62%)`, c2 = `hsl(${nitroSpec.h2} 98% 68%)`;
    const glow = `hsl(${nitroSpec.h1} 100% 58% / .85)`;

    const old = document.getElementById('ntd-fx'); if (old) old.remove();
    const layer = document.createElement('div');
    layer.id = 'ntd-fx';
    layer.style.cssText = 'position:fixed;inset:0;pointer-events:none;z-index:700;overflow:hidden;';
    document.body.appendChild(layer);
    const mk = (css, parent) => { const d = document.createElement('div'); d.style.cssText = css; (parent || layer).appendChild(d); return d; };
    const go = (el, frames, opts) => el.animate(frames, Object.assign({ fill: 'forwards' }, opts));

    // 1) light that spreads across the dashboard: a soft glow along the edges plus a bloom from the bottle.
    //    A feathered hole is cut around the typing text, so the light flows around the words instead of over them.
    if (rr) {
      const cp = document.querySelector('.dash-copy');
      const cr = cp ? cp.getBoundingClientRect() : null;
      const cx = cr ? cr.left + cr.width / 2 - rr.left : rr.width / 2;
      const cy = cr ? cr.top + cr.height / 2 - rr.top : rr.height / 2;
      const rx = cr ? cr.width * 0.64 : rr.width * 0.3, ry = cr ? Math.max(cr.height * 0.95, 80) : rr.height * 0.4;
      const bx = ox - rr.left, by = oy - rr.top;
      const edge = `hsl(${nitroSpec.h1} 100% 58% / .5)`, bloom = `hsl(${nitroSpec.h2} 100% 62% / .62)`;
      const mask = `radial-gradient(ellipse ${rx}px ${ry}px at ${cx}px ${cy}px, transparent 36%, #000 100%)`;
      const g = mk(`position:absolute;left:${rr.left}px;top:${rr.top}px;width:${rr.width}px;height:${rr.height}px;border-radius:14px;opacity:0;mix-blend-mode:screen;` +
        `background:radial-gradient(ellipse 78% 125% at 50% 55%, transparent 52%, ${edge} 100%), radial-gradient(circle at ${bx}px ${by}px, ${bloom} 0%, transparent 60%);` +
        `-webkit-mask-image:${mask};mask-image:${mask};`);
      go(g, [
        { opacity: 0 },
        { opacity: 1, offset: 0.16 },
        { opacity: 0.7, offset: 0.45 },
        { opacity: 0 }
      ], { duration: 950, easing: 'cubic-bezier(.2,.6,.3,1)' });
    }

    // 3) shockwave rings from the bottle
    [[0, c1], [130, c2], [260, c1]].forEach(([delay, col]) => {
      const ring = mk(`position:absolute;left:${ox - 34}px;top:${oy - 34}px;width:68px;height:68px;border-radius:50%;box-sizing:border-box;` +
        `border:3px solid ${col};box-shadow:0 0 18px ${col},inset 0 0 14px ${col};opacity:0;`);
      go(ring, [
        { transform: 'scale(.25)', opacity: 0.95 },
        { transform: 'scale(2.4)', opacity: 0.55, offset: 0.55 },
        { transform: 'scale(4.2)', opacity: 0 }
      ], { duration: 700, delay, easing: 'cubic-bezier(.15,.7,.3,1)' });
    });

    // 4) sparks
    for (let i = 0; i < 30; i++) {
      const ang = Math.random() * Math.PI * 2, dist = 55 + Math.random() * 130, size = 3 + Math.random() * 4;
      const col = i % 2 ? c1 : c2;
      const sp = mk(`position:absolute;left:${ox - size / 2}px;top:${oy - size / 2}px;width:${size}px;height:${size}px;border-radius:50%;` +
        `background:${col};box-shadow:0 0 8px 1px ${col};opacity:0;`);
      go(sp, [
        { transform: 'translate(0,0) scale(1)', opacity: 1 },
        { transform: `translate(${Math.cos(ang) * dist * 0.6}px,${Math.sin(ang) * dist * 0.6}px) scale(1)`, opacity: 1, offset: 0.35 },
        { transform: `translate(${Math.cos(ang) * dist}px,${Math.sin(ang) * dist + 14}px) scale(.2)`, opacity: 0 }
      ], { duration: 480 + Math.random() * 420, easing: 'cubic-bezier(.1,.8,.3,1)' });
    }

    // 5) core flare: a soft bright burst right at the bottle
    const flare = mk(`position:absolute;left:${ox - 80}px;top:${oy - 80}px;width:160px;height:160px;border-radius:50%;` +
      `background:radial-gradient(circle,${c2} 0%,${c1} 34%,transparent 70%);filter:blur(3px);opacity:0;`);
    go(flare, [
      { transform: 'scale(.2)', opacity: 0 },
      { transform: 'scale(1)', opacity: 0.95, offset: 0.25 },
      { transform: 'scale(2.1)', opacity: 0 }
    ], { duration: 560, easing: 'cubic-bezier(.1,.7,.3,1)' });

    // 6) light pillar rising from the bottle
    const pil = mk(`position:absolute;left:${ox - 22}px;top:${oy - 190}px;width:44px;height:190px;transform-origin:50% 100%;` +
      `background:linear-gradient(to top,${c1},${c2} 55%,transparent);filter:blur(7px);opacity:0;border-radius:22px;`);
    go(pil, [
      { transform: 'scaleY(.15) scaleX(1.6)', opacity: 0 },
      { transform: 'scaleY(1) scaleX(1)', opacity: 0.8, offset: 0.3 },
      { transform: 'scaleY(1.25) scaleX(.5) translateY(-24px)', opacity: 0 }
    ], { duration: 700, easing: 'cubic-bezier(.15,.8,.3,1)' });

    setTimeout(() => { if (layer.isConnected) layer.remove(); }, 1500);
  }

  function ensureSvg() {
    if (!document.body || document.getElementById('ntd-svg')) return;
    document.body.insertAdjacentHTML('beforeend', '<svg id="ntd-svg" width="0" height="0" style="position:absolute;width:0;height:0;overflow:hidden" aria-hidden="true" focusable="false"><filter id="ntd-nitro-map" color-interpolation-filters="sRGB" x="-20%" y="-20%" width="140%" height="140%"><feColorMatrix type="matrix" values="0.78 1.53 0.30 0 0.06  0.78 1.53 0.30 0 0.06  0.78 1.53 0.30 0 0.06  0 0 0 1 0"/><feComponentTransfer><feFuncR id="ntd-fr" type="table" tableValues="0 .5 1 1"/><feFuncG id="ntd-fg" type="table" tableValues="0 .5 1 1"/><feFuncB id="ntd-fb" type="table" tableValues="0 .5 1 1"/></feComponentTransfer></filter></svg>');
    updateNitroFilter();
  }
  // safety net: if the page ever drops our pill or filter, put them back
  function keepUi() {
    if (!document.body) return;
    keepStyleLast();
    if (ui && !ui.isConnected) document.body.appendChild(ui);
    showUi();
    // v10: match Mod Suite's Configure button exactly (its font and size come from the page, so copy them)
    const cfg = btn && document.querySelector('.ntcfg-open-btn');
    if (cfg) {
      const cs = getComputedStyle(cfg);
      for (const k of ['fontFamily', 'fontSize', 'fontWeight', 'lineHeight', 'letterSpacing', 'padding', 'borderRadius', 'bottom'])
        if (btn.style[k] !== cs[k]) btn.style[k] = cs[k];
      if (ui.style.bottom !== cs.bottom) ui.style.bottom = cs.bottom;
      if (ui.style.right !== cs.left) ui.style.right = cs.left;
      btn.style.bottom = '';
    }
    ensureSvg();
  }

  // The dashboard's side panels (part of the dashboard picture): recolored with your accent gradient, symmetrical.
  function artTick() {
    if (!active) return;
    const root = document.querySelector('.dash');
    if (!root) return;
    const rr = root.getBoundingClientRect();
    if (rr.width < 300) return;
    const copy = root.querySelector('.dash-copy');
    const list = [root].concat([...root.querySelectorAll('*')].filter((e) => e.hasAttribute('data-ntd-img') && !(copy && copy.contains(e))));
    for (const e of list) {
      if (e.hasAttribute('data-ntd-art') || !e.hasAttribute('data-ntd-img')) continue;
      if (e.getBoundingClientRect().width < rr.width * 0.6) continue;
      const cs = getComputedStyle(e);
      if (!cs.backgroundImage.includes('url(')) continue;
      e.style.setProperty('--ntd-art-bi', cs.backgroundImage);
      e.style.setProperty('--ntd-art-bs', cs.backgroundSize);
      e.style.setProperty('--ntd-art-bp', cs.backgroundPosition);
      e.style.setProperty('--ntd-art-br', cs.backgroundRepeat);
      e.setAttribute('data-ntd-art', '');
    }
  }

  // Track scenery (grass tiles, curbs) along the top and bottom edge of the track: tag it so it can be toned down.
  function sceneryTick() {
    if (!active) return;
    const dash = document.querySelector('.dash');
    if (!dash) return;
    const dr = dash.getBoundingClientRect();
    if (dr.width < 300) return;
    const wide = [...document.querySelectorAll('[data-ntd-trk],[data-ntd-img]')].map((e) => e.getBoundingClientRect())
      .filter((r) => r.width > innerWidth * 0.3 && r.bottom <= dr.top + 6 && r.height > 4);
    const B = dr.top, T = wide.length ? Math.min(...wide.map((r) => r.top)) : B - 380, H = B - T;
    if (H < 150) return;
    const topEnd = T + H * 0.24, botStart = B - H * 0.08;
    (dash.parentElement || document.body).querySelectorAll('*').forEach((e) => {
      if (e.hasAttribute('data-ntd-scn') || dash.contains(e) || ours(e) || e instanceof SVGElement) return;
      const r = e.getBoundingClientRect();
      if (r.width < 180 || r.height < 8 || r.height > 150 || r.bottom > B + 4 || r.top < T - 6) return;
      const mid = r.top + r.height / 2;
      if (!(mid < topEnd || mid > botStart)) return;
      if (e.tagName === 'IMG' || getComputedStyle(e).backgroundImage.includes('url(')) e.setAttribute('data-ntd-scn', '');
    });
  }

  // A big bright overlay that fades in over the track (the white wash between races) starts out transparent,
  // so it is not caught when it is created. Check what is on top of the track many times a second instead.
  function flashGuard() {
    if (!active) return;
    const dash = document.querySelector('.dash');
    if (!dash) return;
    const dr = dash.getBoundingClientRect();
    if (dr.width < 300 || dr.top < 120) return;
    for (const [fx, fy] of [[0.5, 120], [0.28, 190], [0.72, 150]]) {
      const x = dr.left + dr.width * fx, y = dr.top - fy;
      if (y < 2) continue;
      for (const e of document.elementsFromPoint(x, y).slice(0, 8)) {
        if (ours(e) || e === document.documentElement || e === document.body || e.hasAttribute('data-ntd-flash')) continue;
        const cs = getComputedStyle(e);
        const c = parse(cs.backgroundColor);
        if (!c || c.a < 0.55 || !neutral(c) || lum(c) < 0.8 || parseFloat(cs.opacity) < 0.05) continue;
        const r = e.getBoundingClientRect();
        if (r.width >= dr.width * 0.5 && r.height >= 80) e.setAttribute('data-ntd-flash', '');
      }
    }
  }

  function nitroTick() {
    if (!active) return;
    updateNitroState();
    if (nitroEl && nitroEl.isConnected && nitroBox && nitroBox.isConnected && nitroLabel && nitroLabel.isConnected) return;
    const now = Date.now();
    if (now - lastNitro < 1200) return;
    lastNitro = now;
    const copy = document.querySelector('.dash-copy');
    if (!copy) return;
    const root = document.querySelector('.dash') || (copy.parentElement && copy.parentElement.parentElement);
    if (!root) return;
    const rr = root.getBoundingClientRect();
    if (rr.width < 300) return;
    if (!(nitroEl && nitroEl.isConnected)) {      // the bottle: a small picture in the top-right of the dashboard
      let best = null, bestA = 0;
      root.querySelectorAll('*').forEach((e) => {
        if (ours(e) || copy.contains(e) || e.contains(copy)) return;
        const r = e.getBoundingClientRect();
        if (r.width < 20 || r.height < 20 || r.width > 170 || r.height > 170) return;
        if (r.left + r.width / 2 < rr.left + rr.width * 0.72 || r.top + r.height / 2 > rr.top + rr.height * 0.55) return;
        const tag = e.tagName.toLowerCase();
        let ok = tag === 'img' || tag === 'canvas' || tag === 'svg';
        if (!ok) { const bi = getComputedStyle(e).backgroundImage; ok = !!bi && bi.includes('url('); }
        if (!ok) return;
        const area = r.width * r.height;
        if (area > bestA) { best = e; bestA = area; }
      });
      if (best) { best.setAttribute('data-ntd-nitro', ''); nitroEl = best; }
    }
    if (!(nitroBox && nitroBox.isConnected && nitroLabel && nitroLabel.isConnected)) {    // the number + the NITRO label
      const tw = document.createTreeWalker(root, NodeFilter.SHOW_TEXT);
      let n, label = null;
      while ((n = tw.nextNode())) {
        if (n.nodeValue.length < 14 && n.nodeValue.trim().toUpperCase() === 'NITRO' && !copy.contains(n)) { label = n.parentElement; break; }
      }
      if (label) {
        let box = label;
        for (let e = label.parentElement, i = 0; e && e !== root && i < 3; e = e.parentElement, i++) {
          if (/^\d+$/.test(e.textContent.replace(label.textContent, '').replace(/\s+/g, ''))) { box = e; break; }
        }
        box.setAttribute('data-ntd-nitrotxt', '');
        nitroBox = box; nitroLabel = label; nitroSeen = true;
        // react the moment the number changes
        if (nitroWatch) nitroWatch.disconnect();
        nitroWatch = new MutationObserver(updateNitroState);
        nitroWatch.observe(box, { childList: true, characterData: true, subtree: true });
      }
    }
    updateNitroState();
  }

  /* ------------------------------------------------------------------ *
   *  5b. v8: CHRISTMAS EXTRAS (snow + string lights on the track)
   * ------------------------------------------------------------------ */
  const LIGHT_COLORS = ['#ff4d5e', '#3fd47a', '#ffc94d', '#5aa8ff', '#ff8fd0'];
  function buildLights() {
    const el = document.createElement('div');
    el.className = 'ntd-lights ntd-xtra';
    const swoops = 9, sag = 15, y0 = 3, per = 4;
    let path = `M0 ${y0}`;
    const bulbs = [];
    for (let s = 0; s < swoops; s++) {
      const x0 = (s / swoops) * 1000, x1 = ((s + 1) / swoops) * 1000;
      path += ` Q${(x0 + x1) / 2} ${y0 + 2 * sag} ${x1} ${y0}`;
      for (let b = 1; b <= per; b++) { const t = b / (per + 1); bulbs.push({ x: (x0 + (x1 - x0) * t) / 10, y: y0 + 4 * sag * t * (1 - t) }); }
    }
    el.innerHTML = `<svg viewBox="0 0 1000 44" preserveAspectRatio="none"><path d="${path}" fill="none" stroke="#1d2638" stroke-width="2" vector-effect="non-scaling-stroke"/></svg>` +
      bulbs.map((p, i) => `<i style="left:${p.x.toFixed(2)}%;top:${(p.y + 1).toFixed(1)}px;--c:${LIGHT_COLORS[i % LIGHT_COLORS.length]};` +
        `--t:${(1.4 + Math.random() * 1.8).toFixed(2)}s;--d:${(-Math.random() * 3).toFixed(2)}s"></i>`).join('');
    return el;
  }
  // v15: site background. Reads the page's own background (with ours switched off for a moment), keeps its picture,
  // and swaps the gray for the theme's dark color. Pages with a light background (the logged-out home page) are left alone.
  let siteKey = null;
  // v17.2: the page background is remembered, and put back the moment a page starts (before Nitro Type's gray shows)
  const KEY_SITE = 'nt-dark-site';
  function saveSite(o) { const t = JSON.stringify(o); try { if (localStorage.getItem(KEY_SITE) !== t) localStorage.setItem(KEY_SITE, t); } catch (e) {} }
  function restoreSite() {
    const de = document.documentElement;
    if (!themeOn || !SUPPORTED || de.hasAttribute('data-ntd-site')) return;
    let o = null; try { o = JSON.parse(localStorage.getItem(KEY_SITE) || 'null'); } catch (e) {}
    if (!o || typeof o !== 'object') return;
    if (o.base) { de.setAttribute('data-ntd-site', 'base'); return; }
    const set = (k, v) => de.style.setProperty(k, v);
    set('--ntd-sbg', o.bg); set('--ntd-spos', o.pos); set('--ntd-ssz', o.sz); set('--ntd-srep', o.rep); set('--ntd-satt', o.att); set('--ntd-sh', o.sh);
    de.setAttribute('data-ntd-site', 'img');
  }
  let siteCheap = '', siteReadAt = 0;
  function siteTick(force) {
    const de = document.documentElement, b = document.body;
    if (!b) return;
    if (!themeOn || !SUPPORTED) {
      if (de.hasAttribute('data-ntd-site')) { de.removeAttribute('data-ntd-site'); siteKey = null; }
      return;
    }
    // 1.0.4: reading the page's own background means switching ours off for a moment, which restyles the whole page
    // (a small stutter on slower computers). So it is only read again when something that could change it has
    // changed: the page, the classes or attributes Nitro Type and Mod Suite set, the style sheets (and every 20 s anyway).
    // In the first seconds of a page, while it is still loading, it is checked as often as before.
    let cheap = location.pathname + '|' + b.className + '|' + (b.getAttribute('style') || '') + '|' + document.styleSheets.length + '|' + de.className.replace(CLS, '');
    for (const a of de.attributes) if (!/^(data-ntd|style$|class$)/.test(a.name)) cheap += '|' + a.name + '=' + a.value;
    const now = Date.now();
    if (force !== true && cheap === siteCheap && performance.now() > 8000 && now - siteReadAt < 20000) return;
    siteCheap = cheap; siteReadAt = now;
    const had = de.getAttribute('data-ntd-site');
    if (had) de.removeAttribute('data-ntd-site');
    const cs = getComputedStyle(b);
    const bi = cs.backgroundImage, bc = cs.backgroundColor;
    const pos = cs.backgroundPosition, size = cs.backgroundSize, rep = cs.backgroundRepeat, att = cs.backgroundAttachment;
    if (had) de.setAttribute('data-ntd-site', had);
    const key = bi + '|' + bc + '|' + pos;
    if (key === siteKey) return;
    siteKey = key;
    // split a computed list at its top-level commas
    const split = (v) => { const out = []; let d = 0, cur = ''; for (const ch of v) { if (ch === '(') d++; if (ch === ')') d--; if (ch === ',' && !d) { out.push(cur.trim()); cur = ''; } else cur += ch; } out.push(cur.trim()); return out; };
    const layers = split(bi);
    const idx = layers.findIndex((l) => /^url\(/.test(l));
    const m = bc.match(/[\d.]+/g) || [];
    const lum = m.length >= 3 ? (0.2126 * m[0] + 0.7152 * m[1] + 0.0722 * m[2]) / 255 : 1;
    const alpha = m.length >= 4 ? +m[3] : 1;
    const darkPage = idx >= 0 || (alpha > 0.5 && lum < 0.35);
    if (!darkPage) { de.removeAttribute('data-ntd-site'); return; }
    if (idx < 0) { de.setAttribute('data-ntd-site', 'base'); saveSite({ base: 1 }); return; }
    if (!had) de.setAttribute('data-ntd-site', 'base');       // the color right away; the picture once it is measured
    const pick = (v) => { const a = split(v); return a[idx] || a[0]; };
    const url = (layers[idx].match(/^url\("?(.*?)"?\)$/) || [])[1];
    const p0 = pick(pos), s0 = pick(size), r0 = pick(rep), a0 = pick(att);
    const done = (h) => {
      if (siteKey !== key) return;
      const topAnchored = /(^|\s)(0%|0px|top)$/.test(p0) || p0.split(' ')[1] === '0%';
      const set = (k, v) => de.style.setProperty(k, v);
      set('--ntd-sbg', layers[idx]); set('--ntd-spos', p0); set('--ntd-ssz', s0); set('--ntd-srep', r0); set('--ntd-satt', a0);
      const sh = (h && topAnchored && /^auto( auto)?$/.test(s0)) ? h + 'px' : '0px';
      set('--ntd-sh', sh);
      de.setAttribute('data-ntd-site', 'img');
      saveSite({ bg: layers[idx], pos: p0, sz: s0, rep: r0, att: a0, sh });
    };
    if (!url) return done(0);
    const img = new Image();
    img.onload = () => done(img.naturalHeight);
    img.onerror = () => done(0);
    img.src = url;
  }

  function extrasTick() {
    const track = active ? document.querySelector('.racev3-track') : null;
    // the Winter Night track has its lights built in; the overlay is for Nitro Type's own tracks
    const want = lightsOn && !!track && !(tracksHere() && trackMode === 'winter');
    const lt = track && track.querySelector(':scope > .ntd-lights');
    if (want && !lt) track.appendChild(buildLights());
    else if (!want && lt) lt.remove();
    document.querySelectorAll('.racev3-track > canvas.ntd-snow').forEach((c) => c.remove());   // v8 leftovers
  }

  // v12.2: the two fade layers follow the main box on the page (race, loading screen or results)
  let fadeBlur = null, fadeKey = '', fadeAt = 0;
  const boxRect = (e) => { if (!e) return null; const r = e.getBoundingClientRect(); return r.width >= 400 && r.height >= 200 ? r : null; };
  function fadeBox() {
    const rc = document.querySelector('#raceContainer');
    if (boxRect(rc)) return rc;
    const main = document.querySelector('main.structure-content, .structure-content');
    if (!main) return null;
    let best = null, area = 0;
    main.querySelectorAll(':scope > *, :scope > * > *, :scope > * > * > *').forEach((e) => {
      const r = boxRect(e);
      if (r && r.width < innerWidth - 40 && r.width * r.height > area) { best = e; area = r.width * r.height; }
    });
    return best;
  }
  function fadeFrame(now) {
    requestAnimationFrame(fadeFrame);
    if (now - fadeAt < 40) return;
    fadeAt = now;
    stickerTick();
    if (now - (fadeFrame.sz || 0) > 400) { fadeFrame.sz = now; sizeTick(); }
    const body = document.body;
    if (!body) return;
    const box = active && +blend > 0 ? fadeBox() : null;
    if (!fadeBlur) { fadeBlur = document.createElement('div'); fadeBlur.className = 'ntd-fade-blur ntd-xtra'; }
    if (fadeBlur.parentNode !== body) body.insertBefore(fadeBlur, body.firstChild);
    fadeBlur.classList.toggle('u-on', !!box);
    if (!box) return;
    const r = box.getBoundingClientRect();
    let ox = scrollX, oy = scrollY;
    if (getComputedStyle(body).position !== 'static') { const bb = body.getBoundingClientRect(); ox = -bb.left; oy = -bb.top; }
    const fx = Math.round(24 + +blend * 36), fe = Math.round(4 + +blend * 4);
    // the soft-focus strip starts a little inside the box (under the feathered edge) and fades out past it.
    // 1.0.4: it stops at the window's sides (on a narrow window it used to stick out and add a sideways scrollbar)
    const vx0 = Math.max(0, r.left - fx), vx1 = Math.min(document.documentElement.clientWidth, r.right + fx);
    const y0 = Math.round(r.top + oy) - fx, y = Math.max(0, y0);
    const x = Math.round(vx0 + ox), w = Math.max(0, Math.round(vx1 - vx0)), h = Math.round(r.height) + 2 * fx - (y - y0);
    const key = [x, y, w, h, fe].join();
    if (key === fadeKey) return;
    fadeKey = key;
    Object.assign(fadeBlur.style, { left: x + 'px', top: y + 'px', width: w + 'px', height: h + 'px' });
    if (!fadeBlur.classList.contains('u-ready')) requestAnimationFrame(() => fadeBlur.classList.add('u-ready'));
  }

  // v12.2: the sticker picker never grows up into the header buttons
  function stickerTick() {
    const pc = document.querySelector('.raceChat-picker.is-toggled .raceChat-pickerContainer');
    if (!pc) return;
    const hdr = document.querySelector('.race-header-controls');
    if (!hdr) return;
    pc.style.removeProperty('max-height');
    const top = hdr.getBoundingClientRect().bottom + 8, r = pc.getBoundingClientRect(), h = pc.offsetHeight;
    if (!h) return;
    const sc = Math.max(0.6, Math.min(1, (r.bottom - top) / h));
    const want = sc > 0.995 ? '' : `scale(${sc.toFixed(3)})`;
    if (pc.style.transform !== want) { pc.style.transformOrigin = 'bottom right'; pc.style.transform = want; }
  }

  // v14: Race size. Works out how far the race can grow: as wide as the screen allows (keeping the corners free
  // for the Configure and Theme buttons) and, in 'fit', no taller than the screen.
  let zoomNow = 1;
  function sizeTick() {
    statsTag();          // the stats are measured below: they must already have their column layout
    const de = document.documentElement;
    const main = document.querySelector('main.structure-content');
    const rc = document.querySelector('#raceContainer');
    const wideScreen = !!rc && document.body.classList.contains('fullscreen');   // Nitro Type's own Widescreen: it sizes itself
    if (!active || sizeMode === 'normal' || !CAN_ZOOM || !main || !rc || wideScreen) {
      if (de.hasAttribute('data-ntd-size')) { de.removeAttribute('data-ntd-size'); de.style.removeProperty('--ntd-zoom'); zoomNow = 1; }
      if (active && wideScreen) noteWidescreen();
      return;
    }
    const W = de.clientWidth, H = window.innerHeight;
    narrowTick();
    const r = rc.getBoundingClientRect();
    if (r.width < 200) return;
    const raceTop = r.top + window.scrollY;
    // everything under the race (Mod Suite's stats, notes, chips) keeps its size; the race gets what's left
    let bottom = r.bottom;
    for (const el of main.querySelectorAll(':scope > div > *, :scope > *')) {
      if (el === rc || el.contains(rc) || !el.offsetParent) continue;
      const b = el.getBoundingClientRect();
      if (b.height > 2 && b.top >= r.bottom - 4) bottom = Math.max(bottom, b.bottom);
    }
    const under = bottom - r.bottom;                         // height of the stats + gap
    const zw = (W - 2 * Math.max(36, W * 0.025)) / 1024;
    const zFor = (c) => (H - raceTop - under - 6 - c) / 620;
    // 1.0.4: 'wide' fills the width but is never wider than the window (it used to stay at full size on small windows)
    let z = sizeMode === 'wide' ? Math.max(0.66, Math.min(1.8, zw)) : Math.max(0.66, Math.min(1.8, zw, zFor(0)));
    // on narrow windows the stats reach under the Configure / Theme corner buttons: end the stats above them.
    // 1.0.5: only when they would really reach a button, worked out from where they would sit at the new size
    // (centered; as wide as the race, at least 1000px, or the long row's width), so it can't flip back and forth
    let corner = 0;
    const st = document.querySelector('.nt-stats-root');
    if (sizeMode !== 'wide' && st && st.offsetParent) {
      let sw = 1024 * z;
      if (st.hasAttribute('data-ntd-stats')) {
        const longRow = de.hasAttribute('data-ntd-dcdone') && !de.hasAttribute('data-ntd-snarrow');
        const sf = Math.max(1, Math.min(z, parseFloat(de.style.getPropertyValue('--ntd-sfmax')) || 1.1));
        sw = Math.min(W - 24, Math.max(sw, longRow ? 1210 + (sf - 1) * 1600 : 1000));
      }
      const sl = (W - sw) / 2, sr = sl + sw;
      for (const b of [btn, document.querySelector('.ntcfg-open-btn')]) {
        if (!b) continue;
        const br = b.getBoundingClientRect();
        if (br.width && sl < br.right + 8 && br.left - 8 < sr) corner = Math.max(corner, Math.min(60, H - br.top + 4));
      }
      if (corner) z = Math.max(0.66, Math.min(z, zFor(corner)));
    }
    // 1.0.4: with nothing under the race (no Mod Suite stats), the dashboard reaches the bottom corners, where the Theme
    // button (and Mod Suite's Configure) sit. The race then stays clear of them: a little narrower or a little shorter.
    if (sizeMode !== 'wide' && under < 8 && !corner) {
      let room = 0, btop = H;
      const cfg = document.querySelector('.ntcfg-open-btn');
      if (btn) { const b = btn.getBoundingClientRect(); if (b.width) { room = Math.max(room, W - b.left + 12); btop = Math.min(btop, b.top); } }
      if (cfg) { const b = cfg.getBoundingClientRect(); if (b.width) { room = Math.max(room, b.right + 12); btop = Math.min(btop, b.top); } }
      if (room && (W - 1024 * z) / 2 < room) z = Math.max(0.66, Math.min(z, Math.max((btop - 8 - raceTop) / 620, (W - 2 * room) / 1024)));
    }
    z = Math.floor(z * 200) / 200;
    // v17.2: the race only changes size for a size that has held steady for a moment, with the track itself on
    // screen. While the page is loading (the loading screen, the stats filling in, "Loading goal...") the race
    // keeps the size it opened at, so nothing moves. Resizing the window or picking a new Size applies at once.
    const now = Date.now();
    const statsIn = !!document.querySelector('.nt-stats-root .nt-stats-metric');
    const forced = now < sizeForceUntil || !de.hasAttribute('data-ntd-size');
    const same = Math.abs(z - zoomNow) < 0.004 || (!forced && z > zoomNow && z < zoomNow + 0.015);   // grow only for a real gain
    // 1.0.4: the size is remembered with or without Mod Suite's stats (once the page has settled), so the next race
    // opens at the right size instead of growing a few seconds in
    const settled = raceReady() && (statsIn || now > sizeHoldUntil);
    if (same) { sizeCand = null; if (settled) saveLayout(statsIn); return; }
    if (!forced) {
      if (!raceReady()) { sizeCand = null; return; }
      if (!statsIn && layStats && now < sizeHoldUntil - 5000) { sizeCand = null; return; }   // give Mod Suite's stats a few seconds to arrive
      if (!sizeCand || Math.abs(sizeCand.z - z) > 0.006) { sizeCand = { z, t: now }; return; }
      if (now - sizeCand.t < 1500) return;
    }
    sizeCand = null;
    zoomNow = z;
    de.setAttribute('data-ntd-size', sizeMode);
    de.style.setProperty('--ntd-zoom', String(zoomNow));
    narrowTick();
    if (settled) saveLayout(statsIn);
  }
  // the race itself is on screen (not the loading screen); pages without the usual track count as ready
  function raceReady() {
    const tr = document.querySelector('#raceContainer .racev3-track');
    if (!tr) return true;
    const cv = tr.querySelector('canvas');
    return !!cv && cv.offsetHeight > 50;
  }

  // v11: the settings panel stays off the track. If there is room beside the race it fits in that space;
  // otherwise it is kept short enough to sit below the track (it scrolls if needed).
  // 1.0.1: the menu keeps one size everywhere (set in its styles); nothing here depends on the race or its size
  function placePanel() {}

  /* ------------------------------------------------------------------ *
   *  6. SETTINGS UI + STATE
   * ------------------------------------------------------------------ */
  const read = (k, d) => { try { const v = localStorage.getItem(k); return v === null ? d : v; } catch (e) { return d; } };
  const write = (k, v) => { try { localStorage.setItem(k, v); } catch (e) {} };

  accentK = resolveAccent(read(KEY_ACCENT, DEFAULT_ACCENT)).k;
  // v9: timed changes only (every 5 / 10 / 30 min). Older saved choices ('races', 'minutes') become every 10 min.
  const ROTATES = ['off', '5', '10', '30'];
  let rotateMode = read(KEY_ROTATE, 'off');
  if (rotateMode === 'races' || rotateMode === 'minutes') { rotateMode = '10'; write(KEY_ROTATE, '10'); }
  if (!ROTATES.includes(rotateMode)) rotateMode = 'off';
  let raceCount = parseInt(read(KEY_ROT_RACES, '0'), 10) || 0;
  let lastChange = parseInt(read(KEY_ROT_TIME, '0'), 10) || Date.now();
  const bgK = 'keep';   // the theme's own background is always kept
  flat = false;
  let ui = null, btn = null, panel = null;
  let lastPath = location.pathname;
  // v8 settings
  let skip = new Set();
  try { skip = new Set((JSON.parse(read(KEY_SKIP, '[]')) || []).filter((k) => ACCENTS.some((a) => a.k === k))); } catch (e) {}
  if (skip.size >= ACCENTS.length) skip.clear();
  const BLENDS = ['0', '0.7', '1'];   // 1.0.6: Off, Soft, Strong (the old Soft, 0.4, now shows as Soft = the default 0.7)
  let sizeMode = SIZES.includes(read(KEY_SIZE, 'fit')) ? read(KEY_SIZE, 'fit') : 'fit';
  // v15.1: Daily Challenges can hide themselves once every one is done, until the new ones arrive (9 pm Pacific)
  const KEY_DC = 'nt-dark-dc';
  let dcMode = read(KEY_DC, 'hide') === 'show' ? 'show' : 'hide';
  let dcDoneAt = parseInt(read('nt-dark-dcat', '0'), 10) || 0;   // v17.1: remembered across races (the page reloads)
  // v17.1: smooth race-to-race. "Race again" reloads the whole page, and the race used to be resized several times
  // while the page filled in (track, then stats, then the challenges stepping aside). Now the size the race settled
  // at last time, in this same window, is put back before the page draws, and it is held until the page has settled.
  const KEY_LAYOUT = 'nt-dark-layout';
  let sizeHoldUntil = 0, sizeForceUntil = 0, sizeCand = null;
  let layStats = true;           // 1.0.4: whether Mod Suite's stats were under the race last time (wait for them if so)
  const readLayout = () => { let lay = null; try { lay = JSON.parse(read(KEY_LAYOUT, 'null')); } catch (e) {} return lay && typeof lay === 'object' ? lay : null; };
  function restoreLayout() {
    const de = document.documentElement;
    if (dcMode === 'hide' && dcDoneAt && dcDoneAt >= lastReset(Date.now())) de.setAttribute('data-ntd-dcdone', '');
    const lay = readLayout();
    layStats = !(lay && lay.s === false);
    if (sizeMode === 'normal' || !CAN_ZOOM) return;
    const fits = lay && lay.w === window.innerWidth && lay.h === window.innerHeight && lay.m === sizeMode && lay.z > 0.5 && lay.z <= 1.8;
    // nothing saved for this window yet: open at a close estimate (one small correction later, instead of a big jump)
    zoomNow = fits ? lay.z : Math.floor(sizeGuess(sizeMode, window.innerWidth, window.innerHeight, layStats) * 200) / 200;
    de.setAttribute('data-ntd-size', sizeMode);
    de.style.setProperty('--ntd-zoom', String(zoomNow));
    narrowTick();
  }
  // v16.1 / v17.1: on a narrow window the "all done" layout keeps two equal columns instead of one long row.
  // 1.0.5: worked out from the window's width alone (it used to be the race's size, so with Mod Suite's stats under
  // the race the long row almost never showed). It never depends on the race size, so it can't flip back and forth.
  function narrowTick() {
    const de = document.documentElement;
    // 1.0.4: a window narrower than the stats need (1000px): they shrink evenly to fit, with a little room at the sides
    const sz = Math.min(1, (de.clientWidth - 24) / 1000);
    const szv = sz > 0.3 && sz < 0.995 ? sz.toFixed(3) : '';
    if (de.style.getPropertyValue('--ntd-szoom') !== szv) { if (szv) de.style.setProperty('--ntd-szoom', szv); else de.style.removeProperty('--ntd-szoom'); }
    const avail = de.clientWidth - 24;          // the long row needs 1210px (1.0.6), with a little room at the window's sides
    const narrow = avail < 1210;
    if (narrow !== de.hasAttribute('data-ntd-snarrow')) { if (narrow) de.setAttribute('data-ntd-snarrow', ''); else de.removeAttribute('data-ntd-snarrow'); }
    const cap = narrow ? 1.1 : Math.min(1.1, 1 + (avail - 1210) / 1600);
    const capv = cap < 1.099 ? cap.toFixed(3) : '';
    if (de.style.getPropertyValue('--ntd-sfmax') !== capv) { if (capv) de.style.setProperty('--ntd-sfmax', capv); else de.style.removeProperty('--ntd-sfmax'); }
  }
  // v1.0.3: some Mod Suite versions don't mark their stats panel with data-ntcfg-stats-panel. Nightshift marks it
  // itself (data-ntd-stats), and only when every part the column layout places is there and recognized; a panel it
  // doesn't recognize keeps Mod Suite's own layout instead of a half-applied one.
  function statsTag() {
    const STATS_PARTS = ['.nt-stats-left-section', '.nt-stats-right-section', '.nt-stats-info',
      '.nt-stats-metric-last-speed', '.nt-stats-metric-avg-speed'];
    const STATS_KNOWN = ['nt-stats-metric-last-speed', 'nt-stats-metric-avg-speed', 'nt-stats-metric-last-accuracy',
      'nt-stats-metric-last-time', 'nt-stats-metric-last-place', 'nt-stats-metric-avg-accuracy', 'nt-stats-metric-avg-time',
      'nt-stats-metric-session-races', 'nt-race-goal-metric', 'nt-stats-metric-total-races', 'nt-stats-metric-team-races',
      'nt-stats-metric-playtime', 'nt-stats-metric-rta', 'nt-stats-metric-season-xp'];
    for (const st of document.querySelectorAll('.nt-stats-root')) {
      const ok = STATS_PARTS.every((s) => st.querySelector(s)) &&
        [...st.querySelectorAll('.nt-stats-metric:not([hidden])')].every((m) => STATS_KNOWN.some((c) => m.classList.contains(c)));
      if (ok !== st.hasAttribute('data-ntd-stats')) { if (ok) st.setAttribute('data-ntd-stats', ''); else st.removeAttribute('data-ntd-stats'); }
    }
  }
  // only a fully built page counts: with Mod Suite's stats in, or (without Mod Suite) once the page has settled
  function saveLayout(stats) {
    const lay = { w: window.innerWidth, h: window.innerHeight, m: sizeMode, z: zoomNow, s: !!stats };
    const txt = JSON.stringify(lay);
    if (read(KEY_LAYOUT, '') !== txt) write(KEY_LAYOUT, txt);
    wsNoted = false;
  }
  // 1.0.4: Nitro Type's Widescreen is on: remembered, so the next race doesn't draw the track extra sharp for nothing
  let wsNoted = false;
  function noteWidescreen() {
    if (wsNoted) return;
    wsNoted = true;
    const lay = readLayout();
    if (!(lay && lay.fs)) write(KEY_LAYOUT, JSON.stringify(Object.assign({}, lay || {}, { fs: 1 })));
  }
  let blend = BLENDS.includes(read(KEY_BLEND, '0.7')) ? read(KEY_BLEND, '0.7') : '0.7';
  let trackChanged = false;      // a track setting changed: say it starts with the next race
  let editing = false, warnUntil = 0;

  function applyAttrs() {
    const de = document.documentElement;
    if (active) de.setAttribute('data-ntd-bgmode', bgK); else de.removeAttribute('data-ntd-bgmode');
    if (active) de.setAttribute('data-ntd-mode', 'dark'); else de.removeAttribute('data-ntd-mode');
    if (active && +blend > 0) de.setAttribute('data-ntd-blend', ''); else de.removeAttribute('data-ntd-blend');
    de.style.setProperty('--ntd-blend', blend);
    de.style.setProperty('--ntd-fx', Math.round(24 + +blend * 36) + 'px');   // soft-focus strip outside the box (fadeFrame uses the same)
    de.style.setProperty('--ntd-fe', Math.round(4 + +blend * 4) + 'px');     // thin feather on the sides (nametags stay whole)
    de.style.setProperty('--ntd-fe2', Math.round(4 + +blend * 3) + 'px');    // thin feather top and bottom (the buttons keep their snow strip)
    de.style.setProperty('--ntd-fb', Math.round((30 + +blend * 90) * 0.4) + 'px');   // room kept under the race
    const sp = resolveAccent(accentK);
    de.style.setProperty('--ntd-swatch', swatchCss(sp));     // v9: the menu uses the current gradient itself
    de.style.setProperty('--ntd-h', String(sp.h));
    de.style.setProperty('--ntd-as', sp.s + '%');
    de.style.setProperty('--ntd-al', sp.l + '%');
    de.style.setProperty('--ntd-psat', Math.max(16, Math.min(44, Math.round(sp.s * 0.58))) + '%');
    if (sp.h2 != null) {
      de.style.setProperty('--ntd-accent2', `hsl(${sp.h2} ${sp.s2}% ${sp.l2}%)`);
      de.style.setProperty('--ntd-cur-bg', 'linear-gradient(135deg, var(--ntd-accent), var(--ntd-accent2))');
      de.setAttribute('data-ntd-grad', '');
      gradSpec = sp; gradKey = sp.k;
      paintGradient(true);
    } else {
      ['--ntd-accent2', '--ntd-cur-bg'].forEach((v) => de.style.removeProperty(v));
      de.removeAttribute('data-ntd-grad');
      if (gradSpec) { gradSpec = null; clearGradient(); }
    }
    const redish = (h) => h >= 288 || h <= 75;       // accents close to red: mistakes switch to the inverted look
    const ge = gradEnds(sp);
    if ([ge[0], lerpHue(ge[0], ge[1], 0.5), ge[1]].some(redish)) de.setAttribute('data-ntd-errinv', ''); else de.removeAttribute('data-ntd-errinv');
    applyNitro(sp);
    if (panel) {
      panel.querySelectorAll('[data-g="accent"] button').forEach((b) => {
        b.classList.toggle('u-on', b.dataset.v === accentK);
        b.classList.toggle('u-skip', skip.has(b.dataset.v));
      });
      panel.querySelectorAll('[data-g="rotate"] button').forEach((b) => b.classList.toggle('u-on', b.dataset.v === rotateMode));
      panel.querySelectorAll('[data-g="blend"] button').forEach((b) => b.classList.toggle('u-on', b.dataset.v === blend));
      panel.querySelectorAll('[data-g="size"] button').forEach((b) => b.classList.toggle('u-on', b.dataset.v === sizeMode));
      panel.querySelectorAll('[data-g="dc"] button').forEach((b) => b.classList.toggle('u-on', b.dataset.v === dcMode));
      panel.querySelectorAll('[data-g="xtra"] button').forEach((b) => b.classList.toggle('u-on', b.dataset.v === 'snow' ? snowfallOn : lightsOn));
      const mb = panel.querySelector('#ntd-mode'); if (mb) mb.setAttribute('aria-pressed', String(themeOn));
      const pl = panel.querySelector('#ntd-powerlab'); if (pl) pl.textContent = themeOn ? 'Nightshift on' : 'Nightshift off';
      panel.classList.toggle('u-off', !themeOn || !SUPPORTED);
      panel.querySelectorAll('[data-g="track"] button').forEach((b) => b.classList.toggle('u-on', b.dataset.v === trackMode));
      panel.classList.toggle('u-editing', editing);
      const sb = panel.querySelector('#ntd-skipbtn');
      if (sb) { sb.textContent = editing ? 'Done' : 'Choose'; sb.classList.toggle('u-on', editing); }
      const hn = panel.querySelector('#ntd-heroname'); if (hn) hn.textContent = !SUPPORTED ? 'Update your browser' : themeOn ? sp.n : 'Theme off';
      const sn = panel.querySelector('#ntd-skipnote');
      if (sn) {
        const warn = Date.now() < warnUntil;
        sn.classList.toggle('u-warn', warn);
        const n = skip.size;
        sn.textContent = warn ? 'Keep at least one color.' : editing ? 'Tap colors to skip them' : n ? `${n} skipped` : 'None skipped';
      }
      const note = panel.querySelector('#ntd-rotnote'); if (note) note.textContent = rotateNote();
    }
    extrasTick();
    siteKey = null; siteTick(true);
  }

  // v17: the menu is on every Nitro Type page; race-only rows hide away from the race
  function showUi() {
    if (!ui) return;
    const on = isRace() ? hasRace() : window.top === window;
    ui.style.display = on ? '' : 'none';
    if (panel) panel.classList.toggle('u-site', !isRace());
  }
  function sync() {
    const next = SUPPORTED && themeOn && isRace();      // v17.3: off = nothing on any page changes (the menu stays, to turn it back on)
    const was = active;
    if (next && !was) { sizeHoldUntil = Date.now() + 9000; restoreLayout(); }
    active = next;
    document.documentElement.classList.toggle(CLS, next);
    applyAttrs();
    showUi();
    if (active && !was) {
      rescan();
      setTimeout(rescan, 1200);
      setTimeout(rescan, 4000);
    }
  }

  function saveRotation() { write(KEY_ROT_RACES, String(raceCount)); write(KEY_ROT_TIME, String(lastChange)); }
  function setAccent(k) {            // picking a color yourself restarts the automatic-change count
    accentK = resolveAccent(k).k; write(KEY_ACCENT, accentK);
    raceCount = 0; lastChange = Date.now(); saveRotation();
    applyAttrs();
  }
  function setRotate(mode) {
    rotateMode = mode; write(KEY_ROTATE, mode);
    raceCount = 0; lastChange = Date.now(); saveRotation();
    applyAttrs();
  }
  // v8: skip / unskip a color for the automatic change (at least one must stay in)
  function toggleSkip(k) {
    if (skip.has(k)) skip.delete(k);
    else if (ACCENTS.length - skip.size > 1) skip.add(k);
    else { warnUntil = Date.now() + 2500; setTimeout(applyAttrs, 2600); }
    write(KEY_SKIP, JSON.stringify([...skip]));
    applyAttrs();
  }
  function setDc(v) { dcMode = v === 'show' ? 'show' : 'hide'; write(KEY_DC, dcMode); applyAttrs(); dcTick(); }
  // the most recent 9:00 pm in Pacific time (when Nitro Type hands out new daily challenges)
  function lastReset(now) {
    try {
      const parts = new Intl.DateTimeFormat('en-US', { timeZone: 'America/Los_Angeles', hourCycle: 'h23', hour: 'numeric', minute: 'numeric', second: 'numeric' })
        .formatToParts(new Date(now)).reduce((o, x) => (o[x.type] = +x.value, o), {});
      const sinceMidnight = (parts.hour * 3600 + parts.minute * 60 + parts.second) * 1000;
      const since9 = parts.hour >= 21 ? sinceMidnight - 21 * 3600000 : sinceMidnight + 3 * 3600000;
      return now - since9;
    } catch (e) { return now - 86400000; }
  }
  // All challenges finished -> hide them (and switch the stats to the compact look) until the next 9 pm Pacific.
  // If the page has been open since before 9 pm, they show again even if the page has not loaded the new ones yet.
  function dcTick() {
    const de = document.documentElement;
    const items = [...document.querySelectorAll('.nt-stats-root .daily-challenge-progress')];
    const now = Date.now();
    if (items.length) {          // v17.1: before the challenges load, the remembered state stays (no flash)
      const all = items.every((e) => e.classList.contains('is-complete'));
      const was = dcDoneAt;
      if (all) { if (!dcDoneAt || dcDoneAt < lastReset(now)) dcDoneAt = now; } else dcDoneAt = 0;
      if (dcDoneAt !== was) write('nt-dark-dcat', String(dcDoneAt));
      const hide = active && dcMode === 'hide' && all && dcDoneAt >= lastReset(now);
      if (hide !== de.hasAttribute('data-ntd-dcdone')) {
        if (Date.now() > sizeHoldUntil) de.setAttribute('data-ntd-dclive', '');   // only a change you can watch fades in
        if (hide) de.setAttribute('data-ntd-dcdone', ''); else de.removeAttribute('data-ntd-dcdone');
      }
    } else if (!active || dcMode !== 'hide') de.removeAttribute('data-ntd-dcdone');
    // v17.1: goal progress (e.g. 75/200) for the thin bar under Goal
    const goal = document.querySelector('.nt-stats-root .nt-race-goal-metric');
    if (goal) {
      const m = (goal.textContent || '').match(/([\d,]+)\s*\/\s*([\d,]+)/);
      const fr = m ? Math.min(1, parseInt(m[1].replace(/,/g, ''), 10) / Math.max(1, parseInt(m[2].replace(/,/g, ''), 10))) : NaN;
      const v = Number.isFinite(fr) ? fr.toFixed(3) : '';
      if (goal.getAttribute('data-ntd-goal') !== v) {
        if (v) { goal.setAttribute('data-ntd-goal', v); goal.style.setProperty('--ntd-goal', v); goal.toggleAttribute('data-ntd-goaldone', fr >= 1); }
        else { goal.removeAttribute('data-ntd-goal'); goal.removeAttribute('data-ntd-goaldone'); }
      }
    }
    narrowTick();
    // v16: how your last race compares with your average (shown in the "Your racing" card's title row)
    const last = document.querySelector('.nt-stats-root .nt-stats-metric-last-speed');
    if (last) {
      const num = (c) => parseFloat(((document.querySelector('.nt-stats-root ' + c + ' .nt-stats-metric-value') || {}).textContent || '').replace(/[^\d.\-]/g, ''));
      const d = num('.nt-stats-metric-last-speed') - num('.nt-stats-metric-avg-speed');
      const txt = Number.isFinite(d) ? (d >= 0 ? '▲ ' : '▼ ') + Math.abs(d).toFixed(2) : '';
      if (last.getAttribute('data-ntd-delta') !== txt) {
        last.setAttribute('data-ntd-delta', txt); last.setAttribute('data-ntd-dir', d >= 0 ? 'up' : 'down');
      }
    }
  }
  function setSize(v) { sizeMode = SIZES.includes(v) ? v : 'fit'; write(KEY_SIZE, sizeMode); sizeForceUntil = Date.now() + 900; sizeTick(); applyAttrs(); setTimeout(sizeTick, 150); setTimeout(sizeTick, 500); }
  function setBlend(v) { blend = BLENDS.includes(v) ? v : '0.7'; write(KEY_BLEND, blend); applyAttrs(); }
  function toggleXtra(which) {
    if (which === 'snow') { snowfallOn = !snowfallOn; write(KEY_SNOWFALL, snowfallOn ? '1' : '0'); }
    else { lightsOn = !lightsOn; write(KEY_LIGHTS, lightsOn ? '1' : '0'); }
    trackChanged = !!tracksHere(); applyTrackMode();
    applyAttrs();
  }
  function setTrack(v) {
    trackMode = v === 'original' ? 'original' : 'winter'; write(KEY_TRACK, trackMode);
    trackChanged = !!tracksHere(); applyTrackMode();
    applyAttrs();
  }

  // 1.0.6: tracks you never pick can be hidden from Mod Suite's Track Selector (its "Track" button above the race).
  // Mod Suite rebuilds that list every time it opens, so the hiding is put back each time. Hiding only tidies the list;
  // it changes no races. Winter Night is only in this menu, and while it is on it is the track whatever is picked there.
  const KEY_TRACKHIDE = 'nt-dark-trackhide';
  let trackHide = new Set();
  try { const a = JSON.parse(read(KEY_TRACKHIDE, '[]')); if (Array.isArray(a)) trackHide = new Set(a.filter((x) => typeof x === 'string').slice(0, 80)); } catch (e) {}
  let tmEdit = false, tmList = null, tmObs = null;
  const tmName = (o) => ((o.querySelector('.ntcfg-track-option-name') || o).textContent || '').trim();
  function trackMenuTick() {
    const pop = document.getElementById('ntcfg-track-header-popover');
    const list = pop && pop.querySelector('.ntcfg-track-popover-items');
    if (list !== tmList) {
      if (tmObs) { tmObs.disconnect(); tmObs = null; }
      tmList = list; tmEdit = false;
      if (list && typeof MutationObserver === 'function') {
        tmObs = new MutationObserver(trackMenuFill);
        tmObs.observe(list, { childList: true });
      }
      if (pop && !pop.hasAttribute('data-ntd-bound')) { pop.setAttribute('data-ntd-bound', ''); pop.addEventListener('click', trackMenuClick, true); }
    }
    if (list) trackMenuFill();
  }
  function trackMenuFill() {
    const list = tmList;
    if (!list || !list.isConnected) return;
    const pop = list.closest('.ntcfg-track-popover'), box = list.parentElement;
    let foot = box && box.querySelector('.ntd-tm-foot');
    if (!(active && SUPPORTED)) {        // Nightshift off: Mod Suite's list exactly as Mod Suite made it
      if (foot) foot.remove();
      list.classList.remove('ntd-tm-editing');
      list.querySelectorAll('.ntd-tm-hide, .ntd-tm-off').forEach((o) => o.classList.remove('ntd-tm-hide', 'ntd-tm-off'));
      return;
    }
    if (pop && pop.hidden) tmEdit = false;
    let hiddenCount = 0;
    for (const o of list.querySelectorAll('.ntcfg-track-option')) {
      const hidden = trackHide.has(tmName(o));
      if (hidden) hiddenCount++;
      o.classList.toggle('ntd-tm-off', hidden);
      o.classList.toggle('ntd-tm-hide', hidden && !tmEdit && !o.classList.contains('is-selected'));   // the track picked there always stays in sight
      if (tmEdit) o.title = hidden ? 'Hidden from this list. Click to show it.' : 'Click to hide it from this list.';
      else if (o.hasAttribute('title')) o.removeAttribute('title');
    }
    list.classList.toggle('ntd-tm-editing', tmEdit);
    if (box && !foot) {
      foot = document.createElement('div');
      foot.className = 'ntd-tm-foot';
      foot.innerHTML = '<span class="ntd-tm-hint">Click a track to hide it</span><button type="button" class="ntd-tm-edit"></button>';
      box.insertBefore(foot, list.nextSibling);
    }
    if (foot) {
      foot.classList.toggle('u-on', tmEdit);
      const b = foot.querySelector('.ntd-tm-edit');
      const txt = tmEdit ? 'Done' : hiddenCount ? `Hidden tracks: ${hiddenCount} · Edit` : 'Hide tracks…';
      if (b && b.textContent !== txt) b.textContent = txt;
    }
  }
  function trackMenuClick(e) {
    if (!(active && SUPPORTED) || !tmList) return;
    const t = e.target && e.target.closest ? e.target : null;
    if (!t) return;
    if (t.closest('.ntd-tm-edit')) { e.preventDefault(); e.stopPropagation(); tmEdit = !tmEdit; trackMenuFill(); return; }
    if (!tmEdit) return;                 // picking a track: Mod Suite's own click, as usual
    const o = t.closest('.ntcfg-track-option');
    if (!o || !tmList.contains(o)) return;
    e.preventDefault(); e.stopPropagation();
    const name = tmName(o);
    if (trackHide.has(name)) trackHide.delete(name); else trackHide.add(name);
    write(KEY_TRACKHIDE, JSON.stringify([...trackHide]));
    trackMenuFill();
  }
  // Automatic color change: to a random different gradient (never a skipped one).
  // The timer only switches colors when you are not mid-passage (before typing starts, or between races);
  // the Next button switches right away.
  function rotateNow() {
    const others = ACCENTS.filter((a) => a.k !== accentK && !skip.has(a.k));
    if (!others.length) { lastChange = Date.now(); saveRotation(); return; }
    accentK = others[Math.floor(Math.random() * others.length)].k;
    write(KEY_ACCENT, accentK);
    lastChange = Date.now(); saveRotation();
    applyAttrs();
  }
  const periodMs = () => (+rotateMode || 0) * 60 * 1000;
  function midPassage() {
    const copy = document.querySelector('.dash-copy');
    return !!(copy && copy.querySelector('.is-typed, .is-correct, .is-incorrect'));
  }
  function rotateNote() {
    if (!SUPPORTED) return 'Nightshift needs a newer browser';
    if (rotateMode === 'off') return '';
    const left = periodMs() - (Date.now() - lastChange);
    if (left <= 0) return isRace() ? 'changes after this race' : 'changes on your next race';
    return `next in ${Math.ceil(left / 60000)} min`;
  }
  function rotationTick() {
    if (active && rotateMode !== 'off' && Date.now() - lastChange >= periodMs() && !midPassage()) rotateNow();
    const note = panel && panel.querySelector('#ntd-rotnote');
    if (note) { const t = rotateNote(); if (note.textContent !== t) note.textContent = t; }
  }
  // Switch palettes: every element is re-checked right now (in one go), so the page never shows a half-and-half state
  function rescanSync() {
    seen = new WeakSet();
    hueW.fill(0);
    q = []; qi = 0;
    if (!document.body) return;
    measure();
    const list = [document.body];
    for (let i = 0; i < list.length; i++) {
      const el = list[i];
      if (process(el)) for (const c of el.children) list.push(c);
    }
    scanCursor();
  }
  function toggle() {
    themeOn = !themeOn;
    write(KEY_ON, themeOn ? '1' : '0');
    applyTrackMode();          // the track follows from the next race
    sync();
    if (!themeOn) {            // undo the page-level changes right away
      const de = document.documentElement;
      ['data-ntd-size', 'data-ntd-dcdone', 'data-ntd-dclive', 'data-ntd-leaving'].forEach((a) => de.removeAttribute(a));
      de.style.removeProperty('--ntd-zoom'); zoomNow = 1;
      if (gradSpec) clearGradient();
    } else {
      sizeForceUntil = Date.now() + 900; sizeTick();
      if (active) rescanSync();
    }
    siteKey = null; siteTick(true);
    extrasTick();
    applyAttrs();
  }

  whenRoot(() => { restoreSite(); sync(); });
  // v17.2: leaving the race page ("Race again", Mod Suite's auto reload): the race fades out softly instead of
  // the track flashing white while the browser lets go of it. It comes back if the page stays after all.
  let leaveTimer = 0;
  function leaving() {
    if (!active) return;
    const de = document.documentElement;
    de.setAttribute('data-ntd-leaving', '');
    clearTimeout(leaveTimer);
    leaveTimer = setTimeout(() => de.removeAttribute('data-ntd-leaving'), 1500);
  }
  window.addEventListener('beforeunload', leaving);
  window.addEventListener('pagehide', leaving);
  document.addEventListener('webglcontextlost', (e) => { if (e.target && e.target.closest && e.target.closest('#raceContainer')) leaving(); }, true);
  window.addEventListener('pageshow', () => { clearTimeout(leaveTimer); document.documentElement.removeAttribute('data-ntd-leaving'); });

  const onReady = (fn) => (document.readyState === 'loading' ? document.addEventListener('DOMContentLoaded', fn) : fn());
  onReady(() => {

    ui = document.createElement('div');
    ui.id = 'nt-dark-ui';
    ui.innerHTML = `
      <div id="ntd-panel">
        <div class="u-top">
          <div class="u-name"><b id="ntd-heroname"></b><small id="ntd-rotnote"></small></div>
          <button type="button" class="u-pill" id="ntd-next" title="Switch to the next color">Next color ›</button>
        </div>
        <div class="u-sec">
          <div class="u-h">Color</div>
          <div class="u-swatches" data-g="accent">${ACCENTS.map((a) => `<button type="button" data-v="${a.k}" title="${a.n}" aria-label="${a.n}" style="--sw:${swatchCss(a)}"></button>`).join('')}</div>
          <div class="u-row"><span>Auto-change</span>
            <div class="u-seg" data-g="rotate" title="Change color on its own"><button type="button" data-v="off">Off</button><button type="button" data-v="5">5 min</button><button type="button" data-v="10">10 min</button><button type="button" data-v="30">30 min</button></div></div>
          <div class="u-row"><span>Skip colors</span>
            <div class="u-skiprow"><button type="button" class="u-btn" id="ntd-skipbtn" title="Pick colors the auto-change leaves out">Choose</button><span class="u-hint" id="ntd-skipnote"></span></div></div>
        </div>
        <div class="u-sec u-race">
          <div class="u-h">Race</div>
          <div class="u-row"><span>Track</span><div class="u-seg" data-g="track" title="Takes effect next race. While Winter Night is on, it is the track even if Mod Suite's Track Selector picks another."><button type="button" data-v="winter">Winter Night</button><button type="button" data-v="original">Original</button></div></div>
          <div class="u-row"><span>Extras</span><div class="u-seg" data-g="xtra"><button type="button" data-v="snow" title="Snowfall instead of rain">❄ Snowfall</button><button type="button" data-v="lights" title="String lights along the track">✨ Lights</button></div></div>
          <div class="u-row"><span>Race size</span><div class="u-seg" data-g="size" title="How big the race is shown"><button type="button" data-v="normal">Normal</button><button type="button" data-v="fit" title="Fills your window">Fit</button><button type="button" data-v="wide" title="Fills the width">Wide</button></div></div>
          <div class="u-row"><span>Soft edges</span><div class="u-seg" data-g="blend" title="How softly the race blends into the page"><button type="button" data-v="0">Off</button><button type="button" data-v="0.7">Soft</button><button type="button" data-v="1">Strong</button></div></div>
          <div class="u-row"><span>Challenges</span><div class="u-seg" data-g="dc" title="New daily challenges arrive at 9 pm Pacific"><button type="button" data-v="hide">Hide when done</button><button type="button" data-v="show">Always show</button></div></div>
        </div>
        <div class="u-foot">
          <button type="button" class="u-power" id="ntd-mode" title="Turn Nightshift on or off (Alt + D)" aria-pressed="true"><i class="u-sw"></i><span id="ntd-powerlab">Nightshift on</span></button>
          <a class="u-support" id="ntd-tip" href="https://www.nitrotype.com/racer/speedyspeedster724" target="_blank" rel="noopener" title="Nightshift is free. Tips are welcome, never required."><b>♥</b>Support</a>
        </div>
      </div>
      <button type="button" id="nt-dark-toggle" class="ntd-open-btn" title="Theme settings">Theme</button>`;
    document.body.appendChild(ui);
    btn = ui.querySelector('#nt-dark-toggle');
    panel = ui.querySelector('#ntd-panel');
    ui.addEventListener('mousedown', (e) => e.preventDefault()); // never steal focus from typing
    btn.addEventListener('click', () => {
      const open = panel.classList.toggle('u-open');
      placePanel();
      ui.classList.toggle('u-is-open', open);
      if (!open && editing) { editing = false; applyAttrs(); }
    });
    panel.addEventListener('click', (e) => {
      if (e.target.closest('#ntd-skipbtn')) { editing = !editing; applyAttrs(); return; }
      if (e.target.closest('#ntd-next')) { rotateNow(); return; }
      if (e.target.closest('#ntd-mode')) { toggle(); return; }
      const b = e.target.closest('button');
      if (!b) return;
      const g = b.parentElement.dataset.g;
      if (g === 'accent') { if (editing) toggleSkip(b.dataset.v); else setAccent(b.dataset.v); }
      else if (g === 'rotate') setRotate(b.dataset.v);
      else if (g === 'blend') setBlend(b.dataset.v);
      else if (g === 'size') setSize(b.dataset.v);
      else if (g === 'dc') setDc(b.dataset.v);
      else if (g === 'xtra') toggleXtra(b.dataset.v);
      else if (g === 'look') toggle();
      else if (g === 'track') setTrack(b.dataset.v);
    });

    ensureSvg();
    setInterval(() => { paintGradient(false); nitroTick(); artTick(); keepUi(); rotationTick(); extrasTick(); placePanel(); statsTag(); trackMenuTick(); }, 450);
    // a window resize applies at once, then once more as the stats settle into their new layout
    window.addEventListener('resize', () => { sizeForceUntil = Date.now() + 900; sizeTick(); setTimeout(sizeTick, 150); setTimeout(sizeTick, 500); });
    requestAnimationFrame(fadeFrame);
    setInterval(sceneryTick, 900);
    setInterval(dcTick, 1000);
    setInterval(() => siteTick(false), 1500);
    setInterval(flashGuard, 60);
    observer.observe(document.documentElement, {
      childList: true, subtree: true, attributes: true, attributeFilter: ['class']
    });
    sync();
  });

  ['pushState', 'replaceState'].forEach((fn) => {
    const orig = history[fn];
    history[fn] = function () {
      const r = orig.apply(this, arguments);
      setTimeout(sync, 50);
      return r;
    };
  });
  window.addEventListener('popstate', () => setTimeout(sync, 50));
  setInterval(() => {
    if (location.pathname !== lastPath) { lastPath = location.pathname; sync(); }
  }, 1000);

  // Nitro is used with Enter: start the burst on the keypress itself (capture phase = before the game's own handlers),
  // not when the page finally updates. The page change is still used as a backup (see updateNitroState).
  window.addEventListener('keydown', (e) => {
    if (e.key !== 'Enter' || e.repeat || !active || !nitroSeen || nitroEmpty) return;
    const copy = document.querySelector('.dash-copy');
    if (!copy || !shown(nitroLabel)) return;
    if (!copy.querySelector('.is-typed, .is-correct, .is-incorrect')) return;   // the race is under way (something has been typed)
    nitroBlast();
  }, true);

  // Typing feedback: a mistake replays the soft pulse on every wrong key, and the cursor glow builds up
  // while you keep typing correctly (it resets on a mistake or a new passage).
  let streak = 0, streakCopy = null;
  window.addEventListener('keydown', (e) => {
    if (!active || e.altKey || e.ctrlKey || e.metaKey || e.key.length !== 1) return;
    const copy = document.querySelector('.dash-copy');
    if (!copy) return;
    if (copy !== streakCopy) { streakCopy = copy; streak = 0; }
    requestAnimationFrame(() => {
      const err = copy.querySelector('[data-ntd-err]') || copy.querySelector('.is-incorrect');
      if (err) {
        streak = 0;
        err.style.animation = 'none'; void err.offsetWidth; err.style.animation = '';   // restart the pulse
      } else {
        streak = Math.min(60, streak + 1);
      }
      document.documentElement.style.setProperty('--ntd-streak', (streak / 60).toFixed(2));
    });
  }, true);

  window.addEventListener('keydown', (e) => {
    if (!e.altKey || e.ctrlKey || e.metaKey) return;
    if (e.code === 'KeyD') { e.preventDefault(); toggle(); }
  });
})();
