import { treeHollowSceneDef } from './treeHollow/index.js';
import { spiderWorkbenchSceneDef } from './spiderWorkbench/index.js';

/**
 * Central multi-scene diorama registry.
 * Adding a new diorama stage only requires creating an isolated directory under `src/scenes/<name>/`
 * and registering its scene descriptor here — zero changes needed in `src/main.js`.
 *
 * Default boot enters Chapter 1 Home Sanctuary (`tree-hollow`) with the decoupled protagonist hosted
 * onto its `stage`; jump to `spider-workbench` anytime via the header button or `?scene=spider-workbench`.
 */
export const DEFAULT_SCENE_ID = treeHollowSceneDef.id;

export const SCENE_REGISTRY = {
  [treeHollowSceneDef.id]: treeHollowSceneDef,
  [spiderWorkbenchSceneDef.id]: spiderWorkbenchSceneDef
};

export function resolveInitialSceneId() {
  if (typeof window === 'undefined') return DEFAULT_SCENE_ID;
  const requested = new URLSearchParams(window.location.search).get('scene');
  if (requested && SCENE_REGISTRY[requested]) return requested;
  return DEFAULT_SCENE_ID;
}
