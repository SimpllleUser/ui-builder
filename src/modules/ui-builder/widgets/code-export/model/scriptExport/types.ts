import type { Binding } from '../../../../../../shared/lib/js-analysis/index'
import type { Prefab, Project, UiNode } from '../../../../entities/ui-node'

export enum ScriptFileKind {
  Page = 'page',
  Layout = 'layout',
  Component = 'component',
  /** An element with a script of its own. */
  Block = 'block',
}

export interface ScriptFile {
  kind: ScriptFileKind
  /** The page, saved component or element it was written from. */
  id: string
  title: string
  /** Inside `src`, such as `pages/Home.vue`. */
  path: string
  code: string
}

export interface ScriptExport {
  /** `stores/project.js`, or null when the global script declares nothing. */
  store: string | null
  files: ScriptFile[]
  usesRouter: boolean
  usesMessages: boolean
}

export interface FileRequest {
  kind: ScriptFileKind
  id: string
  title: string
  path: string
  root: UiNode
  script: string
  /** Names declared by the files this one is used in. */
  inherited: ReadonlySet<string>
  /** Names of repeats handed over as props. */
  handed: string[]
  prefab?: Prefab
}

export interface Writer {
  project: Project
  global: Binding[]
  files: ScriptFile[]
  blockName: (title: string) => string
  /** The repeat names every element can see, by element. */
  repeats: ReadonlyMap<string, string[]>
  usesRouter: boolean
  usesMessages: boolean
}
