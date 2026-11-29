import { test, before, after } from 'node:test'
import assert from 'node:assert/strict'
import { sourceServer } from './script-runtime.support.mjs'

const PREVIEW = '/src/modules/ui-builder/entities/ui-node/model/script/preview'
let server, changes, interactionLog, analysis, editing, drafts
before(async () => {
  server = await sourceServer()
  changes = await server.ssrLoadModule(`${PREVIEW}/changes.ts`)
  interactionLog = await server.ssrLoadModule(`${PREVIEW}/interactionLog.ts`)
  analysis = await server.ssrLoadModule('/src/shared/lib/js-analysis/index.ts')
  editing = await server.ssrLoadModule('/src/shared/lib/js-language/editing.ts')
  drafts = await server.ssrLoadModule('/src/modules/ui-builder/features/edit-script/model/draftStorage.ts')
})
after(() => server.close())

const element = (key, extra = {}) => ({ id: key.split('#')[0], key, children: [], ...extra })

test('only the elements that look different are named, and of what appeared only the outermost', () => {
  const before = element('root', { children: [element('a', { text: '1' }), element('b'), element('gone')] })
  const after = element('root', {
    children: [element('a', { text: '2' }), element('b'), element('new', { children: [element('inside')] })],
  })
  assert.deepEqual(
    changes.elementChanges(before, after).map(change => [change.key, change.kind]),
    [
      ['a', 'changed'],
      ['new', 'added'],
      ['gone', 'removed'],
    ],
  )
})

test('a copy contains what continues its key, not what only starts like it', () => {
  assert.equal(changes.isWithin('page/list#1/name', 'page/list#1'), true)
  assert.equal(changes.isWithin('page/list#10', 'page/list#1'), false)
})

test('changed variables are found among shared, page and element ones', () => {
  const view = (count, open) => ({
    state: { count, same: [1] },
    locals: [{ copy: 'k', owner: 'card', name: 'open', value: open }],
  })
  assert.deepEqual(changes.valueChanges(view(1, 'false'), view(2, 'true')), [
    { name: 'count', before: '1', after: '2' },
    { name: 'open', owner: 'card', copy: 'k', before: 'false', after: 'true' },
  ])
  assert.deepEqual(
    changes.valueChanges(view(1, 'false'), view(2, 'false'), () => false),
    [],
  )
})

test('the log keeps one entry for typing, and separates what happens on its own', () => {
  const log = interactionLog.createInteractionLog()
  const changed = (from, to) => ({ variables: [{ name: 'q', before: from, after: to }], elements: [] })
  const first = log.begin('input', 'Input in “q”')
  log.observe(changed('', 'a'))
  log.end(first)
  const second = log.begin('input', 'Input in “q”')
  log.observe(changed('a', 'ab'))
  log.end(second)
  log.observe(changed('ab', 'z'))
  assert.deepEqual(
    log.entries.value.map(entry => [entry.kind, entry.variables[0].before, entry.variables[0].after]),
    [
      ['input', '', 'ab'],
      ['later', 'ab', 'z'],
    ],
  )
  // What ends where it began is no change.
  log.observe(changed('z', 'ab'))
  assert.deepEqual(log.entries.value[1].variables, [])
})

test('a guarded script keeps its lines, runs past a failing statement and hands over its declarations', () => {
  const code = `import { ref } from 'vue'
const a = 1, b = a + 1
const bad = a.x.y
null.z
const c = [
  b,
]`
  const guarded = analysis.guardStatements(code, 'report', names => `;keep(${JSON.stringify(names)})`)
  assert.equal(guarded.split('\n').length, code.split('\n').length)
  const lines = []
  const kept = []
  const result = new Function('report', 'keep', `${guarded}\nreturn { b, bad, c }`)(
    (error, line) => lines.push(line),
    names => kept.push(names.join()),
  )
  assert.deepEqual(result, { b: 2, bad: undefined, c: [2] })
  assert.deepEqual(lines, [3, 4])
  assert.deepEqual(kept, ['a,b', 'bad', 'c'])
})

test('the name under the mouse is a variable, not a property or a number', () => {
  const code = 'total.value + 12 + [...items]'
  assert.equal(editing.nameAt(code, 2), 'total')
  assert.equal(editing.nameAt(code, 7), null)
  assert.equal(editing.nameAt(code, 14), null)
  assert.equal(editing.nameAt(code, 24), 'items')
  assert.equal(editing.nameAt(code, 5), null)
})

test('drafts are kept for each project and broken ones are left out', () => {
  const stored = new Map()
  globalThis.localStorage = {
    getItem: key => stored.get(key) ?? null,
    setItem: (key, value) => stored.set(key, value),
    removeItem: key => stored.delete(key),
  }
  drafts.saveDrafts('one', { global: { text: 'a', base: '' } })
  assert.deepEqual(drafts.loadDrafts('one'), { global: { text: 'a', base: '' } })
  assert.deepEqual(drafts.loadDrafts('two'), {})
  stored.set('ui-builder:code-drafts:two', '{"global":{"text":1}}')
  assert.deepEqual(drafts.loadDrafts('two'), {})
  drafts.saveDrafts('one', {})
  assert.equal(stored.has('ui-builder:code-drafts:one'), false)
  delete globalThis.localStorage
})
