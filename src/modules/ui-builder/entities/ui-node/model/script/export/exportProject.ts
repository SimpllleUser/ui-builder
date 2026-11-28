/**
 * A project with code as Vue files: the global script becomes a Pinia store, a page's script its `<script setup>`,
 * and an element with a script of its own a component. Names reach a component the way they are written: the
 * store directly, the page's through provide / inject, a repeat's as props.
 */
import {
  AppHelper,
  declarationsOf,
  freeNamesOf,
  splitImports,
  syntaxProblemOfScript,
  vueImportsOf,
  type Binding,
} from '../../../../../../../shared/lib/js-analysis'
import { toPascalCase } from '../../../../../../../shared/lib/pascalCase'
import { globalBindings, loopNames, walkScoped } from '../scope'
import { styleClassSheet } from '../../styleClasses'
import { walkNodes } from '../../treeUtils'
import type { Page, Prefab, Project, UiNode } from '../../types'
import { renderNodes, type TemplateContext } from '../../vueTemplate'
import { scriptBlock } from './scriptBlock'
import { ScriptFileKind, type FileRequest, type ScriptExport, type Writer } from './types'
import { namesOfTree } from './usedNames'

export { ScriptFileKind } from './types'
export type { ScriptExport, ScriptFile } from './types'

const INDENT = '  '
const indented = (code: string) =>
  code
    .split('\n')
    .map(line => (line ? INDENT + line : line))
    .join('\n')

/** Names that unique files can be saved under. */
function namer(fallback: string) {
  const taken = new Set<string>()
  return (title: string) => {
    const base = toPascalCase(title).replace(/^(?=\d)/, fallback) || fallback
    let name = base
    for (let copy = 2; taken.has(name.toLowerCase()); copy++) name = `${base}${copy}`
    taken.add(name.toLowerCase())
    return name
  }
}

/** Writes one file and, before it, the components its elements with code became. */
function writeFile(request: FileRequest, writer: Writer) {
  const { root, script, kind, inherited } = request
  const own = declarationsOf(script).map(binding => binding.name)
  const visible = new Set([...inherited, ...own])
  const provided = new Set<string>()
  const blocks: string[] = []
  const context: TemplateContext = {
    known: new Set(),
    helpers: new Set(),
    usage: { router: false, messages: false },
    styles: new Set(),
    forms: [],
    script: {
      root: kind === ScriptFileKind.Block ? root : null,
      extract: node => {
        const name = writer.blockName(`${node.name} block`)
        const used = namesOfTree(node, true)
        const handed = (writer.repeats.get(node.id) ?? []).filter(item => used.has(item))
        own.filter(item => used.has(item)).forEach(item => provided.add(item))
        writeFile(
          {
            kind: ScriptFileKind.Block,
            id: node.id,
            title: name,
            path: `components/${name}.vue`,
            root: node,
            script: node.script ?? '',
            inherited: visible,
            handed,
          },
          writer,
        )
        blocks.push(node.id)
        return { tag: name, attributes: handed.map(item => `:${item}="${item}"`) }
      },
    },
  }
  const markup = renderNodes([root], context, 1)
  const head = scriptBlock(request, writer, context, [...provided], blocks)
  writer.usesRouter ||= context.usage.router
  writer.usesMessages ||= context.usage.messages
  const rules = [styleClassSheet(writer.project.styleClasses, [root]), ...context.styles].filter(Boolean)
  const styles = rules.length ? `\n<style>\n${rules.join('\n')}\n</style>\n` : ''
  writer.files.push({
    kind,
    id: request.id,
    title: request.title,
    path: request.path,
    code: `${head}<template>\n${markup.join('\n')}\n</template>\n${styles}`,
  })
}

/** Names of the repeats and table cells around every element, its own repeat included. */
function repeatNames(project: Project, prefabs: Prefab[]): Map<string, string[]> {
  const found = new Map<string, string[]>()
  const visit = (node: UiNode, around: string[]) => {
    const names = node.vFor ? [...around, ...Object.values(loopNames(node))] : around
    found.set(node.id, [...new Set(names)])
    node.children.forEach(child => visit(child, names))
    for (const [slot, nodes] of Object.entries(node.slots))
      nodes.forEach(child => visit(child, slot === 'default' ? names : [...names, 'item', 'value', 'index']))
  }
  const roots = [
    ...project.pages.map(page => page.root),
    ...(project.layout ? [project.layout] : []),
    ...prefabs.map(prefab => prefab.node),
  ]
  roots.forEach(root => visit(root, []))
  return found
}

function storeFile(project: Project, global: Binding[], writer: Writer): string | null {
  if (!global.length) return null
  const { imports, body } = splitImports(project.script ?? '')
  const vue = vueImportsOf(body)
  const used = new Set(freeNamesOf(body))
  const needs = (helper: AppHelper) => used.has(helper) && !global.some(binding => binding.name === helper)
  const usesRouter = needs(AppHelper.Router)
  const usesMessages = needs(AppHelper.ShowMessage)
  writer.usesRouter ||= usesRouter
  writer.usesMessages ||= usesMessages
  // Pinia runs a setup store with the application's context, so these work here as in a component.
  const taken = [
    ...(usesRouter ? ['const router = useRouter()'] : []),
    ...(usesMessages ? ['const { show: showMessage } = useMessagesStore()'] : []),
  ]
  return [
    "import { defineStore } from 'pinia'",
    ...(usesRouter ? ["import { useRouter } from 'vue-router'"] : []),
    ...(usesMessages ? ["import { useMessagesStore } from './messages'"] : []),
    ...(vue.length ? [`import { ${vue.join(', ')} } from 'vue'`] : []),
    ...imports,
    '',
    '/** What every page shares. */',
    "export const useProjectStore = defineStore('project', () => {",
    ...taken.map(line => `${INDENT}${line}`),
    indented(body),
    '',
    `${INDENT}return { ${global.map(binding => binding.name).join(', ')} }`,
    '})',
    '',
  ].join('\n')
}

export function exportScriptProject(project: Project, prefabs: Prefab[] = []): ScriptExport {
  const writer: Writer = {
    project,
    global: globalBindings(project),
    files: [],
    blockName: namer('Block'),
    repeats: repeatNames(project, prefabs),
    usesRouter: false,
    usesMessages: false,
  }
  const none: ReadonlySet<string> = new Set()
  const plain = { inherited: none, handed: [], script: '' }
  const pageName = namer('Page')
  for (const page of project.pages) {
    const name = pageName(page.name)
    writeFile(
      {
        ...plain,
        kind: ScriptFileKind.Page,
        id: page.id,
        title: page.name,
        path: `pages/${name}.vue`,
        root: page.root,
        script: page.script ?? '',
      },
      writer,
    )
  }
  if (project.layout) {
    writeFile(
      {
        ...plain,
        kind: ScriptFileKind.Layout,
        id: 'layout',
        title: 'Shared layout',
        path: 'layouts/AppLayout.vue',
        root: project.layout,
      },
      writer,
    )
  }
  const componentName = namer('Component')
  for (const prefab of prefabs) {
    const name = componentName(prefab.name)
    writeFile(
      {
        ...plain,
        kind: ScriptFileKind.Component,
        id: prefab.prefabId,
        title: prefab.name,
        path: `components/${name}.vue`,
        root: prefab.node,
        prefab,
      },
      writer,
    )
  }
  const store = storeFile(project, writer.global, writer)
  return {
    store,
    files: writer.files,
    usesRouter: writer.usesRouter,
    usesMessages: writer.usesMessages,
  }
}

/** Whether any script of the project cannot be read, which would make the exported files unreadable too. */
export function unreadableScripts(project: Project, prefabs: Prefab[] = []): string[] {
  const elements = [...walkScoped(project)].map(scoped => scoped.node)
  const saved = prefabs.flatMap(prefab => [...walkNodes(prefab.node)])
  const scripts: Array<[string, string | undefined]> = [
    ['the global code', project.script],
    ...project.pages.map((page: Page): [string, string | undefined] => [`the page “${page.name}”`, page.script]),
    ...[...elements, ...saved].map((node): [string, string | undefined] => [`“${node.name}”`, node.script]),
  ]
  return scripts.filter(([, code]) => code?.trim() && syntaxProblemOfScript(code)).map(([where]) => where)
}
