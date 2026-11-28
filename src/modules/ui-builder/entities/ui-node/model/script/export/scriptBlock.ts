/** The `<script setup>` of one exported file: how every name it uses reaches it. */
import {
  AppHelper,
  BindingKind,
  declarationsOf,
  freeNamesOf,
  splitImports,
  vueImportsOf,
} from '../../../../../../../shared/lib/js-analysis'
import { PrefabPropType } from '../../enums'
import { helperSources } from '../../expressionToJs'
import type { ExportedForm, TemplateContext } from '../../vueTemplate'
import { ScriptFileKind, type FileRequest, type Writer } from './types'
import { namesOfTree } from './usedNames'

const INDENT = '  '
const STORE_IMPORT = "import { useProjectStore } from '../stores/project'"
const MESSAGES_IMPORT = "import { useMessagesStore } from '../stores/messages'"
const PROP_TYPES: Record<PrefabPropType, string> = {
  [PrefabPropType.Text]: 'String',
  [PrefabPropType.Number]: 'Number',
  [PrefabPropType.Boolean]: 'Boolean',
  [PrefabPropType.Choice]: 'String',
  [PrefabPropType.Color]: 'String',
  [PrefabPropType.Link]: 'String',
}
/** State kept by the store that has to stay reactive after it is taken out of it. */
const NEEDS_TO_REF: ReadonlySet<BindingKind> = new Set([BindingKind.Ref, BindingKind.Computed])

const indented = (code: string) =>
  code
    .split('\n')
    .map(line => (line ? INDENT + line : line))
    .join('\n')

const ROOT_AND_REST = /^([A-Za-z_$][\w$]*)(.*)$/

/**
 * Remembers what the linked fields of a form hold at the start and puts it back, as Preview does. A field linked to
 * a name of a repeat has no one value to remember, so it is left alone.
 */
function resetFunction({ ref, resetName, variables }: ExportedForm, isDeclared: (name: string) => boolean): string {
  const fields = variables.flatMap(model => {
    const [, root, rest] = ROOT_AND_REST.exec(model.trim()) ?? []
    if (!root || !isDeclared(root)) return []
    // `unref` reads a ref and passes a reactive object through; a ref itself is written through `.value`.
    const place = rest ? `unref(${root})${rest}` : `${root}.value`
    return [`${INDENT}[() => ${rest ? place : `unref(${root})`}, value => (${place} = value)],`]
  })
  return [
    `const ${ref} = ref(null)`,
    `const ${ref}Fields = [`,
    ...fields,
    ']',
    `const ${ref}Start = ${ref}Fields.map(([read]) => JSON.stringify(read() ?? null))`,
    `const ${resetName} = () => {`,
    `${INDENT}${ref}Fields.forEach(([, write], index) => write(JSON.parse(${ref}Start[index])))`,
    `${INDENT}nextTick(() => ${ref}.value?.resetValidation())`,
    '}',
  ].join('\n')
}

export function scriptBlock(
  request: FileRequest,
  writer: Writer,
  context: TemplateContext,
  provided: string[],
  blocks: string[],
): string {
  const { root, script, inherited, handed, prefab } = request
  const { imports: ownImports, body } = splitImports(script)
  const own = new Set(declarationsOf(script).map(binding => binding.name))
  const used = namesOfTree(root, request.kind === ScriptFileKind.Block)
  freeNamesOf(script).forEach(name => used.add(name))
  const isLocal = (name: string) => own.has(name) || inherited.has(name) || handed.includes(name)
  const fromStore = writer.global.filter(({ name }) => used.has(name) && !isLocal(name))
  const refs = fromStore.filter(({ kind }) => NEEDS_TO_REF.has(kind)).map(({ name }) => name)
  const direct = fromStore.filter(({ kind }) => !NEEDS_TO_REF.has(kind)).map(({ name }) => name)
  const injected = [...inherited].filter(name => used.has(name) && !own.has(name) && !handed.includes(name))
  const { usage, forms, helpers } = context
  // A name the project declares itself is its own, not the application's.
  const isGlobal = (name: string) => writer.global.some(binding => binding.name === name)
  const needs = (helper: AppHelper) => used.has(helper) && !isLocal(helper) && !isGlobal(helper)
  usage.router ||= needs(AppHelper.Router)
  usage.messages ||= needs(AppHelper.ShowMessage)
  const declared = new Set([...own, ...injected, ...fromStore.map(binding => binding.name)])
  const isDeclared = (name: string) => declared.has(name)

  const vue = new Set([
    ...vueImportsOf(body),
    ...(injected.length ? ['inject'] : []),
    ...(provided.length ? ['provide'] : []),
    ...(forms.length ? ['nextTick', 'ref', 'unref'] : []),
  ])
  const imports = [
    ...ownImports,
    ...(refs.length ? ["import { storeToRefs } from 'pinia'"] : []),
    ...(vue.size ? [`import { ${[...vue].join(', ')} } from 'vue'`] : []),
    ...(usage.router ? ["import { useRouter } from 'vue-router'"] : []),
    ...(usage.messages ? [MESSAGES_IMPORT] : []),
    ...(fromStore.length ? [STORE_IMPORT] : []),
    ...writer.files
      .filter(file => file.kind === ScriptFileKind.Block && blocks.includes(file.id))
      // A component sits beside the others it uses, a page one folder away.
      .map(
        file =>
          `import ${file.title} from '${request.kind === ScriptFileKind.Block ? './' : '../components/'}${file.title}.vue'`,
      ),
  ]
  const props = prefab?.props?.map(
    prop => `${INDENT}${prop.name}: { type: ${PROP_TYPES[prop.type ?? PrefabPropType.Text]} },`,
  )
  const sections = [
    imports,
    props?.length ? ['const props = defineProps({', ...props, '})'] : [],
    handed.length
      ? [`const { ${handed.join(', ')} } = defineProps([${handed.map(name => `'${name}'`).join(', ')}])`]
      : [],
    fromStore.length
      ? [
          'const projectStore = useProjectStore()',
          ...(refs.length ? [`const { ${refs.join(', ')} } = storeToRefs(projectStore)`] : []),
          ...(direct.length ? [`const { ${direct.join(', ')} } = projectStore`] : []),
        ]
      : [],
    injected.map(name => `const ${name} = inject('${name}')`),
    usage.router ? ['const router = useRouter()'] : [],
    usage.messages ? ['const { show: showMessage } = useMessagesStore()'] : [],
    helpers.size ? helperSources(helpers) : [],
    body ? [body] : [],
    provided.map(name => `provide('${name}', ${name})`),
    forms.map(form => resetFunction(form, isDeclared)),
  ].filter(section => section.length)
  return sections.length
    ? `<script setup>\n${sections.map(section => section.join('\n')).join('\n\n')}\n</script>\n\n`
    : ''
}
