(function () {
  'use strict';

  const width = 256;
  const height = 220;
  const frameTime = 350;
  const headOffset = [0, -2, -4, 2];
  const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)');

  function loadImage(src) {
    return new Promise(resolve => {
      const image = new Image();
      image.onload = () => resolve(image);
      image.onerror = () => resolve(null);
      image.src = src;
    });
  }

  const posesReady = loadImage('./assets/lucky/lucky-poses.png');
  const handReady = loadImage('./assets/lucky/lucky-hand.png');

  const clips = {
    Petting: {
      duration: 1680,
      closedFrom: 0.24,
      closedUntil: 0.86,
      // Fraction of clip, palm x/y in sprite pixels, opacity.
      hand: [
        [0, 162, 0, 0], [0.12, 154, 1, 0.62], [0.24, 144, 7, 1],
        [0.40, 131, 12, 1], [0.55, 144, 7, 1], [0.71, 132, 12, 1],
        [0.81, 143, 7, 1], [0.91, 151, 2, 0.55], [1, 160, 0, 0],
      ],
      stillHand: [[0, 141, 8, 0], [0.24, 141, 8, 1], [0.81, 141, 8, 1], [1, 141, 8, 0]],
    },
  };

  function drawHand(ctx, image, frames, progress, dy) {
    const next = frames.findIndex(frame => frame[0] > progress);
    if (next < 1) return;
    const a = frames[next - 1];
    const b = frames[next];
    const t = (progress - a[0]) / (b[0] - a[0]);
    ctx.globalAlpha = a[3] + (b[3] - a[3]) * t;
    ctx.drawImage(image, Math.round(a[1] + (b[1] - a[1]) * t),
      dy + Math.round(a[2] + (b[2] - a[2]) * t));
    ctx.globalAlpha = 1;
  }

  class LuckyPet {
    constructor(button) {
      this.button = button;
      this.button.dataset.luckyState = 'Idle';
      this.tick = this.tick.bind(this);
      this.ready = posesReady.then(poses => {
        if (!poses) return false;
        const poster = button.querySelector('[data-lucky-body]');
        const canvas = document.createElement('canvas');
        canvas.width = width;
        canvas.height = height;
        canvas.className = poster.className;
        canvas.setAttribute('aria-hidden', 'true');
        this.ctx = canvas.getContext('2d');
        if (!this.ctx) return false;

        this.poses = poses;
        this.origin = performance.now();
        this.tick(); // Paint the dog before replacing the visible poster.
        poster.replaceWith(canvas);
        reducedMotion.addEventListener('change', () => this.tick());
        return true;
      });
    }

    play(name) {
      const clip = clips[name];
      if (!clip || this.button.dataset.luckyState !== 'Idle') return false;
      this.button.dataset.luckyState = name;
      Promise.all([this.ready, handReady]).then(([ready, hand]) => {
        if (!ready || !hand) {
          this.button.dataset.luckyState = 'Idle';
          return;
        }
        this.action = { clip, hand, start: performance.now() };
        this.tick();
      });
      return true;
    }

    tick() {
      clearTimeout(this.timer);
      cancelAnimationFrame(this.raf);
      const now = performance.now();
      const elapsed = now - this.origin;
      const still = reducedMotion.matches;
      const frame = still ? 0 : Math.floor(elapsed / frameTime) % headOffset.length;
      let progress = 0;
      let row = 0;
      if (this.action) {
        const { clip, start } = this.action;
        progress = (now - start) / (still ? Math.min(650, clip.duration) : clip.duration);
        if (progress >= 1) {
          this.action = null;
          this.button.dataset.luckyState = 'Idle';
        } else if (progress >= clip.closedFrom && progress < clip.closedUntil) {
          row = 1;
        }
      }

      // Both layers use one coordinate system and are painted in the same frame.
      this.ctx.clearRect(0, 0, width, height);
      this.ctx.drawImage(this.poses, frame * width, row * height, width, height, 0, 0, width, height);
      if (this.action) {
        const { clip, hand } = this.action;
        drawHand(this.ctx, hand, still ? clip.stillHand : clip.hand, progress, headOffset[frame]);
        this.raf = requestAnimationFrame(this.tick);
      } else if (!still) {
        this.timer = setTimeout(this.tick, frameTime - elapsed % frameTime);
      }
    }
  }

  window.LuckyPet = LuckyPet;
})();
