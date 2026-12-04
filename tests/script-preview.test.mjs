import { test, before, after } from 'node:test'
import assert from 'node:assert/strict'
import { button, node, page, sourceServer, startRun, text } from './script-runtime.support.mjs'

let server
before(async () => (server = await sourceServer()))
after(() => server.close())

const SCRIPT = `const flag = ref(true)
const a = ref(1)
const b = ref(2)
const double = computed(() => a.value * 2)
const picked = () => (flag.value ? 'yes' : 'no')
const cart = reactive({ items: ['x'] })`

const readersPage = () =>
  page(
    [
      text('ternary', '{{ flag ? a : b }}'),
      text('direct', '{{ a }}'),
      text('computedText', '{{ double }}'),
      text('viaFunction', '{{ picked() }}'),
      text('conditional', 'shown', { vIf: 'b > 0' }),
      text('otherwise', 'hidden', { branch: 'else' }),
      text('row', '{{ item }}', { vFor: 'cart.items' }),
      text('still', 'no variables'),
      button('flip', 'flag = false'),
    ],
    SCRIPT,
  )

test('readers are the elements that really read the variable, through computed values, functions and repeats', async () => {
  const run = await startRun(server, { pages: [readersPage()] })
  assert.deepEqual(await run.readers({ name: 'a' }), ['ternary', 'direct', 'computedText'])
  assert.deepEqual(await run.readers({ name: 'double' }), ['computedText'])
  assert.deepEqual(await run.readers({ name: 'flag' }), ['ternary', 'viaFunction'])
  // Only the branch of the ternary that was taken counts.
  assert.deepEqual(await run.readers({ name: 'b' }), ['conditional'])
  assert.deepEqual(await run.readers({ name: 'cart' }), ['row'])
  assert.deepEqual(await run.readers({ name: 'missing' }), [])

  await run.click('flip')
  assert.deepEqual(await run.readers({ name: 'b' }), ['ternary', 'conditional'])
})

test('an element variable is looked for in one copy or in all of them', async () => {
  const card = node('VCard', {
    id: 'card',
    vFor: '2',
    script: 'const open = ref(false)',
    children: [text('state', '{{ open }}')],
  })
  const run = await startRun(server, { pages: [page([card])] })
  assert.deepEqual(await run.readers({ name: 'open', owner: 'card' }), ['state', 'state'])
  assert.deepEqual(await run.readers({ name: 'open', copy: run.drawn('card')[1].key }), ['state'])
  assert.deepEqual(
    run.view().locals.map(local => [local.owner, local.name, local.value]),
    [
      ['card', 'open', 'false'],
      ['card', 'open', 'false'],
    ],
  )
})

test('an error thrown inside a function names the script and the line', async () => {
  const script = `const x = null
function fail() {
  return x.oops
}`
  const run = await startRun(server, { pages: [page([button('go', 'fail()')], script)] })
  await run.click('go')
  const [problem] = run.view().problems
  assert.deepEqual([problem.script, problem.line], ['p1', 3])
})

test('data survives new code while its starting value is the same', async () => {
  const code = (start, label) => `class Counter {
  total = 0
  add() { this.total++ }
}
const box = ref(new Counter())
const seen = reactive(new Set([1]))
const count = ref(${start})
const label = () => '${label}'
const change = () => { box.value.add(); seen.add(2); count.value++ }`
  const children = () => [
    text('out', '{{ box.total }} {{ seen.size }} {{ count }} {{ label() }}'),
    button('go', 'change()'),
  ]
  const first = await startRun(server, { pages: [page(children(), code(0, 'old'))] })
  await first.click('go')
  const carried = first.view().memory

  const same = await startRun(server, { pages: [page(children(), code(0, 'new'))], carried })
  assert.equal(same.drawn('out')[0].text, '1 2 1 new')
  await same.click('go')
  assert.equal(same.drawn('out')[0].text, '2 2 2 new')

  const restarted = await startRun(server, { pages: [page(children(), code(10, 'new'))], carried })
  assert.equal(restarted.drawn('out')[0].text, '1 2 10 new')
})
