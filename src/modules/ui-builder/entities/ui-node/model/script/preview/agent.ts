/** What an agent can do in the Preview of a project with code: the same moves a person has, answered when done. */
import type { Ref } from 'vue'
import { clickEventOf } from '../../componentBehaviors'
import { ClickEvent, EventName } from '../../enums'
import { actionsOf } from '../../events'
import { isForm, isSubmitButton } from '../../forms'
import type { PreviewSnapshot } from '../../previewSnapshot'
import type { Page, Project } from '../../types'
import { errorsOfInputs, propsOf, shownElements, snapshotOf, type Shown } from './inspect'
import type { useScriptPreview } from './useScriptPreview'

interface AgentSources {
  project: Ref<Project>
  activePage: Ref<Page>
  isPreviewMode: Ref<boolean>
  preview: ReturnType<typeof useScriptPreview>
}

export function createScriptAgent({ project, activePage, isPreviewMode, preview }: AgentSources) {
  const requireRunning = () => {
    if (!isPreviewMode.value) throw new Error('Preview is not running. Call preview_start first.')
    if (preview.failure.value) throw new Error(preview.failure.value)
  }
  const shown = () => shownElements(preview.tree.value, preview.elements.value)

  const describe = (): PreviewSnapshot & { problems: string[] } => {
    requireRunning()
    const page = project.value.pages.find(item => item.id === preview.pageId.value) ?? activePage.value
    return {
      ...snapshotOf(preview.tree.value, preview.elements.value, page, preview.state.value, preview.message.value?.text),
      problems: preview.problems.value.map(({ script, line, message }) =>
        line ? `${script} line ${line}: ${message}` : message,
      ),
    }
  }

  /** The copy meant, which a person could use now. */
  const need = (id: string, copy?: number): Shown => {
    requireRunning()
    const copies = shown().filter(item => item.resolved.id === id)
    if (!copies.length) {
      const known = preview.elements.value.get(id)
      throw new Error(known ? `“${known.name}” is not on the page now.` : `Node not found on the preview page: ${id}`)
    }
    const { name } = copies[0].element
    if (copy === undefined && copies.length > 1)
      throw new Error(`“${name}” is shown ${copies.length} times: say which with copy (0 to ${copies.length - 1}).`)
    const found = copies[copy ?? 0]
    if (!found) throw new Error(`“${name}” has no copy ${copy}: it is shown ${copies.length} time(s).`)
    if (found.isHidden) throw new Error(`“${name}” is hidden right now.`)
    if (propsOf(found).disabled) throw new Error(`“${name}” is disabled.`)
    return found
  }

  /** Submits as a person would: only when every rule of the form is satisfied. */
  const submitForm = async (form: Shown) => {
    const fields = shown().filter(item => item.form?.resolved.key === form.resolved.key)
    const errors = errorsOfInputs(fields).filter(input => input.error)
    if (!errors.length) await preview.dispatch(form.resolved.key, EventName.Submit)
    return errors.map(({ id, name, error }) => ({ id, name, message: error! }))
  }

  const rowOf = (target: Shown, row: number) => {
    const items = propsOf(target).items
    const item = Array.isArray(items) ? items[row] : undefined
    if (item === undefined) throw new Error(`The table has no row ${row}.`)
    // A copy that can be sent: the rows may be the document's own, reactive ones.
    return { item: JSON.parse(JSON.stringify(item)) }
  }

  return {
    describe,
    async start() {
      await preview.open()
      return describe()
    },
    async click(id: string, row?: number, copy?: number) {
      const target = need(id, copy)
      const { element, resolved, form } = target
      const submits = !!form && isSubmitButton(element)
      const hasClick = actionsOf(element.events, EventName.Click).length > 0
      if (!hasClick && !submits) throw new Error(`“${element.name}” has no click action.`)
      const isRowClick = clickEventOf(element.type) === ClickEvent.Row
      if (isRowClick && row === undefined) throw new Error('Say which row of the table with row.')
      if (hasClick) await preview.dispatch(resolved.key, EventName.Click, isRowClick ? rowOf(target, row!) : undefined)
      if (submits) await submitForm(form)
      return describe()
    },
    async input(id: string, value: unknown, copy?: number) {
      const { element, resolved } = need(id, copy)
      if (!element.model && !actionsOf(element.events, EventName.Change).length)
        throw new Error('That element is not linked to a variable.')
      await preview.write(resolved.key, value)
      return describe()
    },
    async submit(id: string, copy?: number) {
      const target = need(id, copy)
      if (!isForm(target.element)) throw new Error(`“${target.element.name}” is not a form.`)
      const errors = await submitForm(target)
      return { submitted: !errors.length, errors, ...describe() }
    },
    async navigate(path: string) {
      requireRunning()
      const page = project.value.pages.find(item => item.path === path)
      if (!page) throw new Error(`No page with path ${path}.`)
      await preview.navigate(page.id)
      return describe()
    },
    async reset() {
      requireRunning()
      await preview.restart()
      return describe()
    },
  }
}
