/* Each pose occupies 256 × 220 px. The two atlas rows share the same sole anchor. */
(function () {
  'use strict';

  const poses = new Image();
  poses.src = './assets/lucky/lucky-poses.png';

  // Positions are palm top-left coordinates on the pose, before responsive scaling.
  function palm(offset, x, y, opacity) {
    return { offset, left: (100 * x / 256) + '%', top: (100 * y / 220) + '%', opacity };
  }

  const clips = {
    Petting: {
      duration: 1680,
      hand: [
        palm(0,    162, 0, 0),
        palm(0.12, 154, 1, 0.62),
        palm(0.24, 144, 7, 1),
        palm(0.40, 131, 12, 1),
        palm(0.55, 144, 7, 1),
        palm(0.71, 132, 12, 1),
        palm(0.81, 143, 7, 1),
        palm(0.91, 151, 2, 0.55),
        palm(1,    160, 0, 0),
      ],
      body: [
        { offset: 0, backgroundPositionY: '0%', easing: 'step-end' },
        { offset: 0.24, backgroundPositionY: '100%', easing: 'step-end' },
        { offset: 0.86, backgroundPositionY: '0%', easing: 'step-end' },
        { offset: 1, backgroundPositionY: '0%', easing: 'step-end' },
      ],
      stillHand: [palm(0, 141, 8, 0), palm(0.24, 141, 8, 1),
                  palm(0.81, 141, 8, 1), palm(1, 141, 8, 0)],
    },
  };

  class LuckyPet {
    constructor(button) {
      this.button = button;
      this.body = button.querySelector('.lucky-sprite');
      this.hand = button.querySelector('.lucky-hand');
      button.dataset.luckyState = 'Idle';
    }

    play(name) {
      const clip = clips[name];
      if (!clip || this.button.dataset.luckyState !== 'Idle') return false;
      this.button.dataset.luckyState = name;
      this.run(clip);
      return true;
    }

    async run(clip) {
      const animations = [];
      try {
        // The first tap can arrive before either transparent layer has decoded.
        await Promise.all([poses.decode(), this.hand.decode()]);
        const reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
        const duration = reduced ? Math.min(clip.duration, 650) : clip.duration;
        if (clip.body) {
          animations.push(this.body.animate(clip.body, { duration }));
        }
        if (clip.hand) {
          const frames = reduced && clip.stillHand ? clip.stillHand : clip.hand;
          animations.push(this.hand.animate(frames, { duration }));
        }
        await Promise.all(animations.map(animation => animation.finished));
      } catch (error) {
        if (error.name !== 'AbortError') console.warn('Lucky 动画无法播放', error);
      } finally {
        animations.forEach(animation => animation.cancel());
        this.button.dataset.luckyState = 'Idle';
      }
    }
  }

  window.LuckyPet = LuckyPet;
})();
