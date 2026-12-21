/**
 * Single source of truth for runtime optics, wind, time-flow, audio, and entity UI settings.
 * Systems subscribe to individual keys rather than UI controls mutating Three.js uniforms directly.
 */
export const DEFAULT_SETTINGS = Object.freeze({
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
