import * as THREE from 'three';
import { WIND_DIR, sampleWindGust } from './windField.js';

/**
 * Create a warm, misty primordial-forest stereo impulse response for ConvolverNode.
 * Progressive low-pass damping across the 3.0s tail yields lush damp-canopy reflections
 * without metallic ringing.
 */
function createForestImpulseBuffer(ctx, duration = 3.0) {
  const sampleRate = ctx.sampleRate;
  const length = Math.floor(sampleRate * duration);
  const buffer = ctx.createBuffer(2, length, sampleRate);
  const preDelaySamples = Math.floor(sampleRate * 0.022);

  for (let ch = 0; ch < 2; ch++) {
    const data = buffer.getChannelData(ch);
    let lpState = 0;
    let seed = ch === 0 ? 133791 : 482917;

    const nextRand = () => {
      seed = (seed * 1664525 + 1013904223) >>> 0;
      return (seed / 0xffffffff) * 2 - 1;
    };

    for (let i = 0; i < length; i++) {
      if (i < preDelaySamples) {
        data[i] = 0;
        continue;
      }
      const t = (i - preDelaySamples) / (length - preDelaySamples);
      // Soft attack envelope into warm exponential canyon decay
      const attack = Math.min(1, (i - preDelaySamples) / (sampleRate * 0.045));
      const decay = Math.pow(1 - t, 2.75) * Math.exp(-t * 2.2);

      // Progressive air absorption: late tail becomes progressively darker & mossier
      const alpha = THREE.MathUtils.lerp(0.24, 0.045, Math.min(1, t * 1.15));
      const white = nextRand();
      lpState += alpha * (white - lpState);

      data[i] = lpState * attack * decay * 0.62;
    }
  }

  return buffer;
}

/**
 * Create an 8-second stereo seamless pink-noise buffer (Paul Kellet 7-stage filter)
 * with equal-power loop boundary crossfade so wind loops cleanly with zero clicks.
 */
function createSeamlessPinkNoiseBuffer(ctx, duration = 8.0) {
  const sampleRate = ctx.sampleRate;
  const length = Math.floor(sampleRate * duration);
  const fadeSamples = Math.floor(sampleRate * 0.55);
  const totalGen = length + fadeSamples;
  const buffer = ctx.createBuffer(2, length, sampleRate);

  for (let ch = 0; ch < 2; ch++) {
    const raw = new Float32Array(totalGen);
    let b0 = 0, b1 = 0, b2 = 0, b3 = 0, b4 = 0, b5 = 0, b6 = 0;
    let seed = ch === 0 ? 918273 : 271828;

    const nextRand = () => {
      seed = (seed * 1664525 + 1013904223) >>> 0;
      return (seed / 0xffffffff) * 2 - 1;
    };

    for (let i = 0; i < totalGen; i++) {
      const white = nextRand();
      b0 = 0.99886 * b0 + white * 0.0555179;
      b1 = 0.99332 * b1 + white * 0.0750759;
      b2 = 0.96900 * b2 + white * 0.1538520;
      b3 = 0.86650 * b3 + white * 0.3104856;
      b4 = 0.55000 * b4 + white * 0.5329522;
      b5 = -0.7616 * b5 - white * 0.0168980;
      const pink = (b0 + b1 + b2 + b3 + b4 + b5 + b6 + white * 0.5362) * 0.11;
      b6 = white * 0.115926;
      raw[i] = Math.max(-1, Math.min(1, pink));
    }

    // Equal-power crossfade tail back onto head for seamless loop wrap
    const data = buffer.getChannelData(ch);
    for (let i = 0; i < length; i++) {
      if (i < fadeSamples) {
        const u = i / fadeSamples;
        const wHead = Math.sin(u * Math.PI * 0.5);
        const wTail = Math.cos(u * Math.PI * 0.5);
        data[i] = raw[i] * wHead + raw[length + i] * wTail;
      } else {
        data[i] = raw[i];
      }
    }
  }

  return buffer;
}

function clamp01(v) {
  return Math.max(0, Math.min(1, v));
}

function smoothstep(edge0, edge1, x) {
  const t = clamp01((x - edge0) / (edge1 - edge0));
  return t * t * (3 - 2 * t);
}

/**
 * Ori-inspired Primordial Forest Soundscape Engine:
 *
 * 1. Sweeping orchestral BGM (`The_Ancient_Canopy.mp3`) processed with:
 *    - Gentle dynamics leveling so climaxes feel lush rather than harsh
 *    - Acoustic Depth-of-Field (camera zoom/preset shapes warmth, presence, and forest reverb)
 *    - Time-of-Day moonlit tonal softening at night
 *    - Breathing-Gap Loop (6.5-9.5s natural forest silence between track cycles)
 * 2. Procedural Living Forest Ambience (100% Web Audio, zero external files):
 *    - Dual-layer Canopy Swell + Stereo-Panning Leaf Rustle bound directly to `windField`
 *    - Subtle moss-hollow air bed
 *    - Restrained distant valley bird calls by day / dawn / dusk
 *    - Delicate stereo bell-crickets / tree-crickets at night & midnight
 * 3. Glacial Orchestral Energy Envelope (`musicBreath`, 2.4s-3.6s time constants):
 *    - Smoothly drives gentle +5%-14% atmospheric glow swells with zero strobing or flicker.
 */
export function createForestAudio({
  bgmUrl = './audio/the-ancient-canopy.mp3',
  defaultBgmVolume = 0.75,
  defaultAmbienceVolume = 0.8
} = {}) {
  let ctx = null;
  let initialized = false;
  let enabled = false;
  let bgmVolume = defaultBgmVolume;
  let ambienceVolume = defaultAmbienceVolume;

  // BGM element & playback timers
  let bgmAudio = null;
  let bgmHasStartedOnce = false;
  let inBreathingGap = false;
  let bgmStartTimer = null;
  let breathingGapTimer = null;
  let pauseTimer = null;

  // Web Audio nodes
  let masterGain = null;
  let masterLimiter = null;
  let forestReverb = null;

  let bgmDepthFilter = null;
  let bgmDepthGain = null;
  let bgmFadeGain = null;
  let bgmUserGain = null;
  let bgmReverbSend = null;
  let bgmAnalyser = null;
  let freqData = null;

  let ambienceBus = null;
  let ambienceWetBus = null;
  let canopyFilter = null;
  let canopyGain = null;
  let leafFilter = null;
  let leafPanner = null;
  let leafGain = null;
  let airBedGain = null;
  let bioDryBus = null;
  let bioWetBus = null;

  // Glacial orchestral breathing envelope (guaranteed strobe-free!)
  let fastEnv = 0;
  let slowEnv = 0;
  let musicBreath = 0;

  // Wildlife schedulers (seconds until next organic call)
  let nextBirdTimer = 4.5;
  let nextCricketLeftTimer = 2.2;
  let nextCricketRightTimer = 4.1;

  // Cached latest scene state for smooth real-time synthesis
  let lastNightFactor = 0;
  let lastOpenness = 0.6;

  function clearTimers() {
    if (bgmStartTimer !== null) {
      clearTimeout(bgmStartTimer);
      bgmStartTimer = null;
    }
    if (breathingGapTimer !== null) {
      clearTimeout(breathingGapTimer);
      breathingGapTimer = null;
    }
    if (pauseTimer !== null) {
      clearTimeout(pauseTimer);
      pauseTimer = null;
    }
  }

  function scheduleBreathingGapRestart() {
    if (!enabled) return;
    inBreathingGap = true;
    const now = ctx.currentTime;
    bgmFadeGain.gain.cancelScheduledValues(now);
    bgmFadeGain.gain.setValueAtTime(Math.max(0.0001, bgmFadeGain.gain.value), now);
    bgmFadeGain.gain.exponentialRampToValueAtTime(0.0001, now + 0.6);

    // 6.5 - 9.5 seconds of pure forest wind & wildlife breathing before next piano intro
    const gapMs = 6500 + Math.random() * 3000;
    breathingGapTimer = setTimeout(() => {
      breathingGapTimer = null;
      if (!enabled || !bgmAudio || !ctx) return;
      inBreathingGap = false;
      startBgmPlayback(true, 2.5);
    }, gapMs);
  }

  function startBgmPlayback(fromStart = false, fadeDuration = 2.4, delaySec = 0) {
    if (!bgmAudio || !ctx || !enabled) return;
    if (fromStart) {
      try {
        bgmAudio.currentTime = 0;
      } catch {
        // Ignore seek errors before metadata loads
      }
    }

    const now = ctx.currentTime;
    bgmFadeGain.gain.cancelScheduledValues(now);
    bgmFadeGain.gain.setValueAtTime(Math.max(0.0001, bgmFadeGain.gain.value), now);

    // Must be called synchronously inside user click for iOS Safari / mobile WebView unlock!
    const playPromise = bgmAudio.play();
    const scheduleFade = () => {
      if (!enabled || !ctx) return;
      const t = ctx.currentTime;
      bgmFadeGain.gain.cancelScheduledValues(t);
      const startVal = Math.max(0.0001, bgmFadeGain.gain.value);
      bgmFadeGain.gain.setValueAtTime(startVal, t);
      if (delaySec > 0) {
        bgmFadeGain.gain.setValueAtTime(startVal, t + delaySec);
      }
      bgmFadeGain.gain.linearRampToValueAtTime(1.0, t + delaySec + fadeDuration);
    };

    if (playPromise && typeof playPromise.then === 'function') {
      playPromise.then(scheduleFade).catch(() => {
        // Graceful fallback if browser blocks playback transiently
      });
    } else {
      scheduleFade();
    }
  }

  function initAudioGraph() {
    if (initialized) return true;
    const AudioCtx = window.AudioContext || window.webkitAudioContext;
    if (!AudioCtx) return false;

    ctx = new AudioCtx();

    // Master limiter + soft master fade gain
    masterLimiter = ctx.createDynamicsCompressor();
    masterLimiter.threshold.value = -8;
    masterLimiter.knee.value = 18;
    masterLimiter.ratio.value = 3;
    masterLimiter.attack.value = 0.02;
    masterLimiter.release.value = 0.28;

    masterGain = ctx.createGain();
    masterGain.gain.value = 0.0001;

    masterLimiter.connect(masterGain);
    masterGain.connect(ctx.destination);

    // Shared lush primordial-canopy reverb
    forestReverb = ctx.createConvolver();
    forestReverb.buffer = createForestImpulseBuffer(ctx, 3.0);
    const reverbReturnGain = ctx.createGain();
    reverbReturnGain.gain.value = 0.85;
    forestReverb.connect(reverbReturnGain);
    reverbReturnGain.connect(masterLimiter);

    // =========================================================================
    // 1. BGM PROCESSING CHAIN (The_Ancient_Canopy.mp3)
    // =========================================================================
    bgmAudio = new Audio();
    bgmAudio.src = bgmUrl;
    bgmAudio.preload = 'auto';
    bgmAudio.playsInline = true;
    bgmAudio.setAttribute('playsinline', '');
    bgmAudio.loop = false;
    bgmAudio.addEventListener('ended', scheduleBreathingGapRestart);

    const bgmSource = ctx.createMediaElementSource(bgmAudio);

    // Subtle highpass clears sub-70Hz mud so deep forest canopy wind breathes cleanly underneath
    const bgmSubClean = ctx.createBiquadFilter();
    bgmSubClean.type = 'highpass';
    bgmSubClean.frequency.value = 68;
    bgmSubClean.Q.value = 0.65;

    // Gentle orchestral leveling keeps epic choruses warm & enveloping instead of startling
    const bgmComp = ctx.createDynamicsCompressor();
    bgmComp.threshold.value = -18;
    bgmComp.knee.value = 22;
    bgmComp.ratio.value = 2.6;
    bgmComp.attack.value = 0.035;
    bgmComp.release.value = 0.36;

    // Acoustic Depth-of-Field lowpass filter (warm misty focus when zoomed into macro logs!)
    bgmDepthFilter = ctx.createBiquadFilter();
    bgmDepthFilter.type = 'lowpass';
    bgmDepthFilter.frequency.value = 14500;
    bgmDepthFilter.Q.value = 0.62;

    bgmDepthGain = ctx.createGain();
    bgmDepthGain.gain.value = 0.94;

    bgmFadeGain = ctx.createGain();
    bgmFadeGain.gain.value = 0.0001;

    bgmUserGain = ctx.createGain();
    bgmUserGain.gain.value = mapBgmVolume(bgmVolume);

    // Forest mist reverb send (rises softly in macro / moonlit night)
    bgmReverbSend = ctx.createGain();
    bgmReverbSend.gain.value = 0.14;

    // Slow analyser tapped post-fader so muted/gap state cleanly relaxes breathing to 0
    bgmAnalyser = ctx.createAnalyser();
    bgmAnalyser.fftSize = 512;
    bgmAnalyser.smoothingTimeConstant = 0.94;
    freqData = new Uint8Array(bgmAnalyser.frequencyBinCount);

    bgmSource.connect(bgmSubClean);
    bgmSubClean.connect(bgmComp);
    bgmComp.connect(bgmDepthFilter);
    bgmDepthFilter.connect(bgmDepthGain);
    bgmDepthGain.connect(bgmFadeGain);
    bgmFadeGain.connect(bgmUserGain);

    bgmUserGain.connect(masterLimiter);
    bgmUserGain.connect(bgmAnalyser);
    bgmUserGain.connect(bgmReverbSend);
    bgmReverbSend.connect(forestReverb);

    // =========================================================================
    // 2. PROCEDURAL LIVING FOREST AMBIENCE (WIND + AIR BED + WILDLIFE)
    // =========================================================================
    ambienceBus = ctx.createGain();
    ambienceBus.gain.value = mapAmbienceVolume(ambienceVolume);
    ambienceBus.connect(masterLimiter);

    ambienceWetBus = ctx.createGain();
    ambienceWetBus.gain.value = mapAmbienceVolume(ambienceVolume);
    ambienceWetBus.connect(forestReverb);

    const pinkNoiseBuffer = createSeamlessPinkNoiseBuffer(ctx, 8.0);

    // 2A. Deep Canopy Swell ("树冠松涛风声")
    const canopySrc = ctx.createBufferSource();
    canopySrc.buffer = pinkNoiseBuffer;
    canopySrc.loop = true;

    canopyFilter = ctx.createBiquadFilter();
    canopyFilter.type = 'bandpass';
    canopyFilter.frequency.value = 230;
    canopyFilter.Q.value = 0.85;

    canopyGain = ctx.createGain();
    canopyGain.gain.value = 0.001;

    const canopyRevSend = ctx.createGain();
    canopyRevSend.gain.value = 0.28;

    canopySrc.connect(canopyFilter);
    canopyFilter.connect(canopyGain);
    canopyGain.connect(ambienceBus);
    canopyGain.connect(canopyRevSend);
    canopyRevSend.connect(ambienceWetBus);
    canopySrc.start();

    // 2B. Traveling Leaf & Fern Rustle ("微风拂叶沙沙声")
    const leafSrc = ctx.createBufferSource();
    leafSrc.buffer = pinkNoiseBuffer;
    leafSrc.loop = true;
    leafSrc.playbackRate.value = 1.07; // Decorrelate phase from canopy layer

    leafFilter = ctx.createBiquadFilter();
    leafFilter.type = 'bandpass';
    leafFilter.frequency.value = 1950;
    leafFilter.Q.value = 1.35;

    // Damp-foliage high-shelf softening prevents harsh digital hiss
    const leafSoftener = ctx.createBiquadFilter();
    leafSoftener.type = 'highshelf';
    leafSoftener.frequency.value = 5200;
    leafSoftener.gain.value = -9;

    leafPanner = ctx.createStereoPanner ? ctx.createStereoPanner() : null;
    leafGain = ctx.createGain();
    leafGain.gain.value = 0.001;

    leafSrc.connect(leafFilter);
    leafFilter.connect(leafSoftener);
    if (leafPanner) {
      leafSoftener.connect(leafPanner);
      leafPanner.connect(leafGain);
    } else {
      leafSoftener.connect(leafGain);
    }
    leafGain.connect(ambienceBus);
    leafSrc.start(0, 3.1);

    // 2C. Subtle Primordial Moss-Hollow Air Bed (continuous gentle forest space)
    const airSrc = ctx.createBufferSource();
    airSrc.buffer = pinkNoiseBuffer;
    airSrc.loop = true;

    const airFilter = ctx.createBiquadFilter();
    airFilter.type = 'lowpass';
    airFilter.frequency.value = 135;
    airFilter.Q.value = 0.7;

    airBedGain = ctx.createGain();
    airBedGain.gain.value = 0.055;

    airSrc.connect(airFilter);
    airFilter.connect(airBedGain);
    airBedGain.connect(ambienceBus);
    airSrc.start(0, 5.4);

    // 2D. Wildlife sub-buses (distant birds & nocturnal bell-crickets)
    bioDryBus = ctx.createGain();
    bioDryBus.gain.value = 0.34;
    bioDryBus.connect(ambienceBus);

    bioWetBus = ctx.createGain();
    bioWetBus.gain.value = 0.82;
    bioWetBus.connect(ambienceWetBus);

    initialized = true;
    return true;
  }

  function mapBgmVolume(v) {
    // Musical gentle curve: 75% default -> ~0.40 comfortable foreground-blended level
    const c = clamp01(v);
    return Math.pow(c, 1.35) * 0.58;
  }

  function mapAmbienceVolume(v) {
    const c = clamp01(v);
    return Math.pow(c, 1.25) * 0.92;
  }

  /**
   * Distant, misty, restrained woodland bird call (3 soft flute-like natural motifs).
   * Heavily reverbed so it echoes from deep across the primordial forest canopy.
   */
  function triggerDistantBirdCall(hour24) {
    if (!ctx || !enabled || ambienceVolume < 0.01) return;
    const now = ctx.currentTime + 0.03;

    const pan = (Math.random() * 2 - 1) * 0.72;
    const panner = ctx.createStereoPanner ? ctx.createStereoPanner() : null;
    if (panner) panner.pan.value = pan;

    const callOut = ctx.createGain();
    // Slightly clearer at misty dawn, very soft at noon/dusk
    const dawnLift = hour24 >= 5.0 && hour24 <= 9.0 ? 1.18 : 0.92;
    const baseAmp = (0.022 + Math.random() * 0.014) * dawnLift;
    callOut.gain.value = baseAmp;

    if (panner) {
      callOut.connect(panner);
      panner.connect(bioDryBus);
      panner.connect(bioWetBus);
    } else {
      callOut.connect(bioDryBus);
      callOut.connect(bioWetBus);
    }

    // Gentle band-limited warmth so notes feel wooden & airy like a distant forest flute
    const motif = Math.floor(Math.random() * 3);
    const basePitch = 1750 + Math.random() * 680; // Pleasant woodland thrush / warbler register

    function playNote(startOffset, duration, startFreq, endFreq, peak = 1.0, vibratoHz = 0) {
      const osc = ctx.createOscillator();
      const osc2 = ctx.createOscillator();
      const g = ctx.createGain();
      const g2 = ctx.createGain();

      osc.type = 'sine';
      osc2.type = 'sine';
      osc.frequency.setValueAtTime(startFreq, now + startOffset);
      osc.frequency.exponentialRampToValueAtTime(endFreq, now + startOffset + duration);

      osc2.frequency.setValueAtTime(startFreq * 2.0, now + startOffset);
      osc2.frequency.exponentialRampToValueAtTime(endFreq * 2.0, now + startOffset + duration);
      g2.gain.value = 0.09;

      if (vibratoHz > 0) {
        const lfo = ctx.createOscillator();
        const lfoGain = ctx.createGain();
        lfo.frequency.value = vibratoHz;
        lfoGain.gain.value = startFreq * 0.014;
        lfo.connect(lfoGain);
        lfoGain.connect(osc.frequency);
        lfo.start(now + startOffset);
        lfo.stop(now + startOffset + duration + 0.06);
      }

      g.gain.setValueAtTime(0.0001, now + startOffset);
      g.gain.linearRampToValueAtTime(peak, now + startOffset + duration * 0.24);
      g.gain.exponentialRampToValueAtTime(0.0001, now + startOffset + duration);

      osc.connect(g);
      osc2.connect(g2);
      g2.connect(g);
      g.connect(callOut);

      osc.start(now + startOffset);
      osc2.start(now + startOffset);
      osc.stop(now + startOffset + duration + 0.06);
      osc2.stop(now + startOffset + duration + 0.06);
    }

    if (motif === 0) {
      // Soft woodland sigh: pure high note gliding gently down a minor third
      playNote(0.0, 0.42, basePitch * 1.12, basePitch * 0.94, 0.95, 5.5);
    } else if (motif === 1) {
      // Classic tranquil two-note sanctuary call (like a distant bush warbler)
      playNote(0.0, 0.24, basePitch * 0.92, basePitch * 0.95, 0.72, 0);
      playNote(0.32, 0.46, basePitch * 1.22, basePitch * 1.14, 1.0, 7.0);
    } else {
      // Delicate 3-note echoing forest cadence
      playNote(0.0, 0.16, basePitch * 1.0, basePitch * 1.12, 0.78, 0);
      playNote(0.22, 0.18, basePitch * 1.24, basePitch * 1.18, 0.92, 0);
      playNote(0.46, 0.34, basePitch * 1.05, basePitch * 0.92, 0.68, 5.0);
    }

    // Auto-disconnect helper graph after completion
    setTimeout(() => {
      try {
        callOut.disconnect();
        if (panner) panner.disconnect();
      } catch {
        // Already disconnected
      }
    }, 1500);
  }

  /**
   * Delicate nocturnal bell-cricket / woodland tree-cricket chirp burst.
   * Warmer 3.4-4.1 kHz register (non-shrill) synced softly with fireflies & glowing Mycena.
   */
  function triggerNightCricketBurst(sideSign) {
    if (!ctx || !enabled || ambienceVolume < 0.01) return;
    const nightWeight = smoothstep(0.25, 0.85, lastNightFactor);
    if (nightWeight < 0.02) return;

    const now = ctx.currentTime + 0.02;
    const closeness = THREE.MathUtils.lerp(1.25, 0.65, lastOpenness);
    const pan = sideSign * (0.28 + Math.random() * 0.42);
    const panner = ctx.createStereoPanner ? ctx.createStereoPanner() : null;
    if (panner) panner.pan.value = pan;

    const chirpOut = ctx.createGain();
    const baseAmp = (0.012 + Math.random() * 0.008) * nightWeight * closeness;
    chirpOut.gain.value = baseAmp;

    const filter = ctx.createBiquadFilter();
    filter.type = 'bandpass';
    const carrierHz = 3450 + Math.random() * 680;
    filter.frequency.value = carrierHz;
    filter.Q.value = 3.6;

    filter.connect(chirpOut);
    if (panner) {
      chirpOut.connect(panner);
      panner.connect(bioDryBus);
      panner.connect(bioWetBus);
    } else {
      chirpOut.connect(bioDryBus);
      chirpOut.connect(bioWetBus);
    }

    const pulseCount = 3 + Math.floor(Math.random() * 3); // 3-5 delicate rhythmic pulses
    const pulseStep = 0.056 + Math.random() * 0.014;
    const totalDur = pulseCount * pulseStep + 0.08;

    const osc = ctx.createOscillator();
    osc.type = 'sine';
    osc.frequency.value = carrierHz;

    // Gentle harmonic shimmer for authentic bell-cricket timbre
    const oscOver = ctx.createOscillator();
    oscOver.type = 'sine';
    oscOver.frequency.value = carrierHz * 1.498;
    const overGain = ctx.createGain();
    overGain.gain.value = 0.16;

    const env = ctx.createGain();
    env.gain.setValueAtTime(0.0001, now);

    for (let i = 0; i < pulseCount; i++) {
      const t0 = now + i * pulseStep;
      const arch = Math.sin(((i + 0.5) / pulseCount) * Math.PI); // Soft swell in center of burst
      const peak = 0.45 + 0.55 * arch;
      env.gain.linearRampToValueAtTime(peak, t0 + 0.014);
      env.gain.exponentialRampToValueAtTime(0.001, t0 + pulseStep * 0.88);
    }
    env.gain.exponentialRampToValueAtTime(0.0001, now + totalDur);

    osc.connect(env);
    oscOver.connect(overGain);
    overGain.connect(env);
    env.connect(filter);

    osc.start(now);
    oscOver.start(now);
    osc.stop(now + totalDur + 0.05);
    oscOver.stop(now + totalDur + 0.05);

    setTimeout(() => {
      try {
        filter.disconnect();
        chirpOut.disconnect();
        if (panner) panner.disconnect();
      } catch {
        // Already disconnected
      }
    }, Math.ceil((totalDur + 0.25) * 1000));
  }

  function setEnabled(nextState) {
    const wantOn = Boolean(nextState);
    if (wantOn === enabled) return enabled;

    if (wantOn) {
      if (!initAudioGraph()) return false;
      clearTimers();
      enabled = true;

      if (ctx.state === 'suspended') {
        ctx.resume().catch(() => {});
      }

      const now = ctx.currentTime;
      masterGain.gain.cancelScheduledValues(now);
      masterGain.gain.setValueAtTime(Math.max(0.0001, masterGain.gain.value), now);
      masterGain.gain.linearRampToValueAtTime(1.0, now + 1.15);

      if (!bgmHasStartedOnce) {
        // Synchronous play() inside user tap unlocks iOS Safari; brief fade hold lets forest breeze rise first
        bgmHasStartedOnce = true;
        inBreathingGap = false;
        bgmFadeGain.gain.setValueAtTime(0.0001, now);
        startBgmPlayback(true, 2.6, 0.28);
      } else if (inBreathingGap) {
        inBreathingGap = false;
        bgmFadeGain.gain.setValueAtTime(0.0001, now);
        startBgmPlayback(true, 2.4, 0.3);
      } else {
        // Resume gracefully right where the user paused
        startBgmPlayback(false, 1.8, 0);
      }
    } else {
      enabled = false;
      clearTimers();
      if (ctx && masterGain) {
        const now = ctx.currentTime;
        masterGain.gain.cancelScheduledValues(now);
        masterGain.gain.setValueAtTime(Math.max(0.0001, masterGain.gain.value), now);
        masterGain.gain.linearRampToValueAtTime(0.0001, now + 0.85);

        pauseTimer = setTimeout(() => {
          pauseTimer = null;
          if (!enabled && bgmAudio && !bgmAudio.paused) {
            bgmAudio.pause();
          }
        }, 920);
      }
    }

    return enabled;
  }

  function toggle() {
    return setEnabled(!enabled);
  }

  function setBgmVolume(v) {
    bgmVolume = clamp01(v);
    if (ctx && bgmUserGain) {
      bgmUserGain.gain.setTargetAtTime(mapBgmVolume(bgmVolume), ctx.currentTime, 0.08);
    }
  }

  function setAmbienceVolume(v) {
    ambienceVolume = clamp01(v);
    if (ctx && ambienceBus) {
      const mapped = mapAmbienceVolume(ambienceVolume);
      ambienceBus.gain.setTargetAtTime(mapped, ctx.currentTime, 0.08);
      if (ambienceWetBus) {
        ambienceWetBus.gain.setTargetAtTime(mapped, ctx.currentTime, 0.08);
      }
    }
  }

  /**
   * Called once per animation frame to bind soundscape parameters to the live 3D forest
   * and return the glacial, zero-strobe `musicBreath` envelope (0..1).
   */
  function update(
    dt,
    {
      elapsed = 0,
      effectiveWind = 1.0,
      cameraDistance = 29.0,
      targetX = 0,
      targetZ = 0,
      nightFactor = 0,
      hour24 = 12.5
    } = {}
  ) {
    lastNightFactor = clamp01(nightFactor);
    // 0 = close macro (2 古树微距 ~16), 1 = expansive bird's-eye (4 林海鸟瞰 ~32+)
    const openness = clamp01((cameraDistance - 14.0) / 19.0);
    lastOpenness = openness;

    if (initialized && ctx && enabled) {
      const now = ctx.currentTime;

      // 1. Acoustic Depth-of-Field + Moonlit Night Tone Shaping on BGM
      const baseCutoff = THREE.MathUtils.lerp(5400, 18500, openness);
      const targetCutoff = baseCutoff * THREE.MathUtils.lerp(1.0, 0.78, lastNightFactor);
      bgmDepthFilter.frequency.setTargetAtTime(targetCutoff, now, 0.22);

      const targetDepthGain = THREE.MathUtils.lerp(0.76, 1.06, openness);
      bgmDepthGain.gain.setTargetAtTime(targetDepthGain, now, 0.22);

      const targetReverbSend =
        THREE.MathUtils.lerp(0.22, 0.09, openness) + lastNightFactor * 0.08;
      bgmReverbSend.gain.setTargetAtTime(targetReverbSend, now, 0.28);

      // 2. Wind-Field Coupled Dual-Layer Forest Breeze (exact lockstep with swaying foliage!)
      const gustCenter = sampleWindGust(targetX, targetZ, elapsed, effectiveWind);
      const gustUpstream = sampleWindGust(
        targetX - WIND_DIR.x * 5.0,
        targetZ - WIND_DIR.y * 5.0,
        elapsed,
        effectiveWind
      );
      const gustDownstream = sampleWindGust(
        targetX + WIND_DIR.x * 5.0,
        targetZ + WIND_DIR.y * 5.0,
        elapsed,
        effectiveWind
      );

      const windActive = effectiveWind > 0.001;
      const normGust = clamp01(gustCenter / 1.65);

      const canopyScale = THREE.MathUtils.lerp(0.84, 1.24, openness);
      const leafScale = THREE.MathUtils.lerp(1.24, 0.74, openness);

      const targetCanopyGain = windActive
        ? (0.045 + Math.pow(normGust, 1.25) * 0.24) * canopyScale
        : 0.0001;
      const targetCanopyFreq = THREE.MathUtils.lerp(175, 430, normGust);

      const targetLeafGain = windActive
        ? (0.012 + Math.pow(normGust, 1.65) * 0.145) * leafScale
        : 0.0001;
      const targetLeafFreq = THREE.MathUtils.lerp(1450, 3150, normGust);

      canopyGain.gain.setTargetAtTime(targetCanopyGain, now, 0.24);
      canopyFilter.frequency.setTargetAtTime(targetCanopyFreq, now, 0.24);

      leafGain.gain.setTargetAtTime(targetLeafGain, now, 0.2);
      leafFilter.frequency.setTargetAtTime(targetLeafFreq, now, 0.2);

      // Stereo drift follows the traveling breeze wave across the clearing
      if (leafPanner) {
        const panBias = THREE.MathUtils.clamp((gustDownstream - gustUpstream) * 0.55, -0.42, 0.42);
        leafPanner.pan.setTargetAtTime(panBias, now, 0.28);
      }

      // 3. Restrained Daytime Distant Bird Calls vs Nocturnal Bell-Crickets
      if (lastNightFactor < 0.42) {
        nextBirdTimer -= dt;
        if (nextBirdTimer <= 0) {
          triggerDistantBirdCall(hour24);
          const isDawn = hour24 >= 5.0 && hour24 <= 9.0;
          nextBirdTimer = isDawn ? 9.5 + Math.random() * 7.5 : 13.5 + Math.random() * 11.5;
        }
      } else {
        // Keep ready for next dawn without piling up
        nextBirdTimer = Math.max(nextBirdTimer, 3.5);
      }

      if (lastNightFactor > 0.25) {
        nextCricketLeftTimer -= dt;
        if (nextCricketLeftTimer <= 0) {
          triggerNightCricketBurst(-1);
          nextCricketLeftTimer = 3.2 + Math.random() * 4.4;
        }

        nextCricketRightTimer -= dt;
        if (nextCricketRightTimer <= 0) {
          triggerNightCricketBurst(1);
          nextCricketRightTimer = 3.6 + Math.random() * 4.8;
        }
      }

      // 4. Glacial Orchestral Energy Analysis (strictly strobe-free!)
      let rawWarmEnergy = 0;
      if (bgmAnalyser && freqData && bgmAudio && !bgmAudio.paused && !inBreathingGap && bgmVolume > 0.01) {
        bgmAnalyser.getByteFrequencyData(freqData);
        // Sample warm orchestral core (~90 Hz - 1800 Hz): strings, piano body, soprano melody
        const binHz = ctx.sampleRate / bgmAnalyser.fftSize;
        const binStart = Math.max(1, Math.floor(90 / binHz));
        const binEnd = Math.min(freqData.length - 1, Math.ceil(1800 / binHz));
        let sum = 0;
        const count = Math.max(1, binEnd - binStart + 1);
        for (let i = binStart; i <= binEnd; i++) {
          sum += freqData[i] / 255;
        }
        // Normalize lightly by volume so slider adjustments don't artificially kill subtle swell
        const normByVol = Math.min(1.6, 0.4 / Math.max(0.08, mapBgmVolume(bgmVolume)));
        rawWarmEnergy = clamp01((sum / count) * 1.85 * normByVol);
      }

      // Two-stage ultra-slow smoothing: 0.85s pre-filter -> 2.4s attack / 3.6s release!
      // Completely eliminates percussion beats & creates a cinematic orchestral sigh.
      const kFast = 1 - Math.exp(-dt / 0.85);
      fastEnv += (rawWarmEnergy - fastEnv) * kFast;

      const tauSlow = fastEnv > slowEnv ? 2.4 : 3.6;
      const kSlow = 1 - Math.exp(-dt / tauSlow);
      slowEnv += (fastEnv - slowEnv) * kSlow;

      musicBreath = smoothstep(0.12, 0.66, slowEnv);
    } else {
      // Smoothly exhale back to exact 0.0 baseline when audio is off
      const kOff = 1 - Math.exp(-dt / 1.4);
      fastEnv += (0 - fastEnv) * kOff;
      slowEnv += (0 - slowEnv) * kOff;
      musicBreath += (0 - musicBreath) * kOff;
      if (musicBreath < 0.0005) musicBreath = 0;
    }

    return musicBreath;
  }

  /**
   * Restrained, crystalline Web Audio micro-cue when Lucas collects a forest specimen.
   * Silently no-ops when forest soundscape is muted so user audio preference is 100% respected.
   */
  function playCollectChime(species = 'dew', isAllComplete = false) {
    if (!ctx || !enabled || ambienceVolume < 0.01) return;
    const now = ctx.currentTime + 0.01;

    const chimeOut = ctx.createGain();
    chimeOut.gain.value = 0.055;
    chimeOut.connect(bioDryBus);
    chimeOut.connect(bioWetBus);

    const playTone = (offset, dur, f0, f1, peak = 0.9, type = 'sine') => {
      const osc = ctx.createOscillator();
      const g = ctx.createGain();
      osc.type = type;
      osc.frequency.setValueAtTime(f0, now + offset);
      if (f1 !== f0) osc.frequency.exponentialRampToValueAtTime(f1, now + offset + dur);
      g.gain.setValueAtTime(0.0001, now + offset);
      g.gain.linearRampToValueAtTime(peak, now + offset + 0.018);
      g.gain.exponentialRampToValueAtTime(0.0001, now + offset + dur);
      osc.connect(g);
      g.connect(chimeOut);
      osc.start(now + offset);
      osc.stop(now + offset + dur + 0.04);
    };

    if (isAllComplete) {
      // Serene Ori-inspired pentatonic forest discovery arpeggio (D5 -> F#5 -> A5 -> D6)
      playTone(0.0, 0.38, 587.3, 587.3, 0.72);
      playTone(0.11, 0.42, 739.9, 739.9, 0.78);
      playTone(0.22, 0.48, 880.0, 880.0, 0.85);
      playTone(0.35, 0.75, 1174.6, 1174.6, 0.92);
    } else if (species === 'dew') {
      // Crystal morning water-drop chime
      playTone(0.0, 0.16, 860, 1320, 0.72);
      playTone(0.07, 0.34, 1568, 1568, 0.65);
    } else if (species === 'beetle') {
      // Warm woodland marimba double-pluck
      playTone(0.0, 0.16, 440, 440, 0.78, 'triangle');
      playTone(0.08, 0.28, 659.25, 659.25, 0.85, 'sine');
    } else {
      // Shimmering nocturnal lunar-moth bell fifth
      playTone(0.0, 0.38, 1046.5, 1046.5, 0.75);
      playTone(0.09, 0.52, 1568.0, 1568.0, 0.85);
    }

    setTimeout(() => {
      try {
        chimeOut.disconnect();
      } catch {
        // Already disconnected
      }
    }, 1500);
  }

  return {
    toggle,
    setEnabled,
    isEnabled: () => enabled,
    setBgmVolume,
    setAmbienceVolume,
    getBgmVolume: () => bgmVolume,
    getAmbienceVolume: () => ambienceVolume,
    getMusicBreath: () => musicBreath,
    playCollectChime,
    update,
    getDebugState: () => ({
      initialized,
      enabled,
      contextState: ctx ? ctx.state : 'uninitialized',
      bgmPaused: bgmAudio ? bgmAudio.paused : true,
      bgmCurrentTime: bgmAudio ? Number(bgmAudio.currentTime.toFixed(2)) : 0,
      inBreathingGap,
      bgmVolume,
      ambienceVolume,
      musicBreath: Number(musicBreath.toFixed(4)),
      cutoffHz: bgmDepthFilter ? Math.round(bgmDepthFilter.frequency.value) : 0,
      openness: Number(lastOpenness.toFixed(2))
    })
  };
}
