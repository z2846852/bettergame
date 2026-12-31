/*
 * 圈地 (CLAIM) — tiny synthesized sound kit. No files, no network.
 * All notes are generated with WebAudio oscillators; the context is created
 * lazily on the first user gesture so mobile autoplay policies are respected.
 */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.BoxedSound = factory();
})(typeof globalThis !== 'undefined' ? globalThis : this, function () {
  'use strict';

  var ac = null;
  var master = null;
  var enabled = true;

  function ensure() {
    if (ac) return ac;
    var Ctor = typeof window !== 'undefined' && (window.AudioContext || window.webkitAudioContext);
    if (!Ctor) return null;
    try {
      ac = new Ctor();
      master = ac.createGain();
      master.gain.value = 0.9;
      master.connect(ac.destination);
    } catch (err) {
      ac = null;
    }
    return ac;
  }

  function unlock() {
    var ctx = ensure();
    if (ctx && ctx.state === 'suspended') {
      try { ctx.resume(); } catch (err) { /* ignore */ }
    }
  }

  function setEnabled(value) {
    enabled = !!value;
    if (enabled) unlock();
  }

  function suspend() {
    if (ac && ac.state === 'running') {
      try { ac.suspend(); } catch (err) { /* ignore */ }
    }
  }

  function resume() {
    if (ac && enabled && ac.state === 'suspended') {
      try { ac.resume(); } catch (err) { /* ignore */ }
    }
  }

  function note(freq, delay, dur, type, peak, slideTo) {
    if (!enabled) return;
    var ctx = ensure();
    if (!ctx) return;
    if (ctx.state === 'suspended') { try { ctx.resume(); } catch (err) { /* ignore */ } }
    var now = ctx.currentTime + delay;
    var osc = ctx.createOscillator();
    var gain = ctx.createGain();
    osc.type = type || 'sine';
    osc.frequency.setValueAtTime(freq, now);
    if (slideTo) osc.frequency.exponentialRampToValueAtTime(slideTo, now + dur);
    gain.gain.setValueAtTime(0.0001, now);
    gain.gain.exponentialRampToValueAtTime(peak || 0.07, now + 0.012);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + dur);
    osc.connect(gain);
    gain.connect(master);
    osc.start(now);
    osc.stop(now + dur + 0.03);
  }

  var PENTA = [0, 2, 4, 7, 9];

  /** One soft tick per placed edge. */
  function tick() {
    note(720, 0, 0.035, 'triangle', 0.035, 520);
  }

  /** A claimed box. `index` is the streak position (1-based): higher = brighter. */
  function claim(index) {
    var i = Math.max(0, Math.min(15, (index || 1) - 1));
    var semis = PENTA[i % PENTA.length] + 12 * Math.floor(i / PENTA.length);
    var freq = 392 * Math.pow(2, semis / 12);
    note(freq, 0, 0.22, 'sine', 0.105);
    note(freq * 2, 0.005, 0.12, 'triangle', 0.028);
  }

  function ui() {
    note(340, 0, 0.05, 'triangle', 0.045);
  }

  function deny() {
    note(180, 0, 0.09, 'square', 0.03, 140);
  }

  function win() {
    var seq = [523.25, 659.25, 783.99, 1046.5];
    for (var i = 0; i < seq.length; i++) note(seq[i], i * 0.095, 0.34, 'sine', 0.09);
    note(1046.5, 0.38, 0.6, 'triangle', 0.035);
    note(783.99, 0.38, 0.6, 'sine', 0.035);
  }

  function lose() {
    var seq = [392, 329.63, 261.63];
    for (var i = 0; i < seq.length; i++) note(seq[i], i * 0.14, 0.36, 'triangle', 0.075);
  }

  function draw() {
    note(440, 0, 0.25, 'sine', 0.06);
    note(440, 0.16, 0.28, 'sine', 0.05);
  }

  /** A loop just closed; louder loops get a brighter chord. */
  function close(gained) {
    var step = Math.max(0, Math.min(4, Math.floor((gained || 1) / 3)));
    note(392 * Math.pow(2, step / 12), 0, 0.2, 'sine', 0.09);
    note(587 * Math.pow(2, step / 12), 0.03, 0.18, 'triangle', 0.04);
  }

  function hurt() {
    note(220, 0, 0.16, 'sawtooth', 0.06, 90);
    note(110, 0.05, 0.24, 'triangle', 0.07);
  }

  function cut() {
    note(880, 0, 0.05, 'square', 0.04, 320);
    note(320, 0.05, 0.12, 'sawtooth', 0.045);
  }

  function start() {
    note(392, 0, 0.12, 'triangle', 0.06);
    note(587, 0.1, 0.22, 'sine', 0.08);
  }

  return {
    unlock: unlock,
    setEnabled: setEnabled,
    isEnabled: function () { return enabled; },
    suspend: suspend,
    resume: resume,
    tick: tick,
    claim: claim,
    ui: ui,
    deny: deny,
    win: win,
    lose: lose,
    draw: draw,
    close: close,
    hurt: hurt,
    cut: cut,
    start: start,
  };
});
