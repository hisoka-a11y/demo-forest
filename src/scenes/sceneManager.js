import { resetForestUniforms } from '../art/forestMaterial.js';
import { createPortraitGestureInput } from '../core/portraitGestureInput.js';

/**
 * Lightweight single-active-scene lifecycle manager for portrait diorama vignettes.
 * Keeps GPU memory minimal by tearing down the outgoing scene & its private overlay UI,
 * resetting shared pipeline & forest shader overrides, and routing unified touch/pointer
 * gestures cleanly between pure free cameras and the decoupled actor host.
 */
export class SceneManager {
  constructor({ registry, canvas, pipeline, actorHost = null }) {
    this.registry = registry;
    this.canvas = canvas;
    this.pipeline = pipeline;
    this.actorHost = actorHost;
    this.activeId = null;
    this.activeScene = null;
    this.activeOverlayUI = null;
    this._viewportWidth = 1;
    this._viewportHeight = 1;

    this._gestureInput =
      canvas && typeof canvas.addEventListener === 'function'
        ? createPortraitGestureInput({
            canvas,
            isEnabled: () => Boolean(this.activeScene && !this.activeScene.ownsPointerInput),
            onDrag: (dx, dy) => this.activeScene?.onCameraDrag?.(dx, dy),
            onTap: (pt) => {
              if (this.actorHost?.handleTap?.(pt)) return true;
              return Boolean(this.activeScene?.onTap?.(pt));
            },
            onLongPress: (pt) => {
              if (this.actorHost?.handleLongPress?.(pt)) return true;
              return Boolean(this.activeScene?.onLongPress?.(pt));
            },
            onDoubleTap: () => this.activeScene?.onCameraReset?.()
          })
        : null;
  }

  listScenes() {
    return Object.values(this.registry).map(({ id, title }) => ({ id, title }));
  }

  getActiveSceneId() {
    return this.activeId;
  }

  getActiveScene() {
    return this.activeScene;
  }

  switchTo(sceneId) {
    const def = this.registry[sceneId];
    if (!def) {
      throw new Error(`[SceneManager] Unknown scene id: "${sceneId}"`);
    }

    this._gestureInput?.reset();
    this._teardownActive();
    this.pipeline.resetSceneOverrides();
    resetForestUniforms();

    const nextScene = def.create({
      canvas: this.canvas,
      pipeline: this.pipeline,
      switchScene: (nextId) => this.switchTo(nextId)
    });

    this.activeId = def.id;
    this.activeScene = nextScene;

    nextScene.configurePipeline?.(this.pipeline);
    this._applyViewportToActive();

    // Bind decoupled actor host only when the scene declares a playable `stage` contract
    this.actorHost?.attach?.(nextScene.stage || null);

    if (typeof nextScene.mountOverlayUI === 'function') {
      this.activeOverlayUI = nextScene.mountOverlayUI() || null;
    }

    if (typeof document !== 'undefined' && def.title) {
      document.title = def.title;
    }

    return nextScene;
  }

  resize(width, height) {
    this._viewportWidth = width;
    this._viewportHeight = height;
    this._applyViewportToActive();
  }

  update(dt, elapsed) {
    this.activeScene?.update?.(dt, elapsed);
    this.actorHost?.update?.(dt, elapsed);
  }

  render() {
    const scene = this.activeScene;
    if (!scene) return;
    const hooks = typeof scene.syncOverlayUniforms === 'function' ? [scene.syncOverlayUniforms] : [];
    this.pipeline.render(scene.worldScene, scene.overlayScene, scene.camera, hooks);
  }

  dispose() {
    this._gestureInput?.dispose();
    this._gestureInput = null;
    this._teardownActive();
    this.actorHost?.dispose?.();
  }

  _applyViewportToActive() {
    const scene = this.activeScene;
    if (!scene) return;
    const aspect = this.pipeline.getAspect();
    if (scene.camera && 'aspect' in scene.camera) {
      scene.camera.aspect = aspect;
      scene.camera.updateProjectionMatrix();
    }
    scene.onResize?.(this._viewportWidth, this._viewportHeight, aspect);
  }

  _teardownActive() {
    this.actorHost?.detach?.();
    this.activeOverlayUI?.dispose?.();
    this.activeOverlayUI = null;
    this.activeScene?.dispose?.();
    this.activeScene = null;
    this.activeId = null;
  }
}
