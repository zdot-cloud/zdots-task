import type { AlarmSoundPreset } from '../types/task';

let sharedAudioCtx: AudioContext | null = null;

function getAudioContext(): AudioContext | null {
  if (typeof window === 'undefined') return null;
  const AudioCtx =
    window.AudioContext ||
    (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
  if (!AudioCtx) return null;

  if (!sharedAudioCtx) {
    sharedAudioCtx = new AudioCtx();
  }
  if (sharedAudioCtx.state === 'suspended') {
    sharedAudioCtx.resume().catch(() => {});
  }
  return sharedAudioCtx;
}

export function unlockAudioContext(): void {
  const ctx = getAudioContext();
  if (ctx && ctx.state === 'suspended') {
    ctx.resume().catch(() => {});
  }
}

function playTone(
  ctx: AudioContext,
  freq: number,
  startOffset: number,
  duration: number,
  peakGain: number,
  type: OscillatorType = 'sine',
  detune = 0
): void {
  const now = ctx.currentTime + startOffset;
  const osc = ctx.createOscillator();
  const gain = ctx.createGain();
  const filter = ctx.createBiquadFilter();

  osc.type = type;
  osc.frequency.setValueAtTime(freq, now);
  osc.detune.setValueAtTime(detune, now);

  filter.type = 'lowpass';
  filter.frequency.setValueAtTime(2400, now);
  filter.Q.setValueAtTime(0.7, now);

  gain.gain.setValueAtTime(0.0001, now);
  gain.gain.linearRampToValueAtTime(Math.max(peakGain, 0.0002), now + 0.035);
  gain.gain.exponentialRampToValueAtTime(0.0001, now + duration);

  osc.connect(filter);
  filter.connect(gain);
  gain.connect(ctx.destination);

  osc.start(now);
  osc.stop(now + duration + 0.05);
}

export function playGentleAlarm(preset: AlarmSoundPreset, volume = 0.45): void {
  const ctx = getAudioContext();
  if (!ctx) return;

  const v = Math.max(0.05, Math.min(1, volume)) * 0.24;

  if (preset === 'soft-chime') {
    // Warm C5 -> E5 -> G5 -> C6 gentle chime
    const notes = [
      { freq: 523.25, delay: 0, dur: 1.5, gain: v },
      { freq: 659.25, delay: 0.22, dur: 1.5, gain: v * 0.9 },
      { freq: 783.99, delay: 0.44, dur: 1.8, gain: v * 0.85 },
      { freq: 1046.5, delay: 0.72, dur: 2.0, gain: v * 0.45 },
    ];
    for (const n of notes) {
      playTone(ctx, n.freq, n.delay, n.dur, n.gain, 'sine');
      playTone(ctx, n.freq * 2, n.delay, n.dur * 0.55, n.gain * 0.14, 'sine');
    }
    return;
  }

  if (preset === 'morning-dew') {
    // Delicate glassy pentatonic droplet bell
    const notes = [
      { freq: 783.99, delay: 0, dur: 1.35, gain: v * 0.85 },
      { freq: 659.25, delay: 0.28, dur: 1.35, gain: v * 0.75 },
      { freq: 987.77, delay: 0.58, dur: 1.9, gain: v * 0.8 },
    ];
    for (const n of notes) {
      playTone(ctx, n.freq, n.delay, n.dur, n.gain, 'sine');
      playTone(ctx, n.freq, n.delay, n.dur * 0.7, n.gain * 0.25, 'triangle', 3);
    }
    return;
  }

  // 'calm-pulse': two ultra-soft ambient breathing chords
  const pulse = (offset: number) => {
    playTone(ctx, 349.23, offset, 1.4, v * 0.75, 'sine'); // F4
    playTone(ctx, 523.25, offset + 0.04, 1.5, v * 0.65, 'sine'); // C5
    playTone(ctx, 440.0, offset + 0.08, 1.4, v * 0.45, 'sine'); // A4
  };
  pulse(0);
  pulse(1.1);
}
