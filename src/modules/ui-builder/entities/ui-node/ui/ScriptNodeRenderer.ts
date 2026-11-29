/** Draws the page a project's code worked out. Nothing is evaluated here: values arrive ready. */
import {
  defineComponent,
  h,
  onBeforeUnmount,
  ref,
  resolveDynamicComponent,
  type Component,
  type PropType,
  type Slot,
  type VNode,
} from 'vue'
import * as Components from 'vuetify/components'
import { behaviorOf, clickEventOf, componentProps } from '../model/componentBehaviors'
import { getComponentDef } from '../model/componentDefinitions'
import { OUTLET_NODE_TYPE, TEXT_NODE_TYPE } from '../model/constants'
import { ClickEvent, EventName } from '../model/enums'
import { actionsOf } from '../model/events'
import { isForm } from '../model/forms'
import { hasOverrides, responsiveRules } from '../model/responsiveStyle'
import { applyMask } from '../model/runtime'
import type { ResolvedNode } from '../model/script/preview/protocol'
import { useUiTreeStore } from '../model/store'
import type { UiNode } from '../model/types'
import { vuetifyRules } from '../model/validationRules'
import { generatedSlots } from './generatedSlots'

/** Lets the editor find the element that was drawn for a key. */
export const PREVIEW_KEY_ATTRIBUTE = 'data-preview-key'

/** Only properties the element has may be filled: the values come from code, the names must not. */
const filled = (node: UiNode, values: Record<string, unknown> = {}) => ({
  ...node.props,
  ...Object.fromEntries(Object.entries(values).filter(([name]) => Object.hasOwn(node.props, name))),
})

const ScriptNodeRenderer = defineComponent({
  name: 'ScriptNodeRenderer',
  props: { resolved: { type: Object as PropType<ResolvedNode>, required: true } },
  setup(props) {
    const store = useUiTreeStore()
    const form = ref<{ resetValidation?: () => void } | null>(null)
    const node = store.scriptElements.get(props.resolved.id)
    if (node && isForm(node))
      onBeforeUnmount(store.registerScriptForm(props.resolved.key, () => form.value?.resetValidation?.()))

    const render = (nodes: ResolvedNode[]): VNode[] =>
      nodes.map(child => h(ScriptNodeRenderer, { key: child.key, resolved: child }))

    /** Default, named and per-row slots. A row is found by what it holds, as a table may sort and page. */
    const slotsOf = (element: UiNode): Record<string, Slot> => {
      const { children, slots, rows } = props.resolved
      const result: Record<string, Slot> = {}
      // An empty slot would take the place of a `text` property.
      if (!getComponentDef(element.type)?.isLeaf && children.length) result.default = () => render(children)
      for (const [name, nodes] of Object.entries(slots ?? {})) result[name] = () => render(nodes)
      for (const [name, list] of Object.entries(rows ?? {}))
        result[name] = (passed: { item: unknown; index: number }) => {
          const wanted = JSON.stringify(passed.item)
          const row = list.find(entry => JSON.stringify(entry.item) === wanted) ?? list[passed.index]
          return row ? render(row.nodes) : []
        }
      return result
    }

    const events = (element: UiNode): Record<string, unknown> => {
      const { key, model } = props.resolved
      const bindings: Record<string, unknown> = {}
      const { mask } = element.props
      if (element.model) bindings.modelValue = model
      if (element.model || actionsOf(element.events, EventName.Change).length) {
        bindings['onUpdate:modelValue'] = (value: unknown) => {
          const masked = typeof value === 'string' && typeof mask === 'string' && mask ? applyMask(value, mask) : value
          store.writeScriptModel(key, masked)
        }
      }
      if (element.rules?.length) bindings.rules = vuetifyRules(element.rules)
      if (isForm(element)) {
        // Always handled, because a native submit would reload the frame.
        bindings.onSubmit = async (event: Event & PromiseLike<{ valid: boolean }>) => {
          event.preventDefault()
          if ((await event).valid) store.dispatchScriptEvent(key, EventName.Submit)
        }
        bindings.ref = form
      }
      if (!actionsOf(element.events, EventName.Click).length) return bindings
      if (clickEventOf(element.type) === ClickEvent.Row) {
        bindings['onClick:row'] = (_: Event, row: { item: unknown }) =>
          store.dispatchScriptEvent(key, EventName.Click, { item: JSON.parse(JSON.stringify(row.item)) })
      } else {
        bindings.onClick = (event: Event) => {
          event.stopPropagation()
          store.dispatchScriptEvent(key, EventName.Click)
        }
      }
      return bindings
    }

    return (): VNode | null => {
      const { resolved } = props
      const element = store.scriptElements.get(resolved.id)
      if (!element) return null
      const hidden = resolved.isHidden ? { display: 'none' } : undefined
      if (element.type === TEXT_NODE_TYPE)
        return h(
          'span',
          {
            style: ['display: inline-block; min-width: 8px;', hidden],
            class: element.classes,
            [PREVIEW_KEY_ATTRIBUTE]: resolved.key,
          },
          resolved.text,
        )
      if (element.type === OUTLET_NODE_TYPE)
        return resolved.page ? h(ScriptNodeRenderer, { key: resolved.page.key, resolved: resolved.page }) : null

      const values = filled(element, resolved.props)
      const rules = hasOverrides(element) ? responsiveRules(element) : null
      const behavior = behaviorOf(element.type)
      const shown = behavior.previewProps?.(values, {}) ?? values
      const style = rules ? rules.inlineStyle : shown.style
      const component = resolveDynamicComponent(
        element.type in Components ? Components[element.type as keyof typeof Components] : element.type,
      ) as Component | string
      return h(
        component,
        {
          ...componentProps(element.type, shown),
          ...events(element),
          [PREVIEW_KEY_ATTRIBUTE]: resolved.key,
          style: [style, hidden],
          class: [shown.class, ...element.classes, ...(behavior.editorClasses?.(shown) ?? []), rules?.className],
        },
        { ...generatedSlots(element.type, shown), ...slotsOf(element) },
      )
    }
  },
})

export default ScriptNodeRenderer
