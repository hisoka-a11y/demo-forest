import { treeHollowSceneDef } from './treeHollow/index.js';
import { spiderWorkbenchSceneDef } from './spiderWorkbench/index.js';

/**
 * Central multi-scene diorama registry.
 * Adding a new diorama stage only requires creating an isolated directory under `src/scenes/<name>/`
 * and registering its scene descriptor here — zero changes needed in `src/main.js`.
 *
 * On `feat/spider-workbench`, default boot points to `spider-workbench` for rapid character sculpting
 * (use the "回树洞" button or `?scene=tree-hollow` to jump back to Chapter 1 anytime).
 */
export const DEFAULT_SCENE_ID = spiderWorkbenchSceneDef.id;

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
