/**
 * Lucky Sudoku - Gentle Cozy Web Audio Sound Effects (Zero external audio files)
 */
(function (global) {
  'use strict';

  let ctx = null;
  let enabled = true;

  function ensureContext() {
    if (!enabled) return null;
    if (!ctx) {
      const AudioCtx = global.AudioContext || global.webkitAudioContext;
      if (!AudioCtx) return null;
      ctx = new AudioCtx();
    }
    if (ctx.state === 'suspended') {
      ctx.resume().catch(() => {});
    }
    return ctx;
  }

  function playTone(freq, duration, type, volume, delay) {
    const audio = ensureContext();
    if (!audio) return;
    const now = audio.currentTime + (delay || 0);
    const osc = audio.createOscillator();
    const gain = audio.createGain();
    osc.type = type || 'sine';
    osc.frequency.setValueAtTime(freq, now);

    gain.gain.setValueAtTime(0.0001, now);
    gain.gain.exponentialRampToValueAtTime(volume || 0.08, now + 0.012);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + duration);

    osc.connect(gain);
    gain.connect(audio.destination);
    osc.start(now);
    osc.stop(now + duration + 0.02);
  }

  const Sound = {
    setEnabled(val) {
      enabled = Boolean(val);
    },
    click() {
      playTone(540, 0.055, 'triangle', 0.06, 0);
    },
    place() {
      playTone(587.33, 0.08, 'triangle', 0.08, 0);
      playTone(880, 0.09, 'sine', 0.05, 0.035);
    },
    note() {
      playTone(720, 0.045, 'sine', 0.045, 0);
    },
    erase() {
      playTone(340, 0.06, 'triangle', 0.05, 0);
    },
    error() {
      playTone(230, 0.12, 'sawtooth', 0.05, 0);
      playTone(185, 0.16, 'sawtooth', 0.05, 0.09);
    },
    hint() {
      playTone(659.25, 0.09, 'sine', 0.07, 0);
      playTone(783.99, 0.09, 'sine', 0.07, 0.07);
      playTone(1046.5, 0.14, 'sine', 0.07, 0.14);
    },
    unitComplete() {
      playTone(523.25, 0.09, 'triangle', 0.07, 0);
      playTone(659.25, 0.09, 'triangle', 0.07, 0.06);
      playTone(783.99, 0.12, 'triangle', 0.07, 0.12);
    },
    pet() {
      playTone(520, 0.07, 'sine', 0.07, 0);
      playTone(740, 0.1, 'sine', 0.07, 0.06);
    },
    win() {
      const notes = [523.25, 659.25, 783.99, 1046.5, 987.77, 1046.5];
      const times = [0, 0.09, 0.18, 0.27, 0.4, 0.5];
      notes.forEach((f, idx) => {
        playTone(f, idx === notes.length - 1 ? 0.35 : 0.12, 'triangle', 0.09, times[idx]);
      });
    },
  };

  global.LuckySound = Sound;
})(typeof window !== 'undefined' ? window : globalThis);
