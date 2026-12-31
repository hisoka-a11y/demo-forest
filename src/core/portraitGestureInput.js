/**
 * Unified one-handed portrait touch/mouse gesture recognizer owned by SceneManager.
 * Cleanly separates Tap (<8px), Drag (>=8px), Long-Press (>=450ms), and Double-Tap
 * so individual diorama scenes never duplicate pointer listeners or fight over capture.
 *
 * Scenes that own specialized camera rigs (e.g. `spider-workbench` 360° orbit + wheel)
 * simply set `ownsPointerInput: true` and this dispatcher yields automatically.
 */
export function createPortraitGestureInput({
  canvas,
  isEnabled = () => true,
  onDrag = () => {},
  onTap = () => false,
  onLongPress = () => false,
  onDoubleTap = () => {}
}) {
  const DRAG_THRESHOLD_PX = 8;
  const TAP_MAX_MS = 380;
  const LONG_PRESS_MS = 450;
  const DOUBLE_TAP_MS = 300;
  const DOUBLE_TAP_DIST_PX = 28;

  let activePointerId = null;
  let downX = 0;
  let downY = 0;
  let lastX = 0;
  let lastY = 0;
  let downTime = 0;
  let dragging = false;
  let longPressFired = false;
  let longPressTimer = 0;

  let lastUnhandledTapTime = 0;
  let lastUnhandledTapX = 0;
  let lastUnhandledTapY = 0;

  function toNdc(clientX, clientY) {
    const rect = canvas.getBoundingClientRect();
    const w = Math.max(1, rect.width);
    const h = Math.max(1, rect.height);
    return {
      ndcX: ((clientX - rect.left) / w) * 2 - 1,
      ndcY: -((clientY - rect.top) / h) * 2 + 1,
      clientX,
      clientY
    };
  }

  function clearLongPress() {
    if (longPressTimer) {
      window.clearTimeout(longPressTimer);
      longPressTimer = 0;
    }
  }

  function resetGesture() {
    clearLongPress();
    activePointerId = null;
    dragging = false;
    longPressFired = false;
  }

  function onPointerDown(e) {
    if (!isEnabled()) return;
    if (activePointerId !== null) return;
    if (e.pointerType === 'mouse' && e.button !== 0) return;

    activePointerId = e.pointerId;
    downX = e.clientX;
    downY = e.clientY;
    lastX = e.clientX;
    lastY = e.clientY;
    downTime = performance.now();
    dragging = false;
    longPressFired = false;
    canvas.setPointerCapture?.(e.pointerId);

    clearLongPress();
    longPressTimer = window.setTimeout(() => {
      longPressTimer = 0;
      if (activePointerId === null || dragging || !isEnabled()) return;
      longPressFired = true;
      onLongPress(toNdc(lastX, lastY));
    }, LONG_PRESS_MS);
  }

  function onPointerMove(e) {
    if (e.pointerId !== activePointerId) return;
    if (!isEnabled()) {
      resetGesture();
      return;
    }

    const totalDist = Math.hypot(e.clientX - downX, e.clientY - downY);
    if (!dragging && totalDist >= DRAG_THRESHOLD_PX) {
      dragging = true;
      clearLongPress();
    }

    const dx = e.clientX - lastX;
    const dy = e.clientY - lastY;
    lastX = e.clientX;
    lastY = e.clientY;

    if (dragging) {
      onDrag(dx, dy);
    }
  }

  function onPointerUp(e) {
    if (e.pointerId !== activePointerId) return;
    const elapsed = performance.now() - downTime;
    const wasDragging = dragging;
    const wasLongPress = longPressFired;
    const upX = e.clientX;
    const upY = e.clientY;
    resetGesture();

    if (!isEnabled() || wasDragging || wasLongPress) return;
    if (elapsed > TAP_MAX_MS) return;

    const pt = toNdc(upX, upY);
    const handled = Boolean(onTap(pt));
    if (!handled) {
      const now = performance.now();
      const dtTap = now - lastUnhandledTapTime;
      const dTap = Math.hypot(upX - lastUnhandledTapX, upY - lastUnhandledTapY);
      if (dtTap <= DOUBLE_TAP_MS && dTap <= DOUBLE_TAP_DIST_PX) {
        lastUnhandledTapTime = 0;
        onDoubleTap(pt);
      } else {
        lastUnhandledTapTime = now;
        lastUnhandledTapX = upX;
        lastUnhandledTapY = upY;
      }
    } else {
      lastUnhandledTapTime = 0;
    }
  }

  function onPointerCancel(e) {
    if (e.pointerId !== activePointerId) return;
    resetGesture();
  }

  canvas.addEventListener('pointerdown', onPointerDown);
  canvas.addEventListener('pointermove', onPointerMove);
  canvas.addEventListener('pointerup', onPointerUp);
  canvas.addEventListener('pointercancel', onPointerCancel);

  return {
    reset: resetGesture,
    dispose() {
      resetGesture();
      canvas.removeEventListener('pointerdown', onPointerDown);
      canvas.removeEventListener('pointermove', onPointerMove);
      canvas.removeEventListener('pointerup', onPointerUp);
      canvas.removeEventListener('pointercancel', onPointerCancel);
    }
  };
}
