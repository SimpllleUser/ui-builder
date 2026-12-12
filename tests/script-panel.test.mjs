import { test, before } from 'node:test'
import assert from 'node:assert/strict'
import { server } from './support.mjs'

let useScriptPanel
let ScriptLevel

before(async () => {
  ;({ useScriptPanel } = await server.ssrLoadModule(
    '/src/modules/ui-builder/features/edit-script/model/useScriptPanel.ts',
  ))
  ;({ ScriptLevel } = await server.ssrLoadModule(
    '/src/modules/ui-builder/entities/ui-node/model/script/editorScope.ts',
  ))
})

test('toggle opens the code panel on the asked level and closes it the next time', () => {
  const { panel, toggle, close } = useScriptPanel()
  close()
  toggle(ScriptLevel.Global)
  assert.equal(panel.isOpen, true)
  assert.equal(panel.level, ScriptLevel.Global)
  toggle(ScriptLevel.Global)
  assert.equal(panel.isOpen, false)
})

test('closing with toggle leaves the level as it was, opening again starts on the asked one', () => {
  const { panel, open, toggle, close } = useScriptPanel()
  open(ScriptLevel.Page)
  toggle(ScriptLevel.Global)
  assert.equal(panel.isOpen, false)
  assert.equal(panel.level, ScriptLevel.Page)
  toggle(ScriptLevel.Global)
  assert.equal(panel.level, ScriptLevel.Global)
  close()
})
