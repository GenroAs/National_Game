export type ControlModePreference = 'auto' | 'touch' | 'desktop';

export interface DevicePointerSignals {
  hasCoarsePointer: boolean;
  hasFineHoverPointer: boolean;
  maxTouchPoints: number;
  hasTouchStart: boolean;
  viewportWidth: number;
}

/**
 * Automatically detects whether the user is on a touch-first device (phone/tablet)
 * so we never have to interrupt them with a startup popup.
 * Hybrid laptops with touchscreens + trackpad/mouse stay on desktop controls by default.
 */
export function detectIsTouchDevice(signals: DevicePointerSignals): boolean {
  if (signals.hasCoarsePointer && !signals.hasFineHoverPointer) {
    return true;
  }
  if (signals.hasTouchStart && signals.maxTouchPoints > 0) {
    // Narrow viewports with touch support (phones / portrait tablets)
    if (signals.viewportWidth > 0 && signals.viewportWidth < 960) {
      return true;
    }
    // Coarse primary pointer even in landscape tablet width
    if (signals.hasCoarsePointer) {
      return true;
    }
  }
  return false;
}

export function resolveTouchControlsActive(
  preference: ControlModePreference,
  detectedTouch: boolean
): boolean {
  if (preference === 'touch') return true;
  if (preference === 'desktop') return false;
  return detectedTouch;
}

export function readBrowserPointerSignals(): DevicePointerSignals {
  if (typeof window === 'undefined') {
    return {
      hasCoarsePointer: false,
      hasFineHoverPointer: true,
      maxTouchPoints: 0,
      hasTouchStart: false,
      viewportWidth: 1280,
    };
  }
  const hasCoarsePointer = Boolean(window.matchMedia?.('(pointer: coarse)').matches);
  const hasFineHoverPointer = Boolean(
    window.matchMedia?.('(any-pointer: fine) and (any-hover: hover)').matches
  );
  const maxTouchPoints = typeof navigator !== 'undefined' ? navigator.maxTouchPoints || 0 : 0;
  const hasTouchStart = 'ontouchstart' in window;
  return {
    hasCoarsePointer,
    hasFineHoverPointer,
    maxTouchPoints,
    hasTouchStart,
    viewportWidth: window.innerWidth || 0,
  };
}

export function detectBrowserTouchDevice(): boolean {
  return detectIsTouchDevice(readBrowserPointerSignals());
}
