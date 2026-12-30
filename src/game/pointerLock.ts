/**
 * Safe pointer lock acquisition helper for Chromium/Safari/Firefox.
 *
 * Chromium enforces a ~1.3s cooldown after the user exits pointer lock (e.g.
 * pressing Escape) and returns a rejected Promise (`SecurityError: Pointer lock
 * cannot be acquired immediately after the user has exited the lock.`) if
 * `requestPointerLock()` is called again too quickly. A plain `try/catch` does
 * not catch Promise rejections, so we both gate with a cooldown timestamp and
 * handle any rejection cleanly.
 */
export const POINTER_LOCK_EXIT_COOLDOWN_MS = 1400;

export function safeRequestPointerLock(
  element: HTMLElement | null | undefined,
  lastExitTimeMs: number,
  cooldownMs: number = POINTER_LOCK_EXIT_COOLDOWN_MS
): boolean {
  if (!element || typeof element.requestPointerLock !== 'function') {
    return false;
  }
  if (document.pointerLockElement === element) {
    return true;
  }
  if (lastExitTimeMs > 0 && performance.now() - lastExitTimeMs < cooldownMs) {
    return false;
  }
  try {
    const maybePromise = element.requestPointerLock() as unknown as Promise<void> | undefined;
    if (maybePromise && typeof maybePromise.catch === 'function') {
      maybePromise.catch(() => {
        // Ignore transient browser cooldown / gesture rejections; drag-look remains active.
      });
    }
    return true;
  } catch {
    return false;
  }
}
