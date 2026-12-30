/* Virus 2: original offline sound design. No downloads, timers, or copied game code. */
(function (root) {
  'use strict';
  const V2 = root.V2 = root.V2 || {};
  const clamp = (n, a, b) => Math.max(a, Math.min(b, n));
  const finite = (n, fallback) => Number.isFinite(n) ? n : fallback;
  const priority = {
    'player-hit': 5, defeat: 5, victory: 5, skill: 4, 'bossPhase': 4,
    'upgrade-picked': 4, upgrade: 4, 'wave-start': 3, 'wave-clear': 3,
    telegraph: 3, pickup: 3, kill: 2, graze: 2, implosion: 2,
    chain: 1, orbit: 1, shield: 1, heal: 1, blast: 2, hit: 1,
    shot: 0, fire: 0, attack: 0, spawn: 0, leak: 4, 'shield-break': 3,
    secondary: 1, 'bank-hit': 1, 'skill-empty': 1, support: 1
  };
  const gap = {
    shot: .065, fire: .065, hit: .042, kill: .065, 'player-hit': .28,
    graze: .13, pickup: .07, 'wave-start': .5, 'wave-clear': .5,
    upgrade: .5, 'upgrade-picked': .2, skill: .28, victory: 1.5,
    defeat: 1.5, telegraph: .55, bossPhase: .7, chain: .10,
    orbit: .2, implosion: .3, shield: .2, heal: .35, blast: .09,
    attack: .15, spawn: .5, leak: .35, 'shield-break': .18,
    secondary: .22, 'bank-hit': .10, 'skill-empty': .3, support: .5
  };

  class VirusAudio {
    constructor(options) {
      options = options || {};
      const Ctor = root.AudioContext || root.webkitAudioContext;
      this._factory = options.contextFactory || (Ctor ? () => new Ctor() : null);
      this._nav = options.navigator || root.navigator || {};
      this._bridge = options.hapticBridge || null;
      this._doc = options.document || root.document || null;
      this._window = options.window || root.window || null;
      this.enabled = options.enabled !== false;
      this.musicEnabled = options.musicEnabled !== false;
      this.hapticsEnabled = options.haptics !== false;
      this.volume = clamp(finite(options.volume, .65), 0, 1);
      this.musicVolume = clamp(finite(options.musicVolume, .22), 0, .6);
      this._maxVoices = clamp(finite(options.maxVoices, 32), 8, 64);
      this._ctx = null;
      this._unlocked = false;
      this._unlocking = null;
      this._resuming = false;
      this._disposed = false;
      this._playing = false;
      this._voices = new Set();
      this._last = Object.create(null);
      this._lastHaptic = -Infinity;
      this._lastCombo = 0;
      this._step = 0;
      this._nextStep = null;
      this._noiseOffset = 0;
      this._budget = 0;
      this._clock = options.clock || (() => root.performance && root.performance.now ? root.performance.now() / 1000 : Date.now() / 1000);
      this._now = 0;
      this._currentPriority = 1;
      this._onHidden = () => {
        if (!this._doc || this._doc.hidden) this.stop();
      };
      this._onBlur = () => this.stop();
      if (this._doc && this._doc.addEventListener) this._doc.addEventListener('visibilitychange', this._onHidden);
      if (this._window && this._window.addEventListener) this._window.addEventListener('blur', this._onBlur);
    }

    /* Call synchronously inside the first pointer/touch gesture. Resolves false if unavailable. */
    unlock() {
      if (this._disposed || !this._factory) return Promise.resolve(false);
      if (this._unlocking) return this._unlocking;
      try {
        if (!this._ctx) this._buildContext();
        const c = this._ctx;
        const resumed = c.state === 'suspended' && c.resume ? c.resume() : null;
        this._unlocking = Promise.resolve(resumed).then(() => {
          if (this._disposed || c.state === 'closed') return false;
          this._unlocked = true;
          return true;
        }).catch(() => false).finally(() => { this._unlocking = null; });
        return this._unlocking;
      } catch (_) {
        try { if (this._ctx && this._ctx.close) Promise.resolve(this._ctx.close()).catch(() => {}); } catch (_) {}
        this._ctx = null;
        return Promise.resolve(false);
      }
    }

    _buildContext() {
      const c = this._ctx = this._factory();
      const master = this._master = c.createGain();
      const fx = this._fx = c.createGain();
      const music = this._music = c.createGain();
      master.gain.value = this.enabled ? this.volume * .65 : 0;
      fx.gain.value = .75;
      music.gain.value = this.musicEnabled ? this.musicVolume : 0;
      fx.connect(master); music.connect(master);
      // A soft limiter catches coincident kills/skills without making shots deafening.
      if (c.createDynamicsCompressor) {
        const limiter = this._limiter = c.createDynamicsCompressor();
        limiter.threshold.value = -9; limiter.knee.value = 14;
        limiter.ratio.value = 8; limiter.attack.value = .003; limiter.release.value = .14;
        master.connect(limiter); limiter.connect(c.destination);
      } else master.connect(c.destination);
      const n = Math.ceil(c.sampleRate * .5);
      this._noiseBuffer = c.createBuffer(1, n, c.sampleRate);
      const data = this._noiseBuffer.getChannelData(0);
      let seed = 0x6a09e667;
      for (let i = 0; i < n; i++) {
        seed ^= seed << 13; seed ^= seed >>> 17; seed ^= seed << 5;
        data[i] = ((seed >>> 0) / 4294967296 * 2 - 1) * .8;
      }
    }

    setEnabled(value) {
      this.enabled = !!value;
      if (!this.enabled) this.stop();
      this._gain(this._master, this.enabled ? this.volume * .65 : 0);
    }
    setHaptics(value) {
      this.hapticsEnabled = !!value;
      if (!this.hapticsEnabled) this._cancelVibration();
    }
    setMusicEnabled(value) {
      this.musicEnabled = !!value;
      if (this.musicEnabled) this._step = 0;
      if (!this.musicEnabled) this._stopVoices('music');
      this._nextStep = null;
      this._gain(this._music, this.musicEnabled ? this.musicVolume : 0);
    }
    setVolume(value) {
      this.volume = clamp(finite(value, this.volume), 0, 1);
      this._gain(this._master, this.enabled ? this.volume * .65 : 0);
    }
    setMusicVolume(value) {
      this.musicVolume = clamp(finite(value, this.musicVolume), 0, .6);
      this._gain(this._music, this.musicEnabled ? this.musicVolume : 0);
    }
    _gain(node, value) {
      if (!node || !this._ctx) return;
      const p = node.gain, t = this._ctx.currentTime;
      if (p.cancelScheduledValues) p.cancelScheduledValues(t);
      if (p.setTargetAtTime) p.setTargetAtTime(value, t, .015);
      else p.value = value;
    }

    /* Feed once per animation frame, after simulation, with that frame's drained events. */
    consume(events, world) {
      if (this._disposed) return;
      events = Array.isArray(events) ? events : [];
      world = world || {};
      const phase = world.phase || 'playing';
      if (phase === 'paused' || phase === 'menu' || phase === 'ready' || (this._doc && this._doc.hidden)) {
        this.stop(); return;
      }
      const c = this._ctx;
      this._now = c ? c.currentTime : this._clock();
      this._budget = 24;
      const canPlay = this.enabled && this._unlocked && c && c.state !== 'closed';
      if (canPlay && c.state === 'suspended' && c.resume && !this._resuming) {
        this._resuming = true;
        Promise.resolve(c.resume()).catch(() => {}).finally(() => { this._resuming = false; });
      }
      if (phase !== 'playing') {
        this._playing = false; this._nextStep = null; this._stopVoices('music');
      } else this._playing = true;
      // Urgent cues get voice budget before plentiful shot/hit events. Never mutate caller data.
      const pending = events.filter(e => e && typeof e.type === 'string').map(e => this._canonical(e))
        .sort((a, b) => (priority[b.type] || 0) - (priority[a.type] || 0)).slice(0, 160);
      for (const e of pending) {
        if (!(e.type in gap)) continue;
        const key = e.type === 'fire' ? 'shot' : e.type;
        if (this._now - (this._last[key] === undefined ? -Infinity : this._last[key]) < gap[e.type]) continue;
        this._last[key] = this._now;
        this._haptic(e);
        if (canPlay && this.volume > 0) {
          this._currentPriority = priority[e.type] || 1;
          this._sound(e, world);
        }
      }
      if (canPlay && this._playing && this.musicEnabled && this.musicVolume > 0 && this.volume > 0) this._score(world);
    }

    _canonical(event) {
      // Adapt to the team's emitted names, including duplicate semantic events.
      const aliases = { shieldBreak: 'shield-break', bossEnter: 'spawn', bossDown: 'kill',
        burst: 'implosion', slice: 'orbit', 'wall-bounce': 'chain' };
      const type = event.type === 'upgrade' && event.kind ? 'upgrade-picked' : aliases[event.type];
      return type ? Object.assign({}, event, { type }) : event;
    }

    _sound(e, world) {
      const t = this._now, pan = clamp((finite(e.x, 240) - 240) / 300, -.75, .75);
      const tone = (f, end, duration, vol, type, delay) => this._tone(f, end, duration, vol, type || 'sine', pan, t + (delay || 0));
      const noise = (duration, vol, filter, freq, delay) => this._noise(duration, vol, filter, freq, pan, t + (delay || 0));
      switch (e.type) {
        case 'shot': case 'fire':
          tone(1100, 360, .045, .055, 'triangle'); break;
        case 'hit':
          if(e.critical){tone(690+Math.min(300,finite(e.chain,0)*7),230,.058,.11,'triangle');noise(.035,.10,'bandpass',2100);}
          else if (e.kind === 'shield' || e.kind === 'guard') tone(940, 650, .055, .07);
          else { tone(190, 90, .035, .11, 'triangle'); noise(.021, .07, 'highpass', 1800); }
          break;
        case 'kill': {
          tone(e.kind === 'queen' ? 90 : 130+(world.run?Math.min(90,finite(world.combo,0)*3):0), 36, .14, .3);
          noise(.1, .22, 'lowpass', 1600);
          const combo = finite(world.combo, 0), milestone = Math.floor(combo / 5);
          if (milestone > this._lastCombo && this._now - (this._last.combo || -Infinity) > .35) {
            this._lastCombo = milestone; this._last.combo = this._now;
            const notes = [587.33, 698.46, 880, 1046.5];
            tone(notes[Math.min(milestone - 1, 3)], null, .11, .075, 'sine', .03);
          }
          if (combo < 5) this._lastCombo = 0;
          break;
        }
        case 'player-hit':
          tone(170, 42, .25, .42, 'triangle');
          noise(.14, .28, 'bandpass', 420);
          tone(110, 70, .09, .16, 'sine', .12); break;
        case 'graze':
          tone(920, 1550, .075, .065); break;
        case 'pickup':
          if (/health|heal|heart|hp/.test(e.kind || '')) {
            tone(523.25, 659.25, .12, .12); tone(783.99, null, .15, .09, 'sine', .08);
          } else {
            tone(880, 1320, .095, .1); tone(1760, null, .06, .035, 'sine', .035);
          }
          break;
        case 'wave-start':
          tone(293.66, null, .12, .11, 'triangle'); tone(440, null, .15, .1, 'triangle', .09); break;
        case 'wave-clear':
          [587.33, 698.46, 880].forEach((n, i) => tone(n, null, .19, .09, 'sine', i * .07)); break;
        case 'upgrade':
          [293.66, 440, 587.33].forEach((n, i) => tone(n, null, .3, .09, 'triangle', i * .055)); break;
        case 'upgrade-picked':
          tone(440, 660, .11, .14); tone(880, null, .19, .1, 'sine', .05); break;
        case 'skill':
          this._skill(e.kind || (world.player && world.player.weapon), pan, t); break;
        case 'secondary':
          if (e.kind === 'ricochet') tone(780, 1170, .07, .055, 'triangle');
          else if (e.kind === 'implosion') tone(170, 95, .15, .1);
          else noise(.075, .07, 'bandpass', 1900);
          break;
        case 'bank-hit': tone(1760, 1320, .06, .075); break;
        case 'skill-empty': tone(220, 160, .085, .055, 'triangle'); break;
        case 'leak':
          tone(392, 261.63, .14, .13, 'triangle'); tone(196, null, .15, .1, 'sine', .12); break;
        case 'shield-break':
          noise(.13, .23, 'highpass', 1800);
          tone(e.kind === 'player' ? 660 : 980, 180, .19, .15, 'triangle'); break;
        case 'support': tone(440, 520, .09, .035); break;
        case 'chain':
          tone(1300, 2100, .07, .09, 'triangle'); tone(900, null, .07, .04, 'sine', .035); break;
        case 'orbit':
          noise(.08, .12, 'bandpass', 2700); tone(540, 980, .1, .065, 'triangle'); break;
        case 'implosion':
          tone(230, 38, .2, .29); noise(.1, .17, 'lowpass', 600, .12); break;
        case 'telegraph':
          tone(587.33, 554.37, .085, .085, 'triangle'); tone(587.33, null, .085, .075, 'triangle', .14); break;
        case 'bossPhase':
          tone(73.42, 55, .42, .24); tone(293.66, 277.18, .13, .12, 'triangle', .07);
          tone(293.66, null, .15, .12, 'triangle', .25); break;
        case 'shield':
          tone(660, 300, .13, .12); tone(990, 450, .08, .06); break;
        case 'heal': tone(330, 494, .16, .055); break;
        case 'blast':
          tone(95, 28, .2, .27); noise(.14, .2, 'lowpass', 1300); break;
        case 'attack':
          tone(290, 200, .055, .04, 'triangle'); break;
        case 'spawn':
          if (e.kind === 'queen') tone(98, 73.42, .45, .15); break;
        case 'victory':
          [293.66, 369.99, 440, 587.33].forEach((n, i) => tone(n, null, .55, .12, 'triangle', i * .11));
          tone(146.83, null, .65, .17, 'sine', .2); break;
        case 'defeat':
          [293.66, 261.63, 220, 146.83].forEach((n, i) => tone(n, n * .98, .35, .12, 'triangle', i * .14)); break;
      }
    }

    _skill(kind, pan, t) {
      if (kind === 'ricochet') {
        [880, 1174.66, 1760, 2349.32].forEach((n, i) => this._tone(n, n * 1.08, .18, .12, 'triangle', i % 2 ? .5 : -.5, t + i * .045));
        this._noise(.11, .18, 'highpass', 2400, pan, t);
      } else if (kind === 'orbit') {
        this._tone(150, 720, .3, .2, 'triangle', pan, t);
        this._noise(.25, .2, 'bandpass', 1700, pan, t);
        this._tone(1100, 560, .18, .12, 'sine', -pan, t + .2);
      } else {
        this._tone(300, 35, .22, .25, 'sine', pan, t);
        this._noise(.2, .15, 'lowpass', 700, pan, t);
        this._tone(70, 22, .45, .4, 'sine', 0, t + .19);
        this._noise(.2, .25, 'lowpass', 1500, 0, t + .19);
      }
    }

    _haptic(e) {
      const bridge = this._bridge || root.Virus2Haptics;
      const native = bridge && typeof bridge.pulse === 'function';
      if (!this.hapticsEnabled || (!native && (!this._nav || typeof this._nav.vibrate !== 'function'))) return;
      let pattern;
      if (e.type === 'player-hit') pattern = [28, 35, 18];
      else if (e.type === 'skill') pattern = e.kind === 'implosion' ? [12, 50, 30] : e.kind === 'orbit' ? [16, 20, 16] : [8, 16, 8, 16, 8];
      else if (e.type === 'victory') pattern = [18, 55, 18, 55, 30];
      else if (e.type === 'defeat') pattern = [35];
      else if (e.type === 'upgrade-picked') pattern = [14];
      else if (e.type === 'leak') pattern = [12, 30, 8];
      else if (e.type === 'shield-break' && e.kind === 'player') pattern = [10, 20, 10];
      else if (e.type === 'pickup') pattern = [5];
      else if (e.type === 'kill' && /queen|boss/.test(e.kind || '')) pattern = [25, 35, 25];
      else return; // No vibration on every bullet or every normal kill.
      const urgent = e.type === 'player-hit' || e.type === 'skill';
      if (this._now - this._lastHaptic < (urgent ? .09 : .22)) return;
      this._lastHaptic = this._now;
      try {
        if (native) bridge.pulse(Math.min(70, Math.max(...pattern.filter((_, i) => i % 2 === 0))));
        else this._nav.vibrate(pattern);
      } catch (_) {}
    }
    _cancelVibration() {
      try {
        const bridge = this._bridge || root.Virus2Haptics;
        if (bridge && typeof bridge.pulse === 'function') bridge.pulse(0);
        else if (this._nav && typeof this._nav.vibrate === 'function') this._nav.vibrate(0);
      } catch (_) {}
    }

    /* Original 16-step pentatonic score. Scheduled from the game loop, never a background interval. */
    _score(world) {
      const c = this._ctx, t = c.currentTime;
      const enemies = Array.isArray(world.enemies) ? world.enemies : [];
      const boss = enemies.some(e => e.type === 'queen');
      const intensity = clamp(enemies.length / 12 + finite(world.combo, 0) / 80, 0, 1);
      const bpm = boss ? 124 : 108 + Math.min(12, finite(world.wave, 0) * 2);
      const interval = 60 / bpm / 2;
      if (this._nextStep === null || this._nextStep < t - .25) this._nextStep = t + .015;
      let scheduled = 0;
      while (this._nextStep < t + .10 && scheduled++ < 2) {
        this._currentPriority = 0;
        const when = Math.max(t, this._nextStep), s = this._step % 16;
        const bar = Math.floor(this._step / 16) % 4;
        const bass = [73.42, 73.42, 58.27, 65.41][bar];
        if (s === 0 || s === 8) {
          this._tone(110, 35, .14, .5, 'sine', 0, when, 'music');
          this._tone(bass, null, .22, .23, 'triangle', -.08, when, 'music');
        }
        if (s === 4 || s === 12) this._noise(.085, .24, 'bandpass', 1800, .12, when, 'music');
        if (intensity > .35 && s % 4 === 2) this._noise(.035, .1, 'highpass', 6500, -.2, when, 'music');
        if (s % 4 === 0) {
          const motif = [293.66, 440, 349.23, 523.25, 440, 349.23, 293.66, 261.63];
          const note = motif[(s / 4 + bar * 2) % motif.length] * (boss ? .5 : 1);
          this._tone(note, null, .25, .095, 'sine', s < 8 ? -.3 : .3, when + .025, 'music');
          this._tone(note * 2, null, .1, .018, 'sine', s < 8 ? -.3 : .3, when + .025, 'music');
        }
        this._step++; this._nextStep += interval;
      }
    }

    _allow(bus) {
      if (!this._ctx || this._budget <= 0 || !this.enabled || this._disposed) return false;
      if (this._voices.size >= this._maxVoices) {
        let victim = null;
        for (const v of this._voices) if (v.priority < this._currentPriority && (!victim || v.priority < victim.priority)) victim = v;
        if (!victim) return false;
        this._endVoice(victim);
      }
      this._budget--;
      return true;
    }
    _route(source, duration, volume, pan, start, bus, filter) {
      const c = this._ctx, envelope = c.createGain();
      const target = bus === 'music' ? this._music : this._fx;
      const nodes = [source, envelope];
      let tail = source;
      if (filter) { source.connect(filter); tail = filter; nodes.push(filter); }
      tail.connect(envelope);
      if (c.createStereoPanner) {
        const panner = c.createStereoPanner(); panner.pan.value = clamp(pan, -1, 1);
        envelope.connect(panner); panner.connect(target); nodes.push(panner);
      } else envelope.connect(target);
      const amp = clamp(volume, .0001, .8), attack = Math.min(.008, duration * .2);
      envelope.gain.setValueAtTime(.0001, start);
      envelope.gain.linearRampToValueAtTime(amp, start + attack);
      envelope.gain.exponentialRampToValueAtTime(.0001, start + duration);
      const v = { source, nodes, bus: bus || 'sfx', priority: bus === 'music' ? 0 : this._currentPriority };
      this._voices.add(v);
      source.onended = () => this._cleanup(v);
      return v;
    }
    _tone(freq, end, duration, volume, type, pan, start, bus) {
      if (!this._allow(bus)) return;
      let voice;
      try {
        const c = this._ctx, osc = c.createOscillator();
        osc.type = type || 'sine';
        osc.frequency.setValueAtTime(clamp(freq, 20, 12000), start);
        if (end != null) osc.frequency.exponentialRampToValueAtTime(clamp(end, 20, 12000), start + duration);
        voice = this._route(osc, duration, volume, pan, start, bus);
        osc.start(start); osc.stop(start + duration + .015);
      } catch (_) { if (voice) this._endVoice(voice); }
    }
    _noise(duration, volume, filterType, frequency, pan, start, bus) {
      if (!this._allow(bus)) return;
      let voice;
      try {
        const c = this._ctx, src = c.createBufferSource();
        src.buffer = this._noiseBuffer;
        const filter = c.createBiquadFilter(); filter.type = filterType;
        filter.frequency.value = frequency; filter.Q.value = filterType === 'bandpass' ? .7 : .2;
        voice = this._route(src, duration, volume, pan, start, bus, filter);
        this._noiseOffset = (this._noiseOffset + .071) % .2;
        src.start(start, this._noiseOffset); src.stop(start + duration + .015);
      } catch (_) { if (voice) this._endVoice(voice); }
    }
    _cleanup(v) {
      if (!this._voices.delete(v)) return;
      for (const node of v.nodes) { try { node.disconnect(); } catch (_) {} }
    }
    _endVoice(v) {
      try { v.source.stop(); } catch (_) {}
      this._cleanup(v);
    }
    _stopVoices(bus) {
      for (const v of Array.from(this._voices)) if (!bus || v.bus === bus) this._endVoice(v);
    }
    stop() {
      this._playing = false; this._nextStep = null; this._step = 0;
      this._last = Object.create(null); this._lastHaptic = -Infinity; this._lastCombo = 0;
      this._stopVoices(); this._cancelVibration();
      // Keep already-authorized context reusable. No scheduled source or timer survives.
    }
    dispose() {
      if (this._disposed) return;
      this.stop(); this._disposed = true;
      if (this._doc && this._doc.removeEventListener) this._doc.removeEventListener('visibilitychange', this._onHidden);
      if (this._window && this._window.removeEventListener) this._window.removeEventListener('blur', this._onBlur);
      if (this._ctx && this._ctx.close) { try { Promise.resolve(this._ctx.close()).catch(() => {}); } catch (_) {} }
      this._ctx = null; this._unlocked = false;
    }
    getState() {
      return {
        supported: !!this._factory, unlocked: this._unlocked, enabled: this.enabled,
        musicEnabled: this.musicEnabled, hapticsEnabled: this.hapticsEnabled,
        activeVoices: this._voices.size, playing: this._playing, disposed: this._disposed
      };
    }
  }
  V2.Audio = VirusAudio;
  if (typeof module !== 'undefined' && module.exports) module.exports = VirusAudio;
})(typeof globalThis !== 'undefined' ? globalThis : this);
