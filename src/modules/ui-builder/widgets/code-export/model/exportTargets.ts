import { isScriptProject } from '../../../entities/ui-node'
import type { Page, Prefab, Project, UiNode } from '../../../entities/ui-node'
import { toPascalCase } from '../../../../../shared/lib/pascalCase'
import { exportScriptProject, ScriptFileKind } from './scriptExport/exportProject'
import { exportLayout, exportPage, exportPrefab, StateSource, type VueFile } from './vueExport'

export enum ExportTargetKind {
  Page = 'page',
  Layout = 'layout',
  Component = 'component',
}

export interface ExportTarget {
  id: string
  kind: ExportTargetKind
  /** The page, layout or component name shown in the list. */
  title: string
  file: VueFile
}

const FALLBACK_NAME: Record<ExportTargetKind, string> = {
  [ExportTargetKind.Page]: 'Page',
  [ExportTargetKind.Layout]: 'AppLayout',
  [ExportTargetKind.Component]: 'Component',
}

/** `OrderDesk.vue`; a second file with the same name becomes `OrderDesk2.vue` so a folder of exports never overwrites itself. */
function uniqueFileName(title: string, kind: ExportTargetKind, taken: Set<string>): string {
  const base = toPascalCase(title) || FALLBACK_NAME[kind]
  let name = base
  for (let copy = 2; taken.has(name); copy++) name = `${base}${copy}`
  taken.add(name)
  return `${name}.vue`
}

const SCRIPT_TARGET_KINDS: Record<ScriptFileKind, ExportTargetKind> = {
  [ScriptFileKind.Page]: ExportTargetKind.Page,
  [ScriptFileKind.Layout]: ExportTargetKind.Layout,
  [ScriptFileKind.Component]: ExportTargetKind.Component,
  [ScriptFileKind.Block]: ExportTargetKind.Component,
}

/** With code the files work together (they share a store), so they are shown as the project export writes them. */
function scriptTargets(project: Project, prefabs: Prefab[]): ExportTarget[] {
  return exportScriptProject(project, prefabs).files.map(file => ({
    id: file.id,
    kind: SCRIPT_TARGET_KINDS[file.kind],
    title: file.title,
    file: { fileName: file.path.slice(file.path.lastIndexOf('/') + 1), code: file.code },
  }))
}

/** Everything that can be exported as code: each page, the shared layout and each saved component. */
export function buildExportTargets(project: Project, prefabs: Prefab[]): ExportTarget[] {
  if (isScriptProject(project)) return scriptTargets(project, prefabs)
  const taken = new Set<string>()
  const targets: ExportTarget[] = []
  const add = (id: string, kind: ExportTargetKind, title: string, build: (fileName: string) => VueFile) =>
    targets.push({ id, kind, title, file: build(uniqueFileName(title, kind, taken)) })

  for (const page of project.pages)
    add(page.id, ExportTargetKind.Page, page.name, name =>
      exportPage(page, project.state, name, StateSource.Local, project),
    )
  if (project.layout) {
    const layout: UiNode = project.layout
    add('layout', ExportTargetKind.Layout, 'Shared layout', name =>
      exportLayout(layout, project.state, name, StateSource.Local, project),
    )
  }
  for (const prefab of prefabs)
    add(prefab.prefabId, ExportTargetKind.Component, prefab.name, name =>
      exportPrefab(prefab, project.state, name, StateSource.Local, project),
    )
  return targets
}

/** What the dialog shows first: the page, layout or component being edited now. */
export function defaultTargetId(editing: { prefab: Prefab | null; layout: boolean; page: Page }): string {
  if (editing.prefab) return editing.prefab.prefabId
  return editing.layout ? 'layout' : editing.page.id
}
