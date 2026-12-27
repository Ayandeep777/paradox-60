// Synthesized spatial-feeling Web Audio API engine (zero external audio dependencies)
export class SoundEngine {
  private ctx: AudioContext | null = null;
  private masterGain: GainNode | null = null;
  private droneOsc: OscillatorNode | null = null;
  private droneGain: GainNode | null = null;
  private muted = false;
  private initialized = false;
  private lastStepTime = 0;
  private lastAlarmBeep = -1;

  unlock() {
    if (this.initialized) {
      if (this.ctx?.state === 'suspended') {
        void this.ctx.resume();
      }
      return;
    }
    const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    if (!AudioCtx) return;

    const ctx = new AudioCtx();
    const master = ctx.createGain();
    master.gain.value = this.muted ? 0 : 0.42;
    master.connect(ctx.destination);

    // Low deep-sea hull drone
    const osc = ctx.createOscillator();
    osc.type = 'sawtooth';
    osc.frequency.value = 46;
    const filter = ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.value = 95;
    const dGain = ctx.createGain();
    dGain.gain.value = 0.14;
    osc.connect(filter);
    filter.connect(dGain);
    dGain.connect(master);
    osc.start();

    this.ctx = ctx;
    this.masterGain = master;
    this.droneOsc = osc;
    this.droneGain = dGain;
    this.initialized = true;
  }

  setMuted(muted: boolean) {
    this.muted = muted;
    if (this.masterGain && this.ctx) {
      this.masterGain.gain.setTargetAtTime(muted ? 0 : 0.42, this.ctx.currentTime, 0.04);
    }
  }

  getMuted() {
    return this.muted;
  }

  private playTone(
    freq: number,
    duration: number,
    type: OscillatorType = 'sine',
    volume = 0.2,
    endFreq?: number
  ) {
    if (!this.ctx || !this.masterGain || this.muted) return;
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, now);
    if (endFreq !== undefined) {
      osc.frequency.exponentialRampToValueAtTime(Math.max(20, endFreq), now + duration);
    }
    gain.gain.setValueAtTime(0.001, now);
    gain.gain.linearRampToValueAtTime(volume, now + 0.012);
    gain.gain.exponentialRampToValueAtTime(0.0008, now + duration);
    osc.connect(gain);
    gain.connect(this.masterGain);
    osc.start(now);
    osc.stop(now + duration + 0.02);
  }

  private playNoise(duration: number, filterFreq: number, volume = 0.15, q = 1.2) {
    if (!this.ctx || !this.masterGain || this.muted) return;
    const sampleRate = this.ctx.sampleRate;
    const length = Math.floor(sampleRate * duration);
    const buffer = this.ctx.createBuffer(1, length, sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < length; i++) {
      data[i] = Math.random() * 2 - 1;
    }
    const src = this.ctx.createBufferSource();
    src.buffer = buffer;
    const filter = this.ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.value = filterFreq;
    filter.Q.value = q;
    const gain = this.ctx.createGain();
    const now = this.ctx.currentTime;
    gain.gain.setValueAtTime(0.001, now);
    gain.gain.linearRampToValueAtTime(volume, now + 0.02);
    gain.gain.exponentialRampToValueAtTime(0.001, now + duration);
    src.connect(filter);
    filter.connect(gain);
    gain.connect(this.masterGain);
    src.start(now);
  }

  stepFootstep(speedRatio: number) {
    if (!this.ctx || this.muted) return;
    const now = this.ctx.currentTime;
    const interval = 0.44 - Math.min(0.14, speedRatio * 0.1);
    if (now - this.lastStepTime < interval) return;
    this.lastStepTime = now;
    // Metallic grated floor thud + faint click
    this.playTone(92 + Math.random() * 14, 0.08, 'triangle', 0.14, 42);
    this.playNoise(0.045, 1600 + Math.random() * 400, 0.045, 3);
  }

  playSwitch(on = true) {
    this.playTone(on ? 520 : 320, 0.09, 'square', 0.1, on ? 760 : 210);
    this.playNoise(0.06, 2200, 0.07, 4);
  }

  playPlate(active: boolean) {
    this.playTone(active ? 290 : 180, 0.14, 'sine', 0.16, active ? 420 : 140);
  }

  playDoorOpen() {
    this.playNoise(0.95, 780, 0.16, 0.8);
    this.playTone(86, 0.65, 'sawtooth', 0.11, 52);
  }

  playBeep(correct = true) {
    this.playTone(correct ? 880 : 180, correct ? 0.08 : 0.24, correct ? 'sine' : 'sawtooth', 0.14);
  }

  playClueChime() {
    this.playTone(587.3, 0.28, 'sine', 0.16);
    setTimeout(() => this.playTone(880, 0.42, 'triangle', 0.14), 90);
  }

  playParadox() {
    this.playTone(150, 0.35, 'sawtooth', 0.24, 52);
    this.playNoise(0.28, 1200, 0.18, 2.5);
  }

  playRewind() {
    this.playTone(140, 0.85, 'sawtooth', 0.16, 1280);
    this.playNoise(0.85, 2400, 0.18, 1.4);
  }

  playLaunch() {
    this.playNoise(2.8, 320, 0.28, 0.7);
    this.playTone(62, 2.2, 'sawtooth', 0.22, 165);
  }

  updateAmbient(loopTime: number, playing: boolean) {
    if (!this.ctx || !this.droneGain || !this.droneOsc) return;
    const danger = playing && loopTime >= 50;
    const targetVol = danger ? 0.24 : 0.12;
    this.droneGain.gain.setTargetAtTime(targetVol, this.ctx.currentTime, 0.15);
    this.droneOsc.frequency.setTargetAtTime(danger ? 56 : 44, this.ctx.currentTime, 0.25);

    if (danger) {
      const sec = Math.floor(loopTime);
      if (sec !== this.lastAlarmBeep) {
        this.lastAlarmBeep = sec;
        const urgency = (loopTime - 50) / 10;
        this.playTone(620 + urgency * 260, 0.13, 'square', 0.08 + urgency * 0.06);
      }
    } else {
      this.lastAlarmBeep = -1;
    }
  }

  dispose() {
    try {
      this.droneOsc?.stop();
      void this.ctx?.close();
    } catch {
      // ignore close errors
    }
  }
}
