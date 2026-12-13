import { test } from 'node:test'
import assert from 'node:assert/strict'
import { server } from './support.mjs'

const load = () => server.ssrLoadModule('/src/modules/ui-builder/widgets/main-canvas/model/wireframeLabels.ts')
const element = (id, top, left, text = id) => ({ id, text, box: { top, left, width: 100, height: 40 } })

test('a wireframe label names the component, then the element or what it says', async () => {
  const { wireframeLabel } = await load()
  assert.equal(wireframeLabel('Card', 'Card', {}), 'Card')
  assert.equal(wireframeLabel('Card', 'Oxygen', {}), 'Card · Oxygen')
  assert.equal(wireframeLabel('Input Field', 'Input Field', { label: 'Email' }), 'Input Field · Email')
  assert.equal(wireframeLabel('Col', 'Col', {}, '4/12'), 'Col · 4/12')
  assert.equal(wireframeLabel('Col', 'Sidebar', {}, '3/12'), 'Col · Sidebar · 3/12')
})

test('wireframe labels sit on the top edge and move aside instead of covering each other', async () => {
  const { placeLabels } = await load()
  const [row, column, card, below] = placeLabels([
    element('Row', 100, 20),
    element('Col', 100, 20),
    element('Card', 104, 20),
    element('Below', 200, 20),
  ])
  assert.deepEqual([row.top, row.left], [93, 20])
  assert.ok(column.left > row.left + row.text.length * 6, 'the second label starts after the first')
  assert.ok(card.left > column.left, 'a nearly equal edge counts as the same line')
  assert.equal(below.left, 20)
  assert.equal(placeLabels([element('Top', 0, -12)])[0].top, 0, 'a label never leaves the canvas')
})
