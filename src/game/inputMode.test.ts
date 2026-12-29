import test from 'node:test';
import assert from 'node:assert/strict';
import { detectIsTouchDevice, resolveTouchControlsActive } from './inputMode';

test('detectIsTouchDevice detects phones and tablets automatically', () => {
  // Typical smartphone (coarse pointer, no hover mouse)
  assert.equal(
    detectIsTouchDevice({
      hasCoarsePointer: true,
      hasFineHoverPointer: false,
      maxTouchPoints: 5,
      hasTouchStart: true,
      viewportWidth: 390,
    }),
    true
  );

  // Landscape tablet with touch
  assert.equal(
    detectIsTouchDevice({
      hasCoarsePointer: true,
      hasFineHoverPointer: false,
      maxTouchPoints: 10,
      hasTouchStart: true,
      viewportWidth: 1024,
    }),
    true
  );

  // Narrow touch viewport reporting hover quirk
  assert.equal(
    detectIsTouchDevice({
      hasCoarsePointer: false,
      hasFineHoverPointer: true,
      maxTouchPoints: 5,
      hasTouchStart: true,
      viewportWidth: 412,
    }),
    true
  );
});

test('detectIsTouchDevice keeps desktop PCs and touch laptops on desktop mode', () => {
  // Standard desktop PC
  assert.equal(
    detectIsTouchDevice({
      hasCoarsePointer: false,
      hasFineHoverPointer: true,
      maxTouchPoints: 0,
      hasTouchStart: false,
      viewportWidth: 1440,
    }),
    false
  );

  // Wide touchscreen laptop with fine mouse/trackpad
  assert.equal(
    detectIsTouchDevice({
      hasCoarsePointer: false,
      hasFineHoverPointer: true,
      maxTouchPoints: 10,
      hasTouchStart: true,
      viewportWidth: 1366,
    }),
    false
  );
});

test('resolveTouchControlsActive honors auto, touch, and desktop preferences', () => {
  assert.equal(resolveTouchControlsActive('auto', true), true);
  assert.equal(resolveTouchControlsActive('auto', false), false);
  assert.equal(resolveTouchControlsActive('touch', false), true);
  assert.equal(resolveTouchControlsActive('desktop', true), false);
});
