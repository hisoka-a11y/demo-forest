import { buildTreeHollowScene } from './buildTreeHollowScene.js';
import { mountTempLightControls } from './tempLightControls.js';

/**
 * Self-contained scene descriptor for Chapter 1: Home Sanctuary ("隐秘树洞").
 * Owns its geometry, shaders, lighting, and temporary debug UI so `src/main.js`
 * and `SceneManager` stay 100% scene-agnostic.
 */
export const treeHollowSceneDef = {
  id: 'tree-hollow',
  title: '林境 · 树洞微光',
  create({ canvas, switchScene }) {
    const scene = buildTreeHollowScene({ canvas });
    return {
      ...scene,
      mountOverlayUI() {
        return mountTempLightControls({
          getLightConfig: () => scene.getLightConfig(),
          setLightConfig: (cfg) => scene.setLightConfig(cfg),
          resetLightConfig: () => scene.resetLightConfig(),
          getShroudEnabled: () => scene.getShroudEnabled(),
          setShroudEnabled: (on) => scene.setShroudEnabled(on),
          getCreviceEnabled: () => scene.getCreviceEnabled(),
          setCreviceEnabled: (on) => scene.setCreviceEnabled(on),
          getSilkEnabled: () => scene.getSilkEnabled(),
          setSilkEnabled: (on) => scene.setSilkEnabled(on),
          getPixelScale: () => scene.getPixelScale(),
          setPixelScale: (scale) => scene.setPixelScale(scale),
          getShadingMode: () => scene.getShadingMode(),
          setShadingMode: (mode) => scene.setShadingMode(mode),
          onOpenWorkbench: switchScene ? () => switchScene('spider-workbench') : null
        });
      }
    };
  }
};
