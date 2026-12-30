import { treeHollowSceneDef } from './treeHollow/index.js';

/**
 * Central multi-scene diorama registry.
 * Adding a new diorama stage only requires creating an isolated directory under `src/scenes/<name>/`
 * and registering its scene descriptor here — zero changes needed in `src/main.js`.
 */
export const DEFAULT_SCENE_ID = treeHollowSceneDef.id;

export const SCENE_REGISTRY = {
  [treeHollowSceneDef.id]: treeHollowSceneDef
};

export function resolveInitialSceneId() {
  if (typeof window === 'undefined') return DEFAULT_SCENE_ID;
  const requested = new URLSearchParams(window.location.search).get('scene');
  if (requested && SCENE_REGISTRY[requested]) return requested;
  return DEFAULT_SCENE_ID;
}
