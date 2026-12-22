import * as THREE from 'three';

const PRESET_CODES = {
  Digit1: 'overview',
  Digit2: 'macro',
  Digit3: 'elevation',
  Digit4: 'aerial',
  Digit5: 'lucas',
  Digit6: 'portrait'
};

const MOVE_CODES = new Set(['KeyW', 'KeyA', 'KeyS', 'KeyD']);
const PAN_CODES = new Set(['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight']);

/**
 * Physical key-code (`e.code`) keyboard & canvas pointer interaction controller.
 * Keeps input layout-independent (safe under Chinese IME) and isolates raycast click
 * detection cleanly from OrbitControls drags.
 */
export function createInputController({
  canvas,
  camera,
  getInteractObject,
  isPointerBlocked = () => false,
  onPreset,
  onReset,
  onToggleSound,
  onToggleHud,
  onJumpChargeStart,
  onJumpChargeRelease,
  onJumpChargeCancel,
  onLucasMoveStart,
  onPanStart,
  onInteractHit
}) {
  const lucasKeysDown = new Set();
  const panKeysDown = new Set();

  const raycaster = new THREE.Raycaster();
  const pointerNdc = new THREE.Vector2();
  let pointerDownPos = null;

  function hitTestInteractObject(clientX, clientY) {
    const targetObj = getInteractObject ? getInteractObject() : null;
    if (!targetObj) return false;
    const rect = canvas.getBoundingClientRect();
    if (rect.width <= 0 || rect.height <= 0) return false;
    pointerNdc.x = ((clientX - rect.left) / rect.width) * 2 - 1;
    pointerNdc.y = -((clientY - rect.top) / rect.height) * 2 + 1;
    raycaster.setFromCamera(pointerNdc, camera);
    return raycaster.intersectObject(targetObj, true).length > 0;
  }

  function onKeyDown(e) {
    if (e.target && ['INPUT', 'TEXTAREA'].includes(e.target.tagName)) return;
    const { code } = e;

    if (code === 'Space') {
      e.preventDefault();
      if (!e.repeat) {
        if (onLucasMoveStart) onLucasMoveStart();
        if (onJumpChargeStart) onJumpChargeStart();
      }
      return;
    }

    if (PRESET_CODES[code]) {
      if (onPreset) onPreset(PRESET_CODES[code]);
      return;
    }

    if (code === 'KeyR') {
      if (onReset) onReset();
    } else if (code === 'KeyM') {
      if (onToggleSound) onToggleSound();
    } else if (code === 'KeyH') {
      if (onToggleHud) onToggleHud();
    } else if (MOVE_CODES.has(code)) {
      const wasEmpty = lucasKeysDown.size === 0;
      lucasKeysDown.add(code);
      if (wasEmpty && !e.repeat && onLucasMoveStart) onLucasMoveStart();
    } else if (PAN_CODES.has(code)) {
      panKeysDown.add(code);
      if (onPanStart) onPanStart();
    }
  }

  function onKeyUp(e) {
    const { code } = e;
    if (code === 'Space') {
      e.preventDefault();
      if (onJumpChargeRelease) onJumpChargeRelease();
      return;
    }
    lucasKeysDown.delete(code);
    panKeysDown.delete(code);
  }

  function onWindowBlur() {
    lucasKeysDown.clear();
    panKeysDown.clear();
    if (onJumpChargeCancel) onJumpChargeCancel();
  }

  function onPointerDown(e) {
    if (e.button !== 0) return;
    pointerDownPos = { x: e.clientX, y: e.clientY };
  }

  function onPointerUp(e) {
    if (!pointerDownPos || e.button !== 0) return;
    const moved = Math.hypot(e.clientX - pointerDownPos.x, e.clientY - pointerDownPos.y);
    pointerDownPos = null;
    if (moved < 6 && hitTestInteractObject(e.clientX, e.clientY)) {
      if (onInteractHit) onInteractHit();
    }
  }

  function onPointerMove(e) {
    if (isPointerBlocked()) return;
    canvas.style.cursor = hitTestInteractObject(e.clientX, e.clientY) ? 'pointer' : '';
  }

  window.addEventListener('keydown', onKeyDown);
  window.addEventListener('keyup', onKeyUp);
  window.addEventListener('blur', onWindowBlur);
  canvas.addEventListener('pointerdown', onPointerDown);
  canvas.addEventListener('pointerup', onPointerUp);
  canvas.addEventListener('pointermove', onPointerMove);

  return {
    lucasKeysDown,
    panKeysDown,
    dispose() {
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('keyup', onKeyUp);
      window.removeEventListener('blur', onWindowBlur);
      canvas.removeEventListener('pointerdown', onPointerDown);
      canvas.removeEventListener('pointerup', onPointerUp);
      canvas.removeEventListener('pointermove', onPointerMove);
    }
  };
}
