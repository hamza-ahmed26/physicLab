"use strict";

/* Procedural Web Audio Sound Engine for Tactile 3D Lab Gameplay */
window.LabAudio = (() => {
  let ctx = null;
  let enabled = true;

  function ensureCtx() {
    if (!enabled) return null;
    if (!ctx) {
      const AC = window.AudioContext || window.webkitAudioContext;
      if (AC) ctx = new AC();
    }
    if (ctx && ctx.state === 'suspended') {
      ctx.resume().catch(() => {});
    }
    return ctx;
  }

  function tone(freq, dur, type = 'sine', vol = 0.08, slideTo = null) {
    const c = ensureCtx();
    if (!c) return;
    const now = c.currentTime;
    const osc = c.createOscillator();
    const gain = c.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, now);
    if (slideTo) osc.frequency.exponentialRampToValueAtTime(slideTo, now + dur);
    gain.gain.setValueAtTime(0.0001, now);
    gain.gain.exponentialRampToValueAtTime(vol, now + 0.008);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + dur);
    osc.connect(gain);
    gain.connect(c.destination);
    osc.start(now);
    osc.stop(now + dur + 0.01);
  }

  return {
    isEnabled: () => enabled,
    setEnabled(v) { enabled = !!v; },
    playClick() { tone(420, 0.045, 'triangle', 0.09, 180); },
    playKnob() { tone(680, 0.025, 'sine', 0.05, 520); },
    playPlug() { tone(240, 0.07, 'triangle', 0.11, 480); },
    playUnplug() { tone(360, 0.06, 'sine', 0.07, 170); },
    playBeep() { tone(1040, 0.09, 'sine', 0.06); },
    playWarn() { tone(150, 0.18, 'sawtooth', 0.06, 110); },
    playSuccess() {
      const c = ensureCtx();
      if (!c) return;
      [523.25, 659.25, 783.99, 1046.5].forEach((f, idx) => {
        setTimeout(() => tone(f, 0.16, 'triangle', 0.07), idx * 75);
      });
    }
  };
})();
