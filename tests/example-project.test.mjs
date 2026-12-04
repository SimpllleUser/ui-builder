import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { server, store } from './support.mjs'
import { sourceServer, startRun } from './script-runtime.support.mjs'

const EXAMPLE = new URL('../docs/examples/todo-with-code.json', import.meta.url)
const text = readFileSync(EXAMPLE, 'utf8')

test('the example project is a valid project with code, and the audit finds nothing wrong', async () => {
  const { auditProject, isScriptProject } = await server.ssrLoadModule(
    '/src/modules/ui-builder/entities/ui-node/index.ts',
  )
  store.importDocument(text)
  assert.equal(isScriptProject(store.project), true)
  assert.deepEqual(
    store.pages.map(page => page.path),
    ['/', '/about'],
  )
  assert.deepEqual(
    auditProject(store.project, []).filter(issue => issue.severity === 'error'),
    [],
  )
})

test('the example runs: finishing todos changes the counter and the line under it', async () => {
  const files = await sourceServer()
  try {
    const { pages, script } = JSON.parse(text)
    const run = await startRun(files, { globalScript: script, pages })
    const shown = () => run.view().tree
    const texts = () => JSON.stringify(shown())
    assert.match(texts(), /2 left/)
    assert.match(texts(), /Keep going/)

    // Two todos are open; finishing one leaves one, and the line under the counter changes.
    const rows = () => run.drawnByName('Toggle')
    await run.clickKey(rows()[1].key)
    assert.match(texts(), /1 left/)
    assert.match(texts(), /Almost there/)
    await run.clickKey(rows()[2].key)
    assert.match(texts(), /All done!/)
    assert.deepEqual(run.view().problems, [])
  } finally {
    await files.close()
  }
})
