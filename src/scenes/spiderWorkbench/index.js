import { buildSpiderWorkbenchScene } from './buildSpiderWorkbenchScene.js';
import { mountWorkbenchControls } from './workbenchControls.js';

/**
 * Self-contained scene descriptor for the Spider Sculpting Workbench ("跳蛛工作台").
 * Lives strictly in `src/scenes/spiderWorkbench/` so character prototyping never touches
 * gameplay scenes like `treeHollow`.
 */
export const spiderWorkbenchSceneDef = {
  id: 'spider-workbench',
  title: '林境 · 跳蛛工作台',
  create({ canvas, switchScene }) {
    const scene = buildSpiderWorkbenchScene({ canvas });
    return {
      ...scene,
      mountOverlayUI() {
        return mountWorkbenchControls({ scene, switchScene });
      }
    };
  }
};
