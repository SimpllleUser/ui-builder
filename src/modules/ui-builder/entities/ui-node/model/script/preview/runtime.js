/*
 * Runs inside the worker, after Vue's global build: executes the program of a project and sends the elements as
 * they are whenever anything they read changes. Plain JavaScript, shipped as text.
 */
const { computed, effectScope, nextTick, proxyRefs, shallowReactive, unref, watchEffect } = Vue
const MAX_COPIES = 500
const MAX_DEPTH = 8
const MAX_ITEMS = 1000
const MAX_PROBLEMS = 50
const MAX_LOGS = 100
const MAX_VALUE_TEXT = 80
const MAX_MOUNTED = 200

const send = self.postMessage.bind(self)
const pages = new Map()
const handlers = new Map()
const instances = new Map()
const holders = new Map()
/** What every linked field held when it appeared, for “reset the form”. */
const starting = new Map()
const exposed = new Map()
const problems = []
const logs = []
/** Grows with every new problem or line of output, so they are sent even when nothing on the page changed. */
const news = Vue.ref(0)
const tell = () => (news.value = Vue.toRaw(news).value + 1)
let layout = null
let current = null
let currentPage = null
let seen = new Set()
let mounted = new Set()
let pendingMounted = []
let mountedRuns = 0
let mocks = {}

function report(nodeId, error) {
  const message = error instanceof Error ? `${error.name}: ${error.message}` : String(error)
  if (problems.length >= MAX_PROBLEMS) return
  // Once only, so a problem found while drawing does not draw again for ever.
  if (problems.some(item => item.nodeId === nodeId && item.message === message)) return
  problems.push({ nodeId, message })
  tell()
}

/** For a statement of a script: where it belongs is known when the program is written. */
const __reportFrom = nodeId => error => report(nodeId, error)

function __try(nodeId, run) {
  try {
    const result = run()
    if (result instanceof Promise) result.catch(error => report(nodeId, error))
    return result
  } catch (error) {
    report(nodeId, error)
    return undefined
  }
}

/** A copy that can leave the worker: refs unwrapped, functions dropped. */
function __plain(value, depth = 0, path = new Set()) {
  const raw = Vue.toRaw(unref(value))
  if (typeof raw === 'function' || typeof raw === 'symbol') return undefined
  if (typeof raw === 'bigint') return String(raw)
  if (raw === null || typeof raw !== 'object') return raw
  if (raw instanceof Date) return raw.toISOString()
  if (path.has(raw) || depth >= MAX_DEPTH) return undefined
  path.add(raw)
  let result
  if (Array.isArray(raw) || raw instanceof Set)
    result = [...value].slice(0, MAX_ITEMS).map(item => __plain(item, depth + 1, path))
  else if (raw instanceof Map)
    result = Object.fromEntries(
      [...value].slice(0, MAX_ITEMS).map(([k, v]) => [String(k), __plain(v, depth + 1, path)]),
    )
  else
    result = Object.fromEntries(
      Object.keys(raw)
        .slice(0, MAX_ITEMS)
        .map(key => [key, __plain(value[key], depth + 1, path)]),
    )
  path.delete(raw)
  return result
}

/** Names as a template sees them: refs read and written without `.value`. */
const __scope = names => proxyRefs(names)
const __expose = scope => {
  for (const name of Object.keys(scope)) exposed.set(name, scope)
}

function __each(source) {
  const value = unref(source)
  if (Array.isArray(value)) return value.slice(0, MAX_COPIES).map((item, index) => [item, index])
  if (typeof value === 'number' && Number.isFinite(value))
    return Array.from({ length: Math.min(Math.max(0, Math.floor(value)), MAX_COPIES) }, (_, i) => [i + 1, i])
  if (value && typeof value === 'object')
    return Object.values(value)
      .slice(0, MAX_COPIES)
      .map((item, i) => [item, i])
  return []
}

const __copyKey = (key, index) => (['string', 'number'].includes(typeof key) ? `${key}` : `${index}`)

/** The names of one copy, kept between renders so that code created earlier reads what the copy holds now. */
function __holder(key, values) {
  seen.add(`holder:${key}`)
  let holder = holders.get(key)
  if (!holder) {
    holder = shallowReactive({ ...values })
    holders.set(key, holder)
  } else for (const [name, value] of Object.entries(values)) if (holder[name] !== value) holder[name] = value
  return holder
}

/** The script of one element copy: run when the copy appears, stopped when it is gone. */
function __instance(key, nodeId, setup) {
  seen.add(`instance:${key}`)
  let instance = instances.get(key)
  if (!instance) {
    const scope = effectScope(true)
    const names = scope.run(() => __try(nodeId, setup)) ?? __scope({})
    instance = { scope, names }
    instances.set(key, instance)
  }
  return instance.names
}

function textOf(value) {
  const raw = unref(value)
  if (raw === undefined || raw === null) return ''
  return typeof raw === 'object' ? JSON.stringify(__plain(raw)) : String(raw)
}

function __element({ id, key, text, props, show, model, setModel, on }) {
  const node = { id, key, children: [], slots: {}, rows: {} }
  if (text) node.text = textOf(text())
  if (props) node.props = Object.fromEntries(Object.entries(props).map(([name, read]) => [name, __plain(read())]))
  if (show && !show()) node.isHidden = true
  if (model) {
    node.model = __plain(model())
    seen.add(`starting:${key}`)
    if (!starting.has(key)) starting.set(key, structuredClone(node.model))
  }
  if (setModel || on) handlers.set(key, { setModel, on: on ?? {} })
  if (on?.mounted) {
    seen.add(`mounted:${key}`)
    if (!mounted.has(key)) {
      mounted.add(key)
      pendingMounted.push(on.mounted)
    }
  }
  return node
}

const __page = (id, path, setup) => pages.set(id, { id, path, setup })
const __layout = render => (layout = render)
const __outlet = () => currentPage?.render() ?? undefined

function open(id) {
  const page = pages.get(id) ?? [...pages.values()][0]
  if (!page) return
  currentPage?.scope.stop()
  const scope = effectScope(true)
  const render = scope.run(() => __try('', page.setup))
  currentPage = { id: page.id, scope, render: render ?? (() => undefined) }
}

const showMessage = text => send({ type: WorkerMessage.Notify, message: String(text) })
const router = {
  push(path) {
    const wanted = String(path)
      .trim()
      .replace(/(.)\/+$/, '$1')
    const page = [...pages.values()].find(item => item.path === wanted)
    if (page) current.value = page.id
    else showMessage(`No page with path ${wanted || '(empty)'}.`)
  },
}
/** The fields of a form get their first values back; the editor then forgets their errors. */
function __resetForm(formKey) {
  // Keys of what is inside continue the form's key after one of these.
  const isInside = key => key.startsWith(formKey) && '/#:'.includes(key[formKey.length])
  for (const [key, { setModel }] of handlers)
    if (setModel && starting.has(key) && isInside(key)) setModel(structuredClone(starting.get(key)))
  nextTick(() => send({ type: WorkerMessage.ResetForm, key: formKey }))
}

/** What the shared and page scripts hold, functions left out. */
function state() {
  return Object.fromEntries(
    [...exposed]
      .filter(([name]) => !name.startsWith('__'))
      .flatMap(([name, scope]) => {
        const value = __try('', () => scope[name])
        return typeof value === 'function' ? [] : [[name, __plain(value)]]
      }),
  )
}

const describe = values =>
  Object.entries(values).map(([name, value]) => ({
    name,
    value: (JSON.stringify(value) ?? 'undefined').slice(0, MAX_VALUE_TEXT),
  }))

/** Drops what belonged to copies that are no longer on the page. */
function sweep() {
  for (const [key, instance] of instances)
    if (!seen.has(`instance:${key}`)) {
      instance.scope.stop()
      instances.delete(key)
    }
  for (const key of holders.keys()) if (!seen.has(`holder:${key}`)) holders.delete(key)
  for (const key of starting.keys()) if (!seen.has(`starting:${key}`)) starting.delete(key)
  mounted = new Set([...mounted].filter(key => seen.has(`mounted:${key}`)))
}

function render() {
  if (!currentPage || currentPage.id !== current.value) open(current.value)
  seen = new Set()
  handlers.clear()
  // Read, so that news cause a render.
  void news.value
  const tree = __try('', () => (layout ? layout() : currentPage?.render())) ?? null
  sweep()
  const values = state()
  const pageId = currentPage?.id ?? ''
  send({ type: WorkerMessage.Render, tree, pageId, variables: describe(values), state: values, problems, logs })
  const appear = pendingMounted.splice(0)
  if (appear.length && mountedRuns++ < MAX_MOUNTED) queueMicrotask(() => appear.forEach(run => run({})))
}

const log = (...values) => {
  if (logs.length >= MAX_LOGS) return
  logs.push(values.map(v => (typeof v === 'string' ? v : (JSON.stringify(__plain(v)) ?? String(v)))).join(' '))
  tell()
}
self.console.log = self.console.info = self.console.warn = self.console.debug = log
// The production build only reports errors of watchers here.
self.console.error = error => report('', error)
self.onunhandledrejection = event => {
  event.preventDefault()
  report('', event.reason)
}

/** Preview sends no requests: a data source of the project answers with its sample data. */
self.fetch = url => {
  const mock = mocks[String(url)]
  if (!mock) return Promise.reject(new Error(`Preview sends no requests: ${url}`))
  return new Promise(resolve =>
    setTimeout(() => resolve({ ok: true, status: 200, json: async () => structuredClone(mock.data) }), mock.delayMs),
  )
}

const API = {
  ref: Vue.ref,
  reactive: Vue.reactive,
  computed,
  watch: Vue.watch,
  watchEffect,
  readonly: Vue.readonly,
  shallowRef: Vue.shallowRef,
  shallowReactive,
  toRef: Vue.toRef,
  toRefs: Vue.toRefs,
  toRaw: Vue.toRaw,
  unref,
  isRef: Vue.isRef,
  isReactive: Vue.isReactive,
  nextTick,
  triggerRef: Vue.triggerRef,
  effectScope,
  __try,
  __reportFrom,
  __plain,
  __scope,
  __expose,
  __each,
  __copyKey,
  __holder,
  __instance,
  __element,
  __page,
  __layout,
  __outlet,
  __resetForm,
  showMessage,
  router,
}

async function start({ code, pageId, sources }) {
  mocks = sources
  current = Vue.ref(pageId)
  const AsyncFunction = (async () => {}).constructor
  // Sloppy mode on purpose: `with` is how template names are looked up.
  const program = new AsyncFunction(...Object.keys(API), code)
  await program(...Object.values(API))
  watchEffect(render, { flush: 'post' })
}

const HOST = {
  [HostMessage.Start]: start,
  [HostMessage.Event]({ key, event, args }) {
    handlers.get(key)?.on[event]?.(args ?? {})
  },
  [HostMessage.Model]({ key, value, args }) {
    const entry = handlers.get(key)
    entry?.setModel?.(value)
    entry?.on.change?.(args ?? { value })
  },
  [HostMessage.Navigate]({ pageId }) {
    current.value = pageId
  },
}

self.onmessage = async ({ data }) => {
  try {
    await HOST[data.type](data)
  } catch (error) {
    report('', error)
    send({ type: WorkerMessage.Render, tree: null, pageId: '', variables: [], state: {}, problems, logs })
  }
  // After the renders this caused: one that never ends is a stuck run as much as a handler is.
  await nextTick()
  setTimeout(() => send({ type: CHANNEL_ACK }))
}
