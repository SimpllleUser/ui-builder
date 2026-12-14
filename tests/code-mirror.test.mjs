import { test } from 'node:test'
import assert from 'node:assert/strict'
import { CompletionContext } from '@codemirror/autocomplete'
import { javascript } from '@codemirror/lang-javascript'
import { EditorState, Text } from '@codemirror/state'
import { server } from './support.mjs'

const load = name => server.ssrLoadModule(`/src/shared/ui/code-mirror/extensions/${name}.ts`)
const stateOf = doc => EditorState.create({ doc, extensions: [javascript()] })

test('keywords, literals, comments and Vue functions are coloured, and template code is not text', async () => {
  const { syntaxRanges, SyntaxClass } = await load('highlight')
  const coloured = code => syntaxRanges(stateOf(code)).map(({ from, to, kind }) => [code.slice(from, to), kind])
  assert.deepEqual(coloured('const a = ref(1) // one'), [
    ['const', SyntaxClass.Keyword],
    ['ref', SyntaxClass.Vue],
    ['1', SyntaxClass.Literal],
    ['// one', SyntaxClass.Comment],
  ])
  assert.deepEqual(coloured('x = `a${b + 2}c`'), [
    ['`a', SyntaxClass.Literal],
    ['2', SyntaxClass.Literal],
    ['c`', SyntaxClass.Literal],
  ])
  assert.deepEqual(coloured('item.ref'), [])
  // Half-typed code keeps its colours after the place that is not finished.
  assert.ok(coloured("let a = 'x\nconst b = 1").some(([text]) => text === 'const'))
})

test('completion opens at a name or a member, and an item may replace the dot before it', async () => {
  const { typeCompletionSource } = await load('typeHelp')
  const asked = []
  const client = {
    complete: async (code, position) => {
      asked.push(position)
      return [{ kind: 'property', label: 'name', insert: '?.name', from: position - 2, to: position }]
    },
  }
  const complete = (code, explicit = false) =>
    typeCompletionSource(client)(new CompletionContext(stateOf(code), code.length, explicit))

  assert.equal(await complete('a = '), null)
  assert.deepEqual(asked, [])
  assert.equal((await complete('a = ', true)).from, 4)

  const { from, filter, options } = await complete('a.n')
  assert.deepEqual([from, filter], [2, false])
  let state = stateOf('a.n')
  const view = { state, dispatch: spec => (state = state.update(spec).state) }
  options[0].apply(view, options[0], 2, 3)
  assert.equal(state.doc.toString(), 'a?.name')
})

test('problems are underlined where they are, and those that do not fit the text are left out', async () => {
  const { diagnosticsOf } = await load('problems')
  const doc = Text.of(['a.b', '  boom()'])
  const types = [
    { from: 2, to: 3, message: 'no b' },
    { from: 90, to: 95, message: 'old' },
  ]
  const errors = new Map([
    [2, 'failed'],
    [9, 'gone'],
  ])
  const found = diagnosticsOf(doc, types, errors)
  assert.deepEqual(
    found.map(({ from, to, severity }) => [from, to, severity]),
    [
      [2, 3, 'warning'],
      [6, 12, 'error'],
    ],
  )
})
