import './style.css';
import { Score } from './audio';
import { loadRecord, describe, describeTree } from './film/data';
import type { World } from './film/world';
import { ledger, reserve } from './ledger';

const root = document.documentElement;
const $ = <E extends HTMLElement>(s: string) => document.querySelector<E>(s)!;
const reduced = matchMedia('(prefers-reduced-motion: reduce)');
const clamp = (x: number, a: number, b: number) => Math.min(b, Math.max(a, x));

/* ------------------------------------------------------------------ the message form works with or without the film */
{
  const form = $<HTMLFormElement>('#submit'), box = $<HTMLTextAreaElement>('#message'), verdict = $('#verdict');
  box.addEventListener('keydown', (e) => { if (e.key === 'Enter' && (e.ctrlKey || e.metaKey)) { e.preventDefault(); form.requestSubmit(); } });
  box.addEventListener('input', () => box.removeAttribute('aria-invalid'));
  form.addEventListener('submit', (e) => {
    e.preventDefault();
    const text = box.value.trim();
    if (!text) { box.setAttribute('aria-invalid', 'true'); verdict.textContent = 'no signal yet. write a line first.'; box.focus(); return; }
    location.href = `mailto:kshitijkumbhar007@gmail.com?subject=${encodeURIComponent('signal from kshitij issue #01')}&body=${encodeURIComponent(text)}`;
    verdict.textContent = 'signal loaded in your mail app. fire when ready.';
  });
}

reserve($<HTMLCanvasElement>('#ledger'));
loadRecord().then((rec) => ledger($<HTMLCanvasElement>('#ledger'), $('#tag'), rec, reduced)).catch(() => $('.ledger').remove());

/* ------------------------------------------------------------------ film */
const shots = [...document.querySelectorAll<HTMLElement>('.shot')], credits = $('#credits');
const cues = shots.flatMap((s, i) => [...s.querySelectorAll<HTMLElement>('[data-from]')].map((el) => ({ el, from: i + +el.dataset.from!, to: i + +el.dataset.to!, on: el.hasAttribute('data-on') })));
const links = [...document.querySelectorAll<HTMLAnchorElement>('.edge-dots a')];
const barLinks = [...document.querySelectorAll<HTMLAnchorElement>('.tests a')];
// Wire full-screen poster menu overlay
const menu = document.querySelector<HTMLElement>('#poster-menu');
const menuOpen = document.querySelector<HTMLButtonElement>('#menu-open');
const menuClose = document.querySelector<HTMLButtonElement>('#menu-close');
let playClick = () => {};
let playWhoosh = () => {};
const setMenu = (open: boolean) => { if (!menu || !menuOpen) return; const changed = menu.hidden === open; menu.hidden = !open; menuOpen.setAttribute('aria-expanded', String(open)); if (changed) playWhoosh(); };
menuOpen?.addEventListener('click', () => setMenu(true));
menuClose?.addEventListener('click', () => setMenu(false));
menu?.querySelectorAll('a').forEach((a) => a.addEventListener('click', () => setMenu(false)));
addEventListener('keydown', (e) => { if (e.key === 'Escape') setMenu(false); });
let tops: number[] = [], long = 1, sizeW = 0, sizeH = 0, paused = false;

function measure() {
  tops = [...shots, credits].map((s) => s.offsetTop); long = credits.offsetHeight; sizeW = innerWidth; sizeH = innerHeight;
}
/** Scroll position to film time. Whole numbers are chapter starts. */
function filmTime() {
  const y = scrollY; let i = 0;
  while (i < tops.length - 2 && y >= tops[i + 1]) i++;
  return clamp(i + (y - tops[i]) / (tops[i + 1] - tops[i] || 1), 0, 9);
}

function startingTier() {
  const mem = (navigator as { deviceMemory?: number }).deviceMemory ?? 8, cores = navigator.hardwareConcurrency ?? 8;
  if (matchMedia('(pointer: coarse)').matches || innerWidth < 720) return mem <= 3 || cores < 4 ? 0 : 1;   // Safari says 4 cores for every iPhone
  return cores <= 4 || mem <= 4 ? 1 : 2;
}

async function film() {
  const canvas = $<HTMLCanvasElement>('#film-canvas');
  if (!document.createElement('canvas').getContext('webgl2')) throw new Error('no WebGL2');
  root.classList.add('film', 'ready'); measure();
  let doom = false;
  const face = 'Anybody, sans-serif';
  const late = new Promise<never>((_, no) => setTimeout(no, 20000, new Error('the film files are too slow to arrive')));
  const [{ World }, tl, { stepCount, TREE_RANGES }, rec] = await Promise.race([late, Promise.all([
    import('./film/world'), import('./film/timeline'), import('./film/states'), loadRecord(),
    document.fonts.load(`800 58px ${face}`), document.fonts.load(`600 36px ${face}`),
  ])]);
  let world: World;   // assigned below; a failure anywhere here lands on the text version
  const forced = new URLSearchParams(location.search).get('tier');
  world = new World(canvas, rec, face, forced ? +forced : startingTier()); await world.warm();

  /* sound defaults ON; if browser autoplay policy blocks initial audio, unlock synchronously on first gesture */
  const sound = $<HTMLButtonElement>('#sound'), soundLabel = $('#sound span');
  const listen = $<HTMLButtonElement>('#listen');
  let score: Score | undefined;
  let wantsSound = true, soundBlocked = false, unlockBound = false;
  const syncSoundUI = (on: boolean) => {
    sound.setAttribute('aria-pressed', String(on));
    soundLabel.textContent = on ? 'sound on' : 'sound off';
    listen.textContent = on ? 'stop it' : 'play it';
  };
  const ensureScore = () => {
    if (!score) score = new Score();
    return score;
  };
  const unbindUnlock = () => {
    if (!unlockBound) return;
    unlockBound = false;
    removeEventListener('pointerdown', onUnlock, true);
    removeEventListener('keydown', onUnlock, true);
    removeEventListener('touchend', onUnlock, true);
    removeEventListener('click', onUnlock, true);
  };
  const onUnlock = (e: Event) => {
    if (!wantsSound || paused) return;
    if ((e.target as Element | null)?.closest?.('#sound,#listen,#pause')) return;
    const sc = ensureScore();
    void sc.start().then((ok) => {
      if (ok) { soundBlocked = false; unbindUnlock(); }
    });
  };
  const bindUnlock = () => {
    if (unlockBound) return;
    unlockBound = true;
    addEventListener('pointerdown', onUnlock, { capture: true, passive: true });
    addEventListener('keydown', onUnlock, { capture: true, passive: true });
    addEventListener('touchend', onUnlock, { capture: true, passive: true });
    addEventListener('click', onUnlock, { capture: true, passive: true });
  };
  playClick = () => score?.click();
  playWhoosh = () => score?.whoosh();
  syncSoundUI(true);
  {
    const sc = ensureScore();
    void sc.start().then((ok) => {
      if (!wantsSound || paused) return;
      if (ok) {
        soundBlocked = false;
      } else {
        soundBlocked = true;
        bindUnlock();
      }
    });
  }
  sound.addEventListener('click', async () => {
    sound.disabled = true;
    const sc = ensureScore();
    let on: boolean;
    if (wantsSound && soundBlocked && !paused) {
      // First click on the sound button when autoplay was blocked should start playback synchronously
      const ok = await sc.start();
      soundBlocked = !ok;
      on = true;
      if (ok) { unbindUnlock(); sc.click(); } else bindUnlock();
    } else {
      on = await sc.toggle();
      if (on && paused) on = await sc.toggle();
      wantsSound = on;
      soundBlocked = false;
      if (on) unbindUnlock();
    }
    sound.disabled = false;
    syncSoundUI(on);
  });
  listen.addEventListener('click', () => sound.click());
  const pause = $<HTMLButtonElement>('#pause'), pauseLabel = $('#pause span');
  pause.addEventListener('click', () => { playClick(); paused = !paused; pause.setAttribute('aria-pressed', String(paused)); pauseLabel.textContent = paused ? 'play' : 'pause'; if (paused && score?.on) sound.click(); });
  links.forEach((a) => a.addEventListener('click', () => playWhoosh()));
  barLinks.forEach((a) => a.addEventListener('click', () => playWhoosh()));

  /* secret Forest-Green protocol baked into the 3D shader & slab texture atlas (no overlay):
     triggered by typing "doom" anywhere, clicking the top-left emblem 5 times quickly, or ?doom=1 */
  const ledgerCaption = document.querySelector<HTMLElement>('.ledger figcaption');
  const setDoom = (on: boolean) => {
    doom = on;
    root.classList.toggle('doom', on);
    world.setDoom(on);
    if (ledgerCaption) ledgerCaption.textContent = on
      ? 'secret protocol active — solid emerald locked, hollow steel rift.'
      : 'all 1,794 signals, in order. solid blue is shipped, hollow crimson is forged.';
    document.dispatchEvent(new CustomEvent('doom-toggle', { detail: on }));
    score?.incursion();
  };
  let keyBuf = '';
  addEventListener('keydown', (e) => {
    if ((e.target as Element)?.closest('textarea,input')) return;
    if (e.key.length === 1) {
      keyBuf = (keyBuf + e.key.toLowerCase()).slice(-4);
      if (keyBuf === 'doom') { keyBuf = ''; setDoom(!doom); }
    }
  });
  let taps = 0, tapTimer: number | undefined;
  document.querySelector('.brand')?.addEventListener('click', (e) => {
    taps++;
    clearTimeout(tapTimer);
    tapTimer = window.setTimeout(() => { taps = 0; }, 1400);
    if (taps >= 5) { e.preventDefault(); taps = 0; setDoom(!doom); }
  });
  if (new URLSearchParams(location.search).get('doom') === '1') setDoom(true);

  const statusEl = $('#status'), statusText = $('#status-text'), statusTest = $('#status-test'), ratingEl = $('#rating'), contestEl = $('#contest'), clockEl = $('#clock'), tag = $('#tag');
  const text = (el: HTMLElement, v: string) => { if (el.textContent !== v) el.textContent = v; };
  let lastClock = -1;
  function ui(T: number) {
    const calm = reduced.matches;
    for (const c of cues) {
      const on = T >= c.from && T < c.to;
      if (on !== c.on) { c.on = on; c.el.toggleAttribute('data-on', on); }
      // Apply arrival background-pull depth ONLY as a chapter enters (never blur an outgoing cue!)
      if (c.el.classList.contains('plate')) {
        const enter = clamp((T - c.from) / 0.22, 0, 1);
        const pull = on && !calm ? Math.pow(1 - enter, 2) : 0;
        c.el.style.setProperty('--page-pull', pull.toFixed(3));
      }
    }
    const i = Math.min(8, Math.floor(T)), s = shots[i], q = T - i, cut = tl.isCut(T);
    const settled = i === 0 || i === 4 || q > (i === 8 ? 0.42 : i === 5 ? 0.5 : i === 7 ? 0.58 : 0.2);
    const [word, on = ''] = (settled ? s.dataset.status! : `running on test ${i}`).split(/(?= on test)/); text(statusText, word); text(statusTest, on);
    statusEl.dataset.tone = !settled ? '' : 'bad' in s.dataset ? 'bad' : 'good' in s.dataset ? 'good' : '';
    root.classList.toggle('cut', cut); root.classList.toggle('green', T > 7.66);
    root.classList.toggle('ending', credits.getBoundingClientRect().top < innerHeight - 24);
    links.forEach((a, k) => { if (k < 9 && k === i) a.setAttribute('aria-current', 'step'); else a.removeAttribute('aria-current'); });
    barLinks.forEach((a, k) => {
      const ch = k + 1;
      const p = ch < i ? 1 : ch === i ? clamp(q, 0, 1) : 0;
      a.style.setProperty('--p', p.toFixed(3));
      if (ch === i && k < 8) a.setAttribute('aria-current', 'step');
      else a.removeAttribute('aria-current');
    });
    if (i === 4) { const k = clamp(Math.floor(tl.climbK(T)), 1, stepCount()); text(ratingEl, String(rec.c[k - 1][1])); text(contestEl, rec.c[k - 1][0]); }
    if (cut) { const sec = Math.round(clamp((T - tl.CUT[0] - 0.02) / 0.17, 0, 1) * 1200); if (sec !== lastClock) { if (Math.abs(sec - lastClock) > 20) score?.tick(); lastClock = sec; text(clockEl, `${String(Math.floor(sec / 60)).padStart(2, '0')}:${String(sec % 60).padStart(2, '0')}`); } }
  }

  /* reading a slab / World Tree timeline branch: opening, Act 07 tree, and finale hold cleanly */
  const canRead = (T: number) => T < 0.4 || (T > 6.95 && T < 7.82) || (T > 8.5 && T < 8.96);
  let px = -1, py = -1, dirty = false;
  const heroH1 = document.querySelector<HTMLElement>('.title-hero h1');
  const treeCue = document.querySelector<HTMLElement>('#test-7')?.parentElement?.querySelector<HTMLElement>('.cue.plate');
  const overBlockedText = (x: number, y: number) => {
    if (shown < 0.46 && heroH1) {
      const r = heroH1.getBoundingClientRect();
      if (x >= r.left - 16 && x <= r.right + 16 && y >= r.top - 12 && y <= r.bottom + 12) return true;
    }
    if (shown > 6.95 && shown < 7.82 && treeCue) {
      const r = treeCue.getBoundingClientRect();
      if (x >= r.left - 12 && x <= r.right + 12 && y >= r.top - 12 && y <= r.bottom + 12) return true;
    }
    return false;
  };
  const treeGroupOf = (id: number) => {
    if (id < 0) return -1;
    if (id >= TREE_RANGES.branchesStart && id < TREE_RANGES.branchesEnd) return Math.floor((id - TREE_RANGES.branchesStart) / TREE_RANGES.branchSize);
    if (id >= TREE_RANGES.obelisksStart && id < TREE_RANGES.plinthsStart) return 10 + Math.floor((id - TREE_RANGES.obelisksStart) / 15);
    if (id >= TREE_RANGES.plinthsStart && id < TREE_RANGES.cratesStart) return 14 + Math.floor((id - TREE_RANGES.plinthsStart) / 40);
    if (id >= TREE_RANGES.cratesStart && id < TREE_RANGES.orbitStart) return 16;
    if (id >= TREE_RANGES.shrineStart) return 20;
    return -1;
  };
  const show = (x: number, y: number) => {
    const isTree = shown > 6.95 && shown < 7.82;
    const state = shown < 0.4 ? 8 : isTree ? 7 : 0; // S.INCURSION / S.CROWD (World Tree) / S.CLOUD
    const id = canRead(shown) && !overBlockedText(x, y) ? world.pick(x, y, state) : -1;
    world.hoverGroup = isTree ? treeGroupOf(id) : -1;
    document.body.style.cursor = isTree && id >= TREE_RANGES.shrineStart ? 'pointer' : '';
    if (id !== world.hover) {
      world.hover = id; tag.hidden = id < 0;
      if (id >= 0) {
        const d = isTree ? describeTree(rec, id, doom) : describe(rec, id, doom);
        tag.replaceChildren(Object.assign(document.createElement('b'), { textContent: d.title }), `${d.verdict}`, document.createElement('br'), d.when);
      }
    }
    if (id >= 0) { const w = tag.offsetWidth, h = tag.offsetHeight; tag.style.transform = `translate(${clamp(x + 18, 8, innerWidth - w - 8)}px, ${clamp(y - h - 16, 8, innerHeight - h - 8)}px)`; }
  };
  addEventListener('pointermove', (e) => { if (e.pointerType === 'touch') { world.pointer.set((e.clientX / innerWidth) * 2 - 1, 0); return; } px = e.clientX; py = e.clientY; dirty = true; world.pointer.set((px / innerWidth) * 2 - 1, 1 - (py / innerHeight) * 2); }, { passive: true });
  document.addEventListener('pointerleave', () => { world.pointer.set(0, 0); px = -1; dirty = true; });
  addEventListener('click', (e) => {
    const uiTarget = (e.target as Element).closest('a,button,summary');
    if (uiTarget) {
      if (!uiTarget.matches('#sound,#listen,#pause,#menu-open,#menu-close,.edge-dots a,.tests a')) score?.click();
      return;
    }
    if ((e.target as Element).closest('textarea,.credits')) return;
    const isTree = shown > 6.95 && shown < 7.82;
    if (isTree && !overBlockedText(e.clientX, e.clientY)) {
      const hit = world.pick(e.clientX, e.clientY, 7);
      if (hit >= TREE_RANGES.shrineStart) {
        if (doom) { location.href = '/doom.html'; return; }
        setDoom(true);
        world.hover = -1; // force #tag refresh to "CITADEL BREACHED · ENTER REALM"
        show(e.clientX, e.clientY);
        return;
      }
    }
    show(e.clientX, e.clientY);
    score?.web();
    if (!reduced.matches) {
      const r = document.createElement('div');
      r.className = 'web-ripple';
      r.style.left = `${e.clientX}px`; r.style.top = `${e.clientY}px`;
      const ringA = doom ? '#5df2a2' : '#2371bb';
      const ringB = doom ? '#6e877a' : '#eb453c';
      r.innerHTML = `<svg viewBox="0 0 80 80" width="88" height="88" fill="none"><g stroke="${ringA}" stroke-width="1.4"><circle cx="40" cy="40" r="14"/><circle cx="40" cy="40" r="28" stroke="${ringB}"/></g><g stroke="#f5f4f0" stroke-opacity=".85" stroke-width="1.1"><line x1="40" y1="2" x2="40" y2="78"/><line x1="2" y1="40" x2="78" y2="40"/><line x1="12" y1="12" x2="68" y2="68"/><line x1="68" y1="12" x2="12" y2="68"/></g><g transform="translate(30 28) scale(0.2)" fill="${ringB}"><path d="M47.6 33.4 46.5 29.8 48.8 31.8 50 30.8 51.2 31.8 53.5 29.8 52.4 33.4 53.8 36.2 53.6 42.2 55.6 49.4 51.2 71.2 50 68.8 48.8 71.2 44.4 49.4 46.4 42.2 46.2 36.2Z"/><path d="M46.4 35.6 31.4 31.4 26.2 16.8 34.4 5.2 29.6 17.8 34.2 28.4 46.8 33.2Z"/><path d="M53.6 35.6 68.6 31.4 73.8 16.8 65.6 5.2 70.4 17.8 65.8 28.4 53.2 33.2Z"/><path d="M45.8 38.4 21.4 41 18.2 29.6 27.6 6.2 22.6 29.2 25.6 37.2 45.4 36.2Z"/><path d="M54.2 38.4 78.6 41 81.8 29.6 72.4 6.2 77.4 29.2 74.4 37.2 54.6 36.2Z"/><path d="M45.8 41.2 17.2 56.8 19.4 79.4 26 103.2 22.8 78.2 21.8 58.6 46.4 43.4Z"/><path d="M54.2 41.2 82.8 56.8 80.6 79.4 74 103.2 77.2 78.2 78.2 58.6 53.6 43.4Z"/><path d="M46.8 43.2 35.2 54.8 36.6 86.8 44.6 111 40.6 85.8 39.6 56.4 47.8 45Z"/><path d="M53.2 43.2 64.8 54.8 63.4 86.8 55.4 111 59.4 85.8 60.4 56.4 52.2 45Z"/></g></svg>`;
      document.body.append(r); setTimeout(() => r.remove(), 680);
    }
  });

  let shown = filmTime(), fade = 1, cutTo = -1, time = 0, last = 0, slow = 0, seen = 0, tick = 0, drawn = '', settledAt = performance.now();
  const STILLS = [0.3, 1.4, 2.4, 3.5, 4.3, 4.6, 4.84, 5.3, 5.62, 5.8, 6.4, 6.66, 7.4, 7.62, 8.62];
  const still = (T: number) => STILLS.reduce((a, b) => (Math.abs(b - T) < Math.abs(a - T) ? b : a));

  let held = 0, heldY = 0;
  function frame(now: number) {
    requestAnimationFrame(frame);
    const dt = Math.min(0.1, (now - (last || now)) / 1000); last = now;
    if (sizeW !== innerWidth || sizeH !== innerHeight) keep();                                                 // whichever comes first, the event or the frame
    const target = filmTime(); held = target; heldY = scrollY;
    const calm = reduced.matches, goal = calm ? still(target) : target;
    if (calm ? goal !== shown && cutTo < 0 : Math.abs(goal - shown) > 1.15 && cutTo < 0) cutTo = goal;      // far jumps are a film cut, not a fast forward
    if (cutTo >= 0) { fade -= dt * 6; if (fade <= 0) { shown = goal; cutTo = -1; fade = 0; } } else fade = Math.min(1, fade + dt * 4);
    if (!calm && cutTo < 0) { shown += (goal - shown) * (1 - Math.exp(-dt * 9.4)); if (Math.abs(goal - shown) < 0.00004) shown = goal; }
    if (!paused && !calm) time += dt;
    const T = shown; ui(calm ? target : T);
    score?.update(T, tl.isCut(T));
    if (dirty) settledAt = now;
    if (dirty || !canRead(T) || ++tick % 8 === 0) { dirty = false; if (px >= 0 || (world.hover >= 0 && !canRead(T))) show(px, py); }
    if (credits.getBoundingClientRect().top <= 0) { seen = 0; return; }                                       // fully covered: draw nothing
    const key = `${T.toFixed(5)}|${time}|${fade}|${world.hover}|${world.hoverGroup}|${innerWidth}x${innerHeight}|${world.tier}`;
    if (key === drawn && (paused || calm) && now - settledAt > 4000) return;                                     // nothing changed: rest
    if (key !== drawn) settledAt = now; drawn = key;
    world.resize();
    world.render(T, time, dt, { beat: score?.beat() ?? 0, still: calm, fade });
    if (!root.classList.contains('running')) root.classList.add('running');
    if (!forced && dt > 0 && dt < 0.1 && document.visibilityState === 'visible') {                              // late frames: step quality down, wait, look again
      seen++; if (seen > 20) slow = slow * 0.97 + (dt > 0.0205 ? 0.03 : 0);
      if (slow > 0.4 && world.tier > 0) { world.setTier(world.tier - 1); slow = 0; seen = -30; }
    }
  }
  /* turning the phone or resizing the window changes every height: stay on the same moment of the film (or the same line of the credits) */
  const keep = () => {
    const was = tops, T = held, past = (heldY - was[9]) / long; measure();
    if (was.length === tops.length && was.every((t, i) => t === tops[i])) return;
    const i = Math.min(8, Math.floor(T)); scrollTo({ top: T >= 9 ? tops[9] + past * long : tops[i] + (T - i) * (tops[i + 1] - tops[i]), behavior: 'instant' });
    if (!reduced.matches) shown = filmTime(); held = filmTime(); heldY = scrollY;
  };
  addEventListener('resize', keep); document.fonts.ready.then(measure);
  if (import.meta.env.DEV || new URLSearchParams(location.search).has('debug')) window.__film = { world, setDoom, at: () => shown, tops: () => tops, go: (T: number) => { const i = Math.min(8, Math.floor(T)); scrollTo({ top: tops[i] + (T - i) * (tops[i + 1] - tops[i]), behavior: 'instant' }); }, measureScore: async () => (await import('./audio')).measureScore(), sheet: import.meta.env.DEV ? async (t: number[], c?: number, w?: number) => (await import('./dev/sheet')).sheet(world, t, c, w) : undefined };
  const jump = new URLSearchParams(location.search).get('t'); if (jump) (window.__film as { go(T: number): void })?.go(+jump);
  measure(); shown = reduced.matches ? still(filmTime()) : filmTime();
  requestAnimationFrame(frame);
}
film().catch((e) => {
  root.classList.remove('film', 'running', 'cut', 'green', 'ending');
  console.info('film unavailable, showing the text version:', e); });
