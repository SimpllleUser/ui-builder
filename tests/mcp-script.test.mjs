import { test } from 'node:test'
import assert from 'node:assert/strict'
import { server, store } from './support.mjs'

const MODEL = '/src/modules/ui-builder'
const commands = () => server.ssrLoadModule(`${MODEL}/features/mcp-bridge/model/mcpCommands.ts`)

const codeProject = () =>
  JSON.stringify({
    version: 2,
    logic: 'script',
    layout: null,
    state: {},
    pages: [
      {
        id: 'p1',
        name: 'Home',
        path: '/',
        root: { id: 'root-canvas', type: 'VCard', name: 'Home', props: {}, classes: [], children: [], slots: {} },
      },
    ],
  })

test('a project without code refuses code and says how to get one', async () => {
  const { executeMcpCommand } = await commands()
  const { id } = executeMcpCommand(store, 'add_component', { type: 'VBtn' })
  for (const [command, args] of [
    ['set_script', { code: 'const a = 1' }],
    ['set_logic', { id, vShow: 'true' }],
    ['set_event', { id, click: { type: 'run', code: 'go()' } }],
    ['add_subtree', { tree: { type: 'VCard', script: 'const a = 1' } }],
  ])
    assert.throws(() => executeMcpCommand(store, command, args), /create_project \{ code: true \}/, command)
})

test('an agent writes global, page and element code and sees it', async () => {
  const { executeMcpCommand } = await commands()
  store.importDocument(codeProject())
  const { id } = executeMcpCommand(store, 'add_subtree', {
    tree: { type: 'VCard', vFor: '3', loop: { item: 'row' }, script: 'const open = ref(false)', vShow: 'row > 1' },
  })
  executeMcpCommand(store, 'set_script', { code: 'const total = ref(1)' })
  executeMcpCommand(store, 'set_script', { page: '/', code: 'const double = computed(() => total.value * 2)' })
  const document = executeMcpCommand(store, 'get_document')
  assert.equal(document.logic, 'script')
  assert.equal(document.script, 'const total = ref(1)')
  assert.match(document.pageScript, /double/)
  const node = executeMcpCommand(store, 'get_node', { id })
  assert.deepEqual([node.script, node.vShow, node.loop], ['const open = ref(false)', 'row > 1', { item: 'row' }])

  executeMcpCommand(store, 'set_logic', { id, key: 'row', vShow: null })
  assert.deepEqual(store.findNodeById(id).loop, { item: 'row', key: 'row' })
  assert.equal(store.findNodeById(id).vShow, undefined)
  executeMcpCommand(store, 'set_script', { id, code: '' })
  assert.equal(store.findNodeById(id).script, undefined)
})

test('code that cannot be read is refused and nothing changes; unknown names are reported', async () => {
  const { executeMcpCommand } = await commands()
  store.importDocument(codeProject())
  const { id } = executeMcpCommand(store, 'add_component', { type: 'VBtn' })
  assert.throws(() => executeMcpCommand(store, 'set_script', { code: 'const = 1' }), /cannot be read/)
  assert.throws(() => executeMcpCommand(store, 'set_script', { id: 'root-canvas', code: 'const a = 1' }), /page/)
  assert.throws(() => executeMcpCommand(store, 'set_binding', { id, vIf: 'a and b' }), /not a JavaScript expression/)
  assert.throws(() => executeMcpCommand(store, 'set_logic', { id, branch: 'maybe' }), /branch is one of/)
  assert.throws(() => executeMcpCommand(store, 'set_event', { id, click: { type: 'run', code: 'go(' } }), /run action/)
  assert.throws(() => executeMcpCommand(store, 'set_computed', { name: 'x', expression: '1' }), /set_script/)
  assert.equal(store.project.script, undefined)

  executeMcpCommand(store, 'set_event', { id, click: { type: 'run', code: 'missing()' } })
  const { errors } = executeMcpCommand(store, 'set_script', { code: 'const known = 1' })
  assert.match(errors.map(issue => issue.message).join(), /missing/)
})

test('a field of an element sees names as a template does, with the ones its repeat and event hand over', async () => {
  const { expressionScope } = await server.ssrLoadModule(`${MODEL}/entities/ui-node/index.ts`)
  store.importDocument(codeProject())
  const { executeMcpCommand } = await commands()
  executeMcpCommand(store, 'set_script', { code: 'const todos = ref([])' })
  const { id } = executeMcpCommand(store, 'add_subtree', {
    tree: { type: 'VCard', vFor: 'todos', script: 'const open = ref(false)' },
  })
  const without = expressionScope(store.project, 'p1', id, { withOwnScript: false })
  const within = expressionScope(store.project, 'p1', id, { withOwnScript: true, handed: ['value'] })
  assert.match(without.before, /const __names = __template\(\{ todos, item, index \}\)/)
  assert.doesNotMatch(without.before, /open/)
  assert.match(within.before, /let \{ todos, item, index, open \} = __names/)
  assert.match(within.before, /let value: any/)
  // The blocks must close, whatever the type annotation of handed names.
  assert.equal(within.before.split(';{').length, within.after.split('}').length)
})
