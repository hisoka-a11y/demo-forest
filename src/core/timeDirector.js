import * as THREE from 'three';
import { forestUniforms } from '../art/forestMaterial.js';
import {
  TIME_PRESETS,
  cloneTimeState,
  copyTimeState,
  lerpTimeState,
  evaluateTimeOfDay,
  getClosestTimeKey,
  formatHour24
} from '../atmosphere/timeOfDay.js';

/**
 * Self-contained 24-hour Time-of-Day director.
 * Manages preset crossfades, continuous uniform time progression, and pushes
 * unified mood parameters to lights, fog, Tyndall beams, spores, fungi, and grading.
 */
export function createTimeDirector({
  defaultTimeKey = 'noon',
  baseHoursPerSec = 24 / 96,
  lights,
  tyndall,
  spores,
  fallingLeaves,
  logFungiAndVines,
  pipeline,
  onTimeKeyChange,
  onClockChange
}) {
  const { sunLight, hemiLight, heroBounceUpper, heroBounceLower, hollowBounce, sunDistance, shadowAnchor } = lights;
  const _anchor = shadowAnchor ? shadowAnchor.clone() : new THREE.Vector3(0, 3.0, 0.5);
  const _worldUp = new THREE.Vector3(0, 1, 0);
  const _lightRight = new THREE.Vector3();
  const _lightUp = new THREE.Vector3();
  const _snappedTarget = new THREE.Vector3();

  const currentTimeState = cloneTimeState(TIME_PRESETS[defaultTimeKey]);
  let activeTimeKey = defaultTimeKey;
  let currentHour = TIME_PRESETS[defaultTimeKey].hour;
  let timeTransition = null;
  let timeFlowEnabled = false;
  let timeFlowSpeed = 1.0;

  function emitTimeKey(key) {
    if (key === activeTimeKey) return;
    activeTimeKey = key;
    if (onTimeKeyChange) onTimeKeyChange(key);
  }

  function emitClock() {
    if (onClockChange) onClockChange(formatHour24(currentHour));
  }

  function applyState(elapsed = 0, musicBreath = 0) {
    const state = currentTimeState;

    // 1. Snap shadow target to light-space texels to suppress shadow-edge swimming during continuous time flow
    forestUniforms.uSunDir.value.copy(state.sunDir);
    _lightRight.crossVectors(_worldUp, state.sunDir);
    if (_lightRight.lengthSq() < 1e-5) _lightRight.set(1, 0, 0);
    else _lightRight.normalize();
    _lightUp.crossVectors(state.sunDir, _lightRight).normalize();

    const sCam = sunLight.shadow.camera;
    const mapW = Math.max(256, sunLight.shadow.mapSize.x || 2048);
    const mapH = Math.max(256, sunLight.shadow.mapSize.y || 2048);
    const texelW = (sCam.right - sCam.left) / mapW;
    const texelH = (sCam.top - sCam.bottom) / mapH;
    const projR = Math.round(_anchor.dot(_lightRight) / texelW) * texelW;
    const projU = Math.round(_anchor.dot(_lightUp) / texelH) * texelH;
    const projF = _anchor.dot(state.sunDir);

    _snappedTarget
      .copy(_lightRight)
      .multiplyScalar(projR)
      .addScaledVector(_lightUp, projU)
      .addScaledVector(state.sunDir, projF);

    sunLight.target.position.copy(_snappedTarget);
    sunLight.target.updateMatrixWorld();
    sunLight.position.copy(_snappedTarget).addScaledVector(state.sunDir, sunDistance);
    sunLight.color.copy(state.sunColor);
    sunLight.intensity = state.sunIntensity;
    tyndall.setSunDirection(state.sunDir);

    // 2. Hemisphere & local bounce lights (living breath pulse + subtle music swell)
    hemiLight.color.copy(state.hemiSky);
    hemiLight.groundColor.copy(state.hemiGround);
    hemiLight.intensity = state.hemiIntensity;

    const upperBreath = 1.0 + Math.sin(elapsed * 0.9) * 0.095;
    const lowerBreath = 1.0 + Math.cos(elapsed * 0.78 + 1.1) * 0.105;
    heroBounceUpper.color.copy(state.bounceUpperColor);
    heroBounceUpper.intensity = state.bounceUpperIntensity * upperBreath * (1.0 + musicBreath * 0.055);
    heroBounceLower.color.copy(state.bounceLowerColor);
    heroBounceLower.intensity = state.bounceLowerIntensity * lowerBreath * (1.0 + musicBreath * 0.045);
    hollowBounce.color.copy(state.bounceHollowColor);
    hollowBounce.intensity = state.bounceHollowIntensity;

    // 3. 3-tone vertical forest mist, pixel rim/shadow tint & starry night sky
    forestUniforms.uFogLowColor.value.copy(state.fogLow);
    forestUniforms.uFogHighColor.value.copy(state.fogHigh);
    forestUniforms.uFogSunColor.value.copy(state.fogSun);
    forestUniforms.uFogNear.value = state.fogNear;
    forestUniforms.uFogFar.value = state.fogFar;
    forestUniforms.uRimColor.value.copy(state.rimColor);
    forestUniforms.uShadowTint.value.copy(state.shadowTint);
    forestUniforms.uStarStrength.value = state.starStrength;
    forestUniforms.uCelestialPresence.value = state.celestialPresence;

    // 4. Tyndall sunbeam / moonbeam color & intensity scaling
    tyndall.uniforms.uTimeScale.value = state.beamScale * (1.0 + musicBreath * 0.085);
    tyndall.uniforms.uTimeWarmColor.value.copy(state.beamWarmTint);
    tyndall.uniforms.uTimeTipColor.value.copy(state.beamTipTint);

    // 5. Daytime dust -> nocturnal fireflies & bioluminescent Mycena mushrooms
    spores.uniforms.uNightFactor.value = state.sporeNightFactor;
    spores.uniforms.uDayTint.value.copy(state.sporeDayTint);
    spores.uniforms.uGlowBoost.value = state.sporeGlowBoost * (1.0 + musicBreath * 0.14);
    fallingLeaves.setNightFactor(state.sporeNightFactor);
    if (logFungiAndVines.userData.updateFungiGlow) {
      logFungiAndVines.userData.updateFungiGlow(state.fungiGlow * (1.0 + musicBreath * 0.12), elapsed);
    }

    // 6. Post-processing filmic color grade, exposure, bloom & sun-directional edge highlight
    pipeline.clearColor.copy(state.skyClear);
    pipeline.sunDir.copy(state.sunDir);
    pipeline.edgeHighlightTint.copy(state.rimColor);
    pipeline.celestialPresence = state.celestialPresence;
    pipeline.exposure = state.exposure;
    pipeline.bloomThreshold = state.bloomThreshold;
    pipeline.bloomBoost = state.bloomBoost * (1.0 + musicBreath * 0.075);
    pipeline.gradeShadow.copy(state.gradeShadow);
    pipeline.gradeHighlight.copy(state.gradeHighlight);
    pipeline.vignetteMin = state.vignetteMin;
  }

  function selectPreset(key, { instant = false, elapsed = 0 } = {}) {
    const target = TIME_PRESETS[key];
    if (!target) return;
    activeTimeKey = key;
    if (onTimeKeyChange) onTimeKeyChange(key);

    if (instant) {
      timeTransition = null;
      copyTimeState(currentTimeState, target);
      currentHour = target.hour;
      emitClock();
      applyState(elapsed, 0);
    } else {
      timeTransition = {
        from: cloneTimeState(currentTimeState),
        to: target,
        startHour: currentHour,
        endHour: target.hour,
        progress: 0,
        duration: 1.35
      };
    }
  }

  function setFlow(enabled) {
    timeFlowEnabled = Boolean(enabled);
    if (timeFlowEnabled) {
      timeTransition = null;
    }
  }

  function setSpeed(speed) {
    timeFlowSpeed = speed;
  }

  function setHour(hour24, elapsed = 0) {
    timeTransition = null;
    currentHour = ((hour24 % 24) + 24) % 24;
    evaluateTimeOfDay(currentHour, currentTimeState);
    emitTimeKey(currentTimeState.key);
    emitClock();
    applyState(elapsed, 0);
  }

  function advance(dt) {
    if (timeTransition) {
      timeTransition.progress += dt / timeTransition.duration;
      const t = Math.min(1, timeTransition.progress);
      const ease = t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2;
      lerpTimeState(currentTimeState, timeTransition.from, timeTransition.to, ease);

      // Shortest modular clock path for display readout during manual preset transition
      let deltaH = timeTransition.endHour - timeTransition.startHour;
      if (deltaH > 12) deltaH -= 24;
      else if (deltaH < -12) deltaH += 24;
      currentHour = (((timeTransition.startHour + deltaH * ease) % 24) + 24) % 24;
      emitClock();

      if (t >= 1) {
        currentHour = timeTransition.endHour;
        emitClock();
        timeTransition = null;
      }
    } else if (timeFlowEnabled) {
      currentHour = (currentHour + dt * baseHoursPerSec * timeFlowSpeed) % 24;
      evaluateTimeOfDay(currentHour, currentTimeState);
      emitClock();
      const nearestKey = getClosestTimeKey(currentHour);
      emitTimeKey(nearestKey);
    }
  }

  // Sync initial frame before first render so shader uniforms match the starting preset
  emitClock();
  applyState(0, 0);

  return {
    advance,
    applyState,
    selectPreset,
    setFlow,
    setSpeed,
    setHour,
    getState: () => currentTimeState,
    getHour: () => currentHour,
    getClockText: () => formatHour24(currentHour),
    getActiveKey: () => activeTimeKey
  };
}
