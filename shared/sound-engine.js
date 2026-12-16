/* ==========================================================================
   SHARED/SOUND-ENGINE.JS — Web Audio API voetstap-, sprong- & klikgeluiden
   ========================================================================== */
class WalkSoundEngine {
  constructor() {
    this.ctx = null;
    this.masterGain = null;
    this.hallConvolver = null;
    this.hallWetGain = null;
    this.heelStepCount = 0;
  }

  unlock() {
    if (!this.ctx) {
      const AudioCtx = window.AudioContext || window.webkitAudioContext;
      if (!AudioCtx) return;
      this.ctx = new AudioCtx();

      const compressor = this.ctx.createDynamicsCompressor();
      compressor.threshold.setValueAtTime(-16, this.ctx.currentTime);
      compressor.knee.setValueAtTime(18, this.ctx.currentTime);
      compressor.ratio.setValueAtTime(6, this.ctx.currentTime);
      compressor.attack.setValueAtTime(0.003, this.ctx.currentTime);
      compressor.release.setValueAtTime(0.14, this.ctx.currentTime);

      this.masterGain = this.ctx.createGain();
      this.masterGain.gain.setValueAtTime(0.75, this.ctx.currentTime);

      compressor.connect(this.masterGain);
      this.masterGain.connect(this.ctx.destination);
      this.compressor = compressor;

      this.hallConvolver = this.ctx.createConvolver();
      this.hallConvolver.buffer = this.createWideHallImpulse(1.28, 3.05);

      const hallFilter = this.ctx.createBiquadFilter();
      hallFilter.type = 'bandpass';
      hallFilter.frequency.setValueAtTime(1450, this.ctx.currentTime);
      hallFilter.Q.setValueAtTime(0.65, this.ctx.currentTime);

      this.hallWetGain = this.ctx.createGain();
      this.hallWetGain.gain.setValueAtTime(0.28, this.ctx.currentTime);

      this.hallConvolver.connect(hallFilter);
      hallFilter.connect(this.hallWetGain);
      this.hallWetGain.connect(this.compressor);
    }

    if (this.ctx && this.ctx.state === 'suspended') {
      this.ctx.resume();
    }
  }

  createWideHallImpulse(durationSec, decayPower) {
    const rate = this.ctx.sampleRate;
    const length = Math.floor(rate * durationSec);
    const impulse = this.ctx.createBuffer(2, length, rate);

    const earlyReflections = [
      { time: 0.036, gainL: 0.56, gainR: 0.20 },
      { time: 0.055, gainL: 0.20, gainR: 0.54 },
      { time: 0.090, gainL: 0.36, gainR: 0.35 },
      { time: 0.135, gainL: 0.24, gainR: 0.26 },
      { time: 0.182, gainL: 0.16, gainR: 0.15 }
    ];

    for (let ch = 0; ch < 2; ch++) {
      const data = impulse.getChannelData(ch);

      for (let i = 0; i < length; i++) {
        const t = i / length;
        if (i < rate * 0.024) {
          data[i] = 0;
          continue;
        }
        const env = Math.pow(1 - t, decayPower);
        data[i] = (Math.random() * 2 - 1) * env * 0.32;
      }

      earlyReflections.forEach(ref => {
        const idx = Math.floor(ref.time * rate);
        if (idx < length) {
          const g = ch === 0 ? ref.gainL : ref.gainR;
          data[idx] += g;
          if (idx + 1 < length) data[idx + 1] -= g * 0.5;
        }
      });
    }

    return impulse;
  }

  playCarouselClick() {
    if (!this.ctx || this.ctx.state !== 'running') return;

    const now = this.ctx.currentTime;
    const duration = 0.014;

    const bufferSize = Math.floor(this.ctx.sampleRate * duration);
    const buffer = this.ctx.createBuffer(1, bufferSize, this.ctx.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < bufferSize; i++) {
      const env = Math.pow(1 - i / bufferSize, 3.2);
      data[i] = (Math.random() * 2 - 1) * env;
    }

    const noise = this.ctx.createBufferSource();
    noise.buffer = buffer;

    const filter = this.ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.setValueAtTime(2100, now);
    filter.Q.setValueAtTime(2.4, now);

    const gain = this.ctx.createGain();
    gain.gain.setValueAtTime(0.08, now);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + duration);

    noise.connect(filter);
    filter.connect(gain);
    gain.connect(this.compressor);

    noise.start(now);
  }

  playDryStep(isLeftFoot = true, volumeScale = 1.0) {
    if (!this.ctx || this.ctx.state !== 'running') return;

    const now = this.ctx.currentTime;
    const pitchMult = isLeftFoot ? 0.96 : 1.04;

    const bodyOsc = this.ctx.createOscillator();
    bodyOsc.type = 'sine';
    bodyOsc.frequency.setValueAtTime(145 * pitchMult, now);
    bodyOsc.frequency.exponentialRampToValueAtTime(48 * pitchMult, now + 0.062);

    const bodyGain = this.ctx.createGain();
    bodyGain.gain.setValueAtTime(0.15 * volumeScale, now);
    bodyGain.gain.exponentialRampToValueAtTime(0.0001, now + 0.068);

    bodyOsc.connect(bodyGain);
    bodyGain.connect(this.compressor);
    bodyOsc.start(now);
    bodyOsc.stop(now + 0.072);

    const gritDur = 0.048;
    const bufferSize = Math.floor(this.ctx.sampleRate * gritDur);
    const buffer = this.ctx.createBuffer(1, bufferSize, this.ctx.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < bufferSize; i++) {
      const env = Math.pow(1 - i / bufferSize, 2.4);
      data[i] = (Math.random() * 2 - 1) * env;
    }

    const noise = this.ctx.createBufferSource();
    noise.buffer = buffer;

    const bandpass = this.ctx.createBiquadFilter();
    bandpass.type = 'bandpass';
    bandpass.frequency.setValueAtTime(1080 * pitchMult, now);
    bandpass.Q.setValueAtTime(1.5, now);

    const gritGain = this.ctx.createGain();
    gritGain.gain.setValueAtTime(0.12 * volumeScale, now);
    gritGain.gain.exponentialRampToValueAtTime(0.0001, now + gritDur);

    noise.connect(bandpass);
    bandpass.connect(gritGain);
    gritGain.connect(this.compressor);
    noise.start(now);
  }

  playJumpLanding() {
    if (!this.ctx || this.ctx.state !== 'running') return;

    const now = this.ctx.currentTime;

    const lowpass = this.ctx.createBiquadFilter();
    lowpass.type = 'lowpass';
    lowpass.frequency.setValueAtTime(460, now);
    lowpass.Q.setValueAtTime(0.9, now);
    lowpass.connect(this.compressor);

    const osc1 = this.ctx.createOscillator();
    osc1.type = 'sine';
    osc1.frequency.setValueAtTime(106, now);
    osc1.frequency.exponentialRampToValueAtTime(36, now + 0.095);

    const gain1 = this.ctx.createGain();
    gain1.gain.setValueAtTime(0.20, now);
    gain1.gain.exponentialRampToValueAtTime(0.0001, now + 0.105);

    osc1.connect(gain1);
    gain1.connect(lowpass);
    osc1.start(now);
    osc1.stop(now + 0.11);

    const t2 = now + 0.018;
    const osc2 = this.ctx.createOscillator();
    osc2.type = 'sine';
    osc2.frequency.setValueAtTime(98, t2);
    osc2.frequency.exponentialRampToValueAtTime(34, t2 + 0.09);

    const gain2 = this.ctx.createGain();
    gain2.gain.setValueAtTime(0.15, t2);
    gain2.gain.exponentialRampToValueAtTime(0.0001, t2 + 0.10);

    osc2.connect(gain2);
    gain2.connect(lowpass);
    osc2.start(t2);
    osc2.stop(t2 + 0.105);

    const dur = 0.065;
    const bufSize = Math.floor(this.ctx.sampleRate * dur);
    const buf = this.ctx.createBuffer(1, bufSize, this.ctx.sampleRate);
    const data = buf.getChannelData(0);
    for (let i = 0; i < bufSize; i++) {
      data[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / bufSize, 2.2);
    }

    const noise = this.ctx.createBufferSource();
    noise.buffer = buf;

    const nGain = this.ctx.createGain();
    nGain.gain.setValueAtTime(0.11, now);
    nGain.gain.exponentialRampToValueAtTime(0.0001, now + dur);

    noise.connect(nGain);
    nGain.connect(lowpass);
    noise.start(now);
  }

  playHallHeelStep(isLeftFoot = true, paceNorm = 0) {
    if (!this.ctx || this.ctx.state !== 'running') return;

    const now = this.ctx.currentTime;
    this.heelStepCount = (this.heelStepCount + 1) % 12;

    const profiles = [
      { tipFreq: 1920, clickFreq: 3250, q: 3.4, toeMix: 0.90, weight: 1.00 },
      { tipFreq: 1640, clickFreq: 2780, q: 2.6, toeMix: 1.12, weight: 0.94 },
      { tipFreq: 2080, clickFreq: 3480, q: 3.8, toeMix: 0.78, weight: 0.96 },
      { tipFreq: 1550, clickFreq: 2560, q: 2.3, toeMix: 1.18, weight: 1.04 },
      { tipFreq: 1840, clickFreq: 3060, q: 3.0, toeMix: 0.95, weight: 0.92 },
      { tipFreq: 1730, clickFreq: 2920, q: 2.9, toeMix: 1.05, weight: 1.02 }
    ];
    const profile = profiles[(this.heelStepCount + (Math.random() > 0.55 ? 1 : 0)) % profiles.length];

    const microPitch = 0.96 + Math.random() * 0.08;
    const speedBrightness = 0.95 + paceNorm * 0.14;
    const pitchMult = (isLeftFoot ? 0.94 : 1.05) * microPitch * speedBrightness;

    const stepAccent = 0.86 + Math.random() * 0.22;
    const energy = (0.26 + paceNorm * 0.12) * profile.weight * stepAccent;

    const hallSendAmount = 0.56 - paceNorm * 0.20;

    const dryNode = this.ctx.createGain();
    dryNode.gain.setValueAtTime(1.0, now);
    dryNode.connect(this.compressor);

    const wetSend = this.ctx.createGain();
    wetSend.gain.setValueAtTime(hallSendAmount, now);
    wetSend.connect(this.hallConvolver);

    const panner = this.ctx.createStereoPanner ? this.ctx.createStereoPanner() : null;
    if (panner) {
      const panSpread = (isLeftFoot ? -0.17 : 0.17) + (Math.random() - 0.5) * 0.05;
      panner.pan.setValueAtTime(panSpread, now);
      panner.connect(dryNode);
      panner.connect(wetSend);
    }
    const outNode = panner || dryNode;

    const tipOsc = this.ctx.createOscillator();
    tipOsc.type = this.heelStepCount % 3 === 0 ? 'sine' : 'triangle';
    tipOsc.frequency.setValueAtTime(profile.tipFreq * pitchMult, now);
    tipOsc.frequency.exponentialRampToValueAtTime(480 * pitchMult, now + 0.015);

    const tipGain = this.ctx.createGain();
    tipGain.gain.setValueAtTime(0.22 * energy, now);
    tipGain.gain.exponentialRampToValueAtTime(0.0001, now + 0.018);

    tipOsc.connect(tipGain);
    tipGain.connect(outNode);
    tipOsc.start(now);
    tipOsc.stop(now + 0.022);

    const clickDur = 0.013;
    const clickBufSize = Math.floor(this.ctx.sampleRate * clickDur);
    const clickBuf = this.ctx.createBuffer(1, clickBufSize, this.ctx.sampleRate);
    const clickData = clickBuf.getChannelData(0);
    for (let i = 0; i < clickBufSize; i++) {
      const env = Math.pow(1 - i / clickBufSize, 3.4);
      clickData[i] = (Math.random() * 2 - 1) * env;
    }

    const clickNoise = this.ctx.createBufferSource();
    clickNoise.buffer = clickBuf;

    const clickFilter = this.ctx.createBiquadFilter();
    clickFilter.type = 'bandpass';
    clickFilter.frequency.setValueAtTime(profile.clickFreq * pitchMult, now);
    clickFilter.Q.setValueAtTime(profile.q, now);

    const clickGain = this.ctx.createGain();
    clickGain.gain.setValueAtTime(0.24 * energy, now);
    clickGain.gain.exponentialRampToValueAtTime(0.0001, now + clickDur);

    clickNoise.connect(clickFilter);
    clickFilter.connect(clickGain);
    clickGain.connect(outNode);
    clickNoise.start(now);

    const floorOsc = this.ctx.createOscillator();
    floorOsc.type = 'sine';
    floorOsc.frequency.setValueAtTime((195 + paceNorm * 22) * pitchMult, now);
    floorOsc.frequency.exponentialRampToValueAtTime(68 * pitchMult, now + 0.036);

    const floorGain = this.ctx.createGain();
    floorGain.gain.setValueAtTime((0.18 - paceNorm * 0.04) * energy, now);
    floorGain.gain.exponentialRampToValueAtTime(0.0001, now + 0.04);

    floorOsc.connect(floorGain);
    floorGain.connect(outNode);
    floorOsc.start(now);
    floorOsc.stop(now + 0.045);

    const toeJitter = (Math.random() - 0.5) * 0.007;
    const toeDelay = Math.max(0.011, 0.050 - paceNorm * 0.036 + toeJitter);
    const toeTime = now + toeDelay;

    const toeOsc = this.ctx.createOscillator();
    toeOsc.type = 'sine';
    toeOsc.frequency.setValueAtTime((780 + Math.random() * 90) * pitchMult, toeTime);
    toeOsc.frequency.exponentialRampToValueAtTime(270 * pitchMult, toeTime + 0.018);

    const toeGain = this.ctx.createGain();
    toeGain.gain.setValueAtTime((0.13 - paceNorm * 0.04) * energy * profile.toeMix, toeTime);
    toeGain.gain.exponentialRampToValueAtTime(0.0001, toeTime + 0.022);

    toeOsc.connect(toeGain);
    toeGain.connect(outNode);
    toeOsc.start(toeTime);
    toeOsc.stop(toeTime + 0.026);
  }
}

const soundEngine = new WalkSoundEngine();
