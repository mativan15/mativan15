import test from 'node:test'
import assert from 'node:assert/strict'
import { BRUSH_RADIUS, TRAIL_LIFE, brushStrength, createPointerState, notePointer, stepPointer, visibleRadius } from './interference.js'

test('the mark stays on the pointer and remembers the path behind it', () => {
  const state = createPointerState()
  notePointer(state, 0.2, 0.5, 0)
  notePointer(state, 0.55, 0.52, 40)
  notePointer(state, 0.86, 0.6, 80)
  stepPointer(state, 1 / 60, false, 80)
  assert.equal(state.targetX, 0.86)
  assert.ok(state.points.some((point) => point.x < 0.4), 'older positions stay in the trail')
  assert.ok(state.energy > 0.2)
  assert.ok(state.swipeX > 0)
})

test('strength decays from the pointer, and an older mark is smaller', () => {
  assert.equal(brushStrength(0, 0), 1)
  assert.ok(brushStrength(BRUSH_RADIUS * 0.5, 0) < brushStrength(BRUSH_RADIUS * 0.2, 0))
  assert.equal(brushStrength(BRUSH_RADIUS, 0), 0)
  const age = TRAIL_LIFE * 0.45
  assert.ok(brushStrength(0, age) > 0.4, 'the center is still alive')
  assert.equal(brushStrength(BRUSH_RADIUS * 0.55, age), 0)
  assert.ok(visibleRadius(0) > visibleRadius(age) * 1.5, 'the fresh head is larger than the aged tail')

  const state = createPointerState()
  notePointer(state, 0.2, 0.4, 0)
  notePointer(state, 0.7, 0.55, 60)
  stepPointer(state, 1 / 60, false, 60 + TRAIL_LIFE * 0.5)
  assert.ok(state.points.length > 0, 'the path should still be fading, not gone')
  stepPointer(state, 1 / 60, false, 60 + TRAIL_LIFE + 40)
  assert.equal(state.points.length, 0)
  assert.equal(state.hovering, true)
  assert.ok(state.energy > 0.5, `energy ${state.energy} should keep the resting circle`)
})

test('leaving the page lets the disturbance settle', () => {
  const state = createPointerState()
  notePointer(state, 0.2, 0.4, 0)
  notePointer(state, 0.75, 0.6, 100)
  state.energy = 1
  state.hovering = false
  let now = 100
  for (let i = 0; i < 100; i++) {
    now += 1000 / 60
    stepPointer(state, 1 / 60, false, now)
  }
  assert.ok(state.energy < 0.08, `energy ${state.energy} should settle`)
  assert.equal(state.points.length, 0)
})

test('reduced motion keeps the background still', () => {
  const state = createPointerState()
  notePointer(state, 0.1, 0.1, 0)
  notePointer(state, 0.9, 0.9, 50)
  state.energy = 1
  stepPointer(state, 1 / 60, true, 50)
  assert.equal(state.energy, 0)
  assert.equal(state.swipeX, 0)
  assert.equal(state.points.length, 0)
})
