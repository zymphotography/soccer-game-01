// All sound is synthesized with WebAudio: no audio files, no network. Each effect
// is one small function so the game can stay silent until the first user gesture
// (browsers block audio before that) and silent again when muted.
export function createSound() {
  let ctx = null;
  let muted = false;
  let cheerNodes = [];

  function context() {
    if (ctx) return ctx;
    try {
      const AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return null;
      ctx = new AC();
    } catch {
      ctx = null;
    }
    return ctx;
  }

  function tone(freqFrom, freqTo, seconds, type, gain) {
    if (muted) return;
    const ac = context();
    if (!ac) return;
    try {
      const osc = ac.createOscillator();
      const amp = ac.createGain();
      const now = ac.currentTime;
      osc.type = type;
      osc.frequency.setValueAtTime(freqFrom, now);
      osc.frequency.exponentialRampToValueAtTime(Math.max(1, freqTo), now + seconds);
      amp.gain.setValueAtTime(gain, now);
      amp.gain.exponentialRampToValueAtTime(0.001, now + seconds);
      osc.connect(amp);
      amp.connect(ac.destination);
      osc.start(now);
      osc.stop(now + seconds + 0.02);
    } catch {
      // Audio is decoration; a failure here must never break the game.
    }
  }

  function noise(seconds, gain, filterFreq) {
    if (muted) return;
    const ac = context();
    if (!ac) return;
    try {
      const len = Math.floor(ac.sampleRate * seconds);
      const buffer = ac.createBuffer(1, len, ac.sampleRate);
      const data = buffer.getChannelData(0);
      for (let i = 0; i < len; i += 1) data[i] = (Math.random() * 2 - 1) * (1 - i / len);
      const src = ac.createBufferSource();
      src.buffer = buffer;
      const filter = ac.createBiquadFilter();
      filter.type = 'bandpass';
      filter.frequency.value = filterFreq;
      const amp = ac.createGain();
      amp.gain.value = gain;
      src.connect(filter);
      filter.connect(amp);
      amp.connect(ac.destination);
      src.start();
      cheerNodes.push(src);
    } catch {
      // See above.
    }
  }

  return {
    unlock() {
      const ac = context();
      if (ac && ac.state === 'suspended') ac.resume().catch(() => {});
    },
    toggleMute() {
      muted = !muted;
      if (muted) {
        for (const n of cheerNodes) {
          try {
            n.stop();
          } catch {
            // Already stopped.
          }
        }
        cheerNodes = [];
      }
      return muted;
    },
    get muted() {
      return muted;
    },
    // A soft thump for a pass.
    pass() {
      tone(180, 70, 0.09, 'sine', 0.25);
    },
    // A harder thump for a shot.
    shoot() {
      tone(220, 55, 0.16, 'sine', 0.4);
      noise(0.08, 0.12, 900);
    },
    // A short click for a tackle.
    tackle() {
      tone(320, 200, 0.05, 'square', 0.1);
    },
    // Two blasts for a goal, one long blast for full time.
    whistle(long) {
      tone(2350, 2350, long ? 0.9 : 0.28, 'square', 0.12);
      if (!long) setTimeout(() => tone(2350, 2350, 0.28, 'square', 0.12), 320);
    },
    // The crowd: a swell of filtered noise after a goal.
    cheer() {
      noise(1.6, 0.35, 700);
      noise(1.2, 0.22, 1400);
    },
  };
}
