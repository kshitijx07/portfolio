/**
 * Soundtrack + tactile Web Audio SFX.
 * - Theme music streams from /theme-audio.webm (looped) through Web Audio so live bass energy drives the 3D pulse
 *   and Test 5's power cut smoothly ducks the music through a low-pass filter.
 * - UI clicks, web-shoot ("thwip"), chapter whooshes, blackout impacts, and clock ticks are synthesized live with
 *   zero extra network requests so they fire with instant latency.
 */
const AUDIO_M4A = '/theme-audio.m4a';
const AUDIO_WEBM = '/theme-audio.webm';
const clamp = (x: number, a = 0, b = 1) => Math.min(b, Math.max(a, x));

function pickAudioUrl(el: HTMLAudioElement): string {
  // Prefer AAC-LC (.m4a) for universal iOS Safari / iOS Chrome / Desktop Chrome / Brave support
  if (el.canPlayType('audio/mp4; codecs="mp4a.40.2"') || el.canPlayType('audio/aac')) return AUDIO_M4A;
  return AUDIO_WEBM;
}

function makeNoiseBuffer(ctx: BaseAudioContext, seconds = 1): AudioBuffer {
  const len = Math.floor(ctx.sampleRate * seconds);
  const buf = ctx.createBuffer(1, len, ctx.sampleRate);
  const d = buf.getChannelData(0);
  let seed = 0x51a7f3;
  for (let i = 0; i < len; i++) {
    seed = (Math.imul(seed, 1103515245) + 12345) | 0;
    d[i] = seed / 2147483648;
  }
  return buf;
}

const env = (p: AudioParam, t: number, peak: number, attack: number, decay: number) => {
  p.cancelScheduledValues(t);
  p.setValueAtTime(0.0001, t);
  p.linearRampToValueAtTime(peak, t + attack);
  p.exponentialRampToValueAtTime(0.0001, t + attack + decay);
};

export class Score {
  private ctx?: AudioContext;
  private el?: HTMLAudioElement;
  private musicGain?: GainNode;
  private musicFilter?: BiquadFilterNode;
  private fxGain?: GainNode;
  private analyser?: AnalyserNode;
  private fft?: Uint8Array<ArrayBuffer>;
  private noiseBuf?: AudioBuffer;
  private dead = false;
  private smoothBeat = 0;
  private lastT = 0;
  private wired = false;
  private hiddenBound = false;
  private mediaFallback = false;
  private triedAlt = false;
  on = false;
  ready = false;

  constructor(private made?: AudioContext) {}

  private wire() {
    if (this.wired) return;
    const c = (this.ctx = this.made ?? new AudioContext({ latencyHint: 'interactive' }));

    // Output stage: dynamics compressor + soft saturation limiter so stacked SFX never clip.
    const comp = c.createDynamicsCompressor();
    comp.threshold.value = -14;
    comp.ratio.value = 3.2;
    comp.attack.value = 0.004;
    comp.release.value = 0.18;

    const trim = c.createGain();
    trim.gain.value = 0.78;

    const clip = c.createWaveShaper();
    clip.curve = Float32Array.from({ length: 2049 }, (_, i) => Math.tanh((i / 1024 - 1) * 1.9) * 0.92);

    comp.connect(trim);
    trim.connect(clip);
    clip.connect(c.destination);

    // Music chain: <audio> -> filter -> analyser -> musicGain -> compressor
    const el = new Audio();
    el.loop = true;
    el.preload = 'auto';
    el.setAttribute('playsinline', '');
    el.setAttribute('webkit-playsinline', '');
    (el as HTMLAudioElement & { playsInline?: boolean }).playsInline = true;
    el.volume = 1;
    el.src = pickAudioUrl(el);
    el.addEventListener('error', () => {
      if (this.triedAlt) return;
      this.triedAlt = true;
      el.src = el.src.includes('.m4a') ? AUDIO_WEBM : AUDIO_M4A;
      if (this.on) void el.play().catch(() => {});
    });
    this.el = el;

    try {
      const src = c.createMediaElementSource(el);
      const filter = c.createBiquadFilter();
      filter.type = 'lowpass';
      filter.frequency.value = 18000;
      filter.Q.value = 0.7;

      const analyser = c.createAnalyser();
      analyser.fftSize = 256;
      analyser.smoothingTimeConstant = 0.72;

      const musicGain = c.createGain();
      musicGain.gain.value = 0;

      src.connect(filter);
      filter.connect(analyser);
      analyser.connect(musicGain);
      musicGain.connect(comp);

      this.musicFilter = filter;
      this.analyser = analyser;
      this.fft = new Uint8Array(analyser.frequencyBinCount) as Uint8Array<ArrayBuffer>;
      this.musicGain = musicGain;
    } catch {
      this.mediaFallback = true;
      el.volume = 0.68;
    }

    // SFX chain stays bright and crisp even during blackout filter ducks.
    const fxGain = c.createGain();
    fxGain.gain.value = 0.9;
    fxGain.connect(comp);

    this.fxGain = fxGain;
    this.noiseBuf = makeNoiseBuffer(c, 1);
    this.wired = true;
    this.ready = true;

    if (!this.hiddenBound) {
      this.hiddenBound = true;
      document.addEventListener('visibilitychange', () => {
        if (!this.on) return;
        if (document.hidden) this.hush(true);
        else this.swell();
      });
    }
  }

  /** Attempt to start playback synchronously within the current gesture tick (required by iOS Safari / Chrome). */
  async start(): Promise<boolean> {
    try {
      this.wire();
      this.on = true;
      if (this.mediaFallback && this.el) this.el.volume = 0.68;
      // Invoke resume() and play() synchronously in the same call stack before awaiting!
      const pResume = this.ctx!.resume().catch(() => {});
      const pPlay = this.el!.play();
      await Promise.all([pResume, pPlay]);
      this.swell();
      return !this.el!.paused && (this.mediaFallback || this.ctx!.state === 'running');
    } catch {
      return false;
    }
  }

  async toggle(): Promise<boolean> {
    if (this.on) {
      this.on = false;
      this.hush(false);
      return false;
    }
    try {
      this.wire();
      this.on = true;
      if (this.mediaFallback && this.el) this.el.volume = 0.68;
      const pResume = this.ctx!.resume().catch(() => {});
      const pPlay = this.el!.play().catch((err) => {
        console.warn('theme audio playback failed:', err);
      });
      await Promise.all([pResume, pPlay]);
      this.swell();
      this.click();
      return true;
    } catch {
      this.on = false;
      return false;
    }
  }

  private swell() {
    if (!this.ctx || !this.el) return;
    if (this.mediaFallback) {
      this.el.volume = 0.68;
      if (this.el.paused && this.on) this.el.play().catch(() => {});
      return;
    }
    if (!this.musicGain) return;
    const t = this.ctx.currentTime;
    void this.ctx.resume().catch(() => {});
    if (this.el.paused && this.on) this.el.play().catch(() => {});
    this.musicGain.gain.cancelScheduledValues(t);
    this.musicGain.gain.setValueAtTime(this.musicGain.gain.value, t);
    this.musicGain.gain.setTargetAtTime(0.62, t, 0.22);
  }

  private hush(pauseOnly: boolean) {
    if (!this.ctx || !this.el) return;
    if (this.musicGain && !this.mediaFallback) {
      const t = this.ctx.currentTime;
      this.musicGain.gain.cancelScheduledValues(t);
      this.musicGain.gain.setTargetAtTime(0, t, 0.1);
    }
    const el = this.el;
    setTimeout(() => {
      if (!this.on || (pauseOnly && document.hidden)) {
        el.pause();
        if (!this.on) void this.ctx?.suspend().catch(() => {});
      }
    }, 360);
  }

  /** 0..1 live low-bass energy from the playing track to pulse the 3D scene. */
  beat(): number {
    if (!this.on || !this.analyser || !this.fft || !this.el || this.el.paused) {
      this.smoothBeat *= 0.85;
      return this.smoothBeat;
    }
    this.analyser.getByteFrequencyData(this.fft);
    // Low bins (~20-320 Hz at 44.1/48 kHz with 256 FFT) carry the kick & orchestral punch.
    let sum = 0;
    const bins = 6;
    for (let i = 0; i < bins; i++) sum += this.fft[i];
    const energy = clamp((sum / (bins * 255) - 0.18) * 1.45, 0, 1);
    const rate = energy > this.smoothBeat ? 0.55 : 0.16;
    this.smoothBeat += (energy - this.smoothBeat) * rate;
    return this.smoothBeat;
  }

  update(T: number, cut: boolean) {
    const was = this.lastT;
    this.lastT = T;
    if (!this.on || !this.ready || !this.ctx || !this.musicFilter || !this.musicGain) return;
    const t = this.ctx.currentTime;

    if (cut && !this.dead) {
      this.dead = true;
      this.musicFilter.frequency.setTargetAtTime(420, t, 0.08);
      this.musicGain.gain.setTargetAtTime(0.28, t, 0.08);
      this.thud();
    } else if (!cut && this.dead) {
      this.dead = false;
      this.musicFilter.frequency.setTargetAtTime(18000, t, 0.14);
      this.musicGain.gain.setTargetAtTime(0.62, t, 0.14);
      this.slam();
    }

    // Subtle chime at the end of Test 5 / title payoff transitions
    if (was < 7.2 && T >= 7.2 && T < 7.5) this.ding();
  }

  private shot(
    f0: number,
    f1: number,
    d: number,
    v: number,
    at = 0,
    type: OscillatorType = 'sine',
  ) {
    const c = this.ctx!;
    const t = c.currentTime + at;
    const o = c.createOscillator();
    const g = c.createGain();
    o.type = type;
    o.frequency.setValueAtTime(f0, t);
    o.frequency.exponentialRampToValueAtTime(Math.max(20, f1), t + d);
    env(g.gain, t, v, 0.003, d);
    o.connect(g);
    g.connect(this.fxGain!);
    o.start(t);
    o.stop(t + d + 0.06);
  }

  private noiseSweep(
    f0: number,
    f1: number,
    d: number,
    v: number,
    q = 1.6,
    type: BiquadFilterType = 'bandpass',
    at = 0,
  ) {
    const c = this.ctx!;
    const t = c.currentTime + at;
    const s = c.createBufferSource();
    const f = c.createBiquadFilter();
    const g = c.createGain();
    s.buffer = this.noiseBuf!;
    f.type = type;
    f.Q.value = q;
    f.frequency.setValueAtTime(f0, t);
    f.frequency.exponentialRampToValueAtTime(Math.max(40, f1), t + d);
    env(g.gain, t, v, 0.003, d);
    s.connect(f);
    f.connect(g);
    g.connect(this.fxGain!);
    s.start(t, Math.random() * 0.35, d + 0.06);
  }

  /** Crisp comic UI button / link / dot click. */
  click() {
    if (!this.on || !this.ready || !this.ctx) return;
    this.shot(980, 320, 0.036, 0.14, 0, 'triangle');
    this.noiseSweep(3600, 1400, 0.022, 0.09, 2.2, 'bandpass', 0);
  }

  /** Iconic synthesized web-shoot ("thwip") effect + silk tension snap. */
  web() {
    if (!this.on || !this.ready || !this.ctx) return;
    // Silk zip spray (fast bandpass sweep high -> mid-high)
    this.noiseSweep(4800, 920, 0.13, 0.28, 2.1, 'bandpass', 0);
    // Air release tail
    this.noiseSweep(2200, 480, 0.19, 0.11, 1.1, 'highpass', 0.02);
    // Mechanical web-shooter trigger snap
    this.shot(1080, 210, 0.068, 0.18, 0, 'triangle');
    // Subtle high silk zing
    this.shot(2650, 1320, 0.075, 0.07, 0.008, 'sine');
    // Fainter canyon echo snap
    this.noiseSweep(3100, 900, 0.09, 0.06, 2.4, 'bandpass', 0.095);
  }

  /** Soft air sweep for menu toggle & chapter jumps. */
  whoosh() {
    if (!this.on || !this.ready || !this.ctx) return;
    this.noiseSweep(320, 1550, 0.11, 0.11, 1.2, 'bandpass', 0);
    this.noiseSweep(1550, 300, 0.14, 0.08, 1.2, 'bandpass', 0.08);
  }

  private thud() {
    this.shot(120, 28, 0.72, 0.55);
    this.noiseSweep(2400, 120, 0.24, 0.3, 0.8, 'lowpass');
  }

  private slam() {
    this.shot(92, 34, 0.9, 0.6);
    this.noiseSweep(4200, 160, 0.52, 0.26, 0.8, 'lowpass');
  }

  private ding() {
    this.shot(784, 784, 0.45, 0.12);
    this.shot(1568, 1568, 0.7, 0.1, 0.1);
  }

  /** Deep metallic forest-emerald swell triggered on secret protocol toggle. */
  incursion() {
    if (!this.on || !this.ready || !this.ctx) return;
    this.shot(110, 36, 0.85, 0.45, 0, 'sawtooth');
    this.shot(55, 28, 1.0, 0.55, 0, 'sine');
    this.noiseSweep(900, 140, 0.65, 0.24, 1.6, 'lowpass', 0.02);
  }

  tick() {
    if (this.on && this.ready && this.ctx) {
      this.shot(2100, 1500, 0.022, 0.065, 0, 'square');
    }
  }
}

/** Diagnostic report for window.__film.measureScore(). */
export async function measureScore() {
  const res = await fetch(AUDIO_M4A, { method: 'HEAD' });
  return {
    track: {
      url: AUDIO_M4A,
      ok: res.ok ? 1 : 0,
      status: res.status,
      bytes: Number(res.headers.get('content-length') || 0),
    },
  };
}
