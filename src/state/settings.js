/**
 * Opt-in render quality tiers trading fill-rate and shadow resolution for mobile/low-end budgets.
 * Startup defaults to 'ultra' to prioritize visual fidelity over automatic frame-rate degradation.
 */
export const QUALITY_TIERS = Object.freeze({
  ultra: Object.freeze({
    label: '极致',
    maxDpr: 2,
    dofScale: 0.5,
    overlayScale: 0.85,
    shadowMapSize: 2048
  }),
  balanced: Object.freeze({
    label: '均衡',
    maxDpr: 1.5,
    dofScale: 0.38,
    overlayScale: 0.65,
    shadowMapSize: 1024
  }),
  smooth: Object.freeze({
    label: '流畅',
    maxDpr: 1.0,
    dofScale: 0.3,
    overlayScale: 0.5,
    shadowMapSize: 1024
  })
});

/**
 * Central reactive store for runtime optics, audio, time-of-day, and entity UI state.
 * Subsystems subscribe by key instead of letting DOM handlers mutate Three.js internals directly.
 */
export const DEFAULT_SETTINGS = Object.freeze({
  qualityTier: 'ultra',
  pixelScale: 3,
  dofPercent: 105,
  beamsPercent: 115,
  bloomPercent: 65,
  windPercent: 100,
  timeKey: 'noon',
  timeFlow: false,
  timeSpeed: 1.0,
  bgmPercent: 75,
  ambiencePercent: 80,
  lucasVariant: 'orange',
  lucasAction: 'idle'
});

export function createSettingsStore(initial = DEFAULT_SETTINGS) {
  const state = { ...initial };
  const listeners = new Map();

  function emit(key, value, prevValue) {
    const keySubs = listeners.get(key);
    if (keySubs) {
      keySubs.forEach((fn) => fn(value, prevValue, key));
    }
    const wildcardSubs = listeners.get('*');
    if (wildcardSubs) {
      wildcardSubs.forEach((fn) => fn(key, value, prevValue));
    }
  }

  function get(key) {
    return state[key];
  }

  function getAll() {
    return { ...state };
  }

  function set(key, value, { force = false } = {}) {
    const prev = state[key];
    if (!force && Object.is(prev, value)) return false;
    state[key] = value;
    emit(key, value, prev);
    return true;
  }

  function subscribe(key, fn) {
    let bucket = listeners.get(key);
    if (!bucket) {
      bucket = new Set();
      listeners.set(key, bucket);
    }
    bucket.add(fn);
    return () => bucket.delete(fn);
  }

  function reset(keys = Object.keys(initial)) {
    for (const key of keys) {
      set(key, initial[key], { force: true });
    }
  }

  return {
    get,
    getAll,
    set,
    subscribe,
    reset
  };
}
