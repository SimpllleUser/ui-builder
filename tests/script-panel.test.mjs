import { test } from 'node:test'
import assert from 'node:assert/strict'
import { server } from './support.mjs'

const loadPanel = async () => {
  const { useScriptPanel } = await server.ssrLoadModule(
    '/src/modules/ui-builder/features/edit-script/model/useScriptPanel.ts',
  )
  const { ScriptLevel } = await server.ssrLoadModule(
    '/src/modules/ui-builder/entities/ui-node/model/script/editorScope.ts',
  )
  return { ...useScriptPanel(), ScriptLevel }
}

test('toggle opens the code panel on the asked level and closes it the next time', async () => {
  const { panel, toggle, close, ScriptLevel } = await loadPanel()
  close()
  toggle(ScriptLevel.Global)
  assert.equal(panel.isOpen, true)
  assert.equal(panel.level, ScriptLevel.Global)
  toggle(ScriptLevel.Global)
  assert.equal(panel.isOpen, false)
})

test('closing with toggle leaves the level as it was, opening again starts on the asked one', async () => {
  const { panel, open, toggle, close, ScriptLevel } = await loadPanel()
  open(ScriptLevel.Page)
  toggle(ScriptLevel.Global)
  assert.equal(panel.isOpen, false)
  assert.equal(panel.level, ScriptLevel.Page)
  toggle(ScriptLevel.Global)
  assert.equal(panel.level, ScriptLevel.Global)
  close()
})

test('selecting an element moves the panel to its code, unless the open script has unapplied text', async () => {
  const { levelOnSelection } = await server.ssrLoadModule(
    '/src/modules/ui-builder/features/edit-script/model/levelOnSelection.ts',
  )
  const { ScriptLevel } = await loadPanel()
  assert.equal(levelOnSelection(ScriptLevel.Global, false), ScriptLevel.Element)
  assert.equal(levelOnSelection(ScriptLevel.Page, false), ScriptLevel.Element)
  assert.equal(levelOnSelection(ScriptLevel.Global, true), ScriptLevel.Global)
})
