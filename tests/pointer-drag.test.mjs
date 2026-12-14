import { test } from 'node:test'
import assert from 'node:assert/strict'
import { effectScope, nextTick } from 'vue'
import { server } from './support.mjs'

const pointer = (type, clientX = 0) => Object.assign(new Event(type), { clientX })

/** Runs `work` with a window that can receive events, and puts the old one back. */
async function withWindow(work) {
  const previous = global.window
  global.window = new EventTarget()
  const scope = effectScope()
  try {
    const { usePointerDrag } = await server.ssrLoadModule('/src/shared/lib/usePointerDrag.ts')
    const moves = []
    const drag = scope.run(() => usePointerDrag((event, origin) => moves.push(event.clientX - origin.x)))
    await work({ drag, moves, scope, send: (type, x) => global.window.dispatchEvent(pointer(type, x)) })
  } finally {
    scope.stop()
    global.window = previous
  }
}

test('a drag follows the pointer from the press until it is released', () =>
  withWindow(async ({ drag, moves, send }) => {
    send('pointermove', 5)
    drag.start({ x: 10 })
    await nextTick()
    assert.equal(drag.isDragging.value, true)
    send('pointermove', 15)
    send('pointermove', 8)
    send('pointerup')
    send('pointermove', 40)
    assert.deepEqual(moves, [5, -2])
    assert.equal(drag.isDragging.value, false)
  }))

test('a drag ends when it is cancelled or its component is gone', () =>
  withWindow(async ({ drag, moves, scope, send }) => {
    drag.start({ x: 0 })
    await nextTick()
    send('pointercancel')
    send('pointermove', 3)
    drag.start({ x: 0 })
    await nextTick()
    scope.stop()
    send('pointermove', 4)
    assert.deepEqual(moves, [])
  }))
