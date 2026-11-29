/* Running the program, drawing the page again when anything it read changes, and answering the editor. */
/** Long enough for the answers of data sources, which arrive at once while data is being taken over, to be handled. */
const SOURCES_SETTLE = 5

const send = self.postMessage.bind(self)
let current = null
let mountedRuns = 0
let mocks = {}

function open(id) {
  const page = pages.get(id) ?? [...pages.values()][0]
  if (!page) return
  currentPage?.scope.stop()
  // A page that is left starts over when it is visited again.
  if (currentPage) forget(`page:${currentPage.id}`)
  const scope = effectScope(true)
  const render = scope.run(() => __try('', page.setup))
  currentPage = { id: page.id, scope, render: render ?? (() => undefined) }
}

const showMessage = text => send({ type: WorkerMessage.Notify, message: String(text) })
/** A move asked for before there are pages, by the global script as it starts. */
let pendingPath = null
const router = {
  push(path) {
    if (!pages.size) {
      pendingPath = path
      return
    }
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

const MAX_VALUE_TEXT = 80
const describe = values =>
  Object.entries(values).map(([name, value]) => ({
    name,
    value: (JSON.stringify(value) ?? 'undefined').slice(0, MAX_VALUE_TEXT),
  }))

/** What the scripts of the elements hold, copy by copy, functions left out. */
const locals = () =>
  [...instances].flatMap(([copy, { names, nodeId }]) =>
    Object.keys(names).flatMap(name => {
      const value = __try(nodeId, () => names[name])
      if (typeof value === 'function') return []
      return [{ copy, owner: nodeId, name, value: JSON.stringify(__plain(value)) ?? 'undefined' }]
    }),
  )

/** Drops what belonged to copies that are no longer on the page. */
function sweep() {
  for (const [key, instance] of instances)
    if (!seen.has(`instance:${key}`)) {
      instance.scope.stop()
      instances.delete(key)
      forget(`element:${key}`)
    }
  for (const key of holders.keys()) if (!seen.has(`holder:${key}`)) holders.delete(key)
  for (const key of starting.keys()) if (!seen.has(`starting:${key}`)) starting.delete(key)
  mounted = new Set([...mounted].filter(key => seen.has(`mounted:${key}`)))
}

function render() {
  if (!currentPage || currentPage.id !== current.value) open(current.value)
  seen = new Set()
  handlers.clear()
  drawnReads.clear()
  // Read, so that news cause a render.
  void news.value
  const tree = __try('', () => (layout ? layout() : currentPage?.render())) ?? null
  sweep()
  const values = state()
  const pageId = currentPage?.id ?? ''
  const view = {
    tree,
    pageId,
    variables: describe(values),
    state: values,
    memory: remembered(),
    locals: locals(),
    problems,
    logs,
  }
  send({ type: WorkerMessage.Render, ...view })
  // Afterwards: worked out inside this effect, the reading would make the effect depend on all of it.
  if (watched) queueMicrotask(sendReaders)
  const appear = pendingMounted.splice(0)
  if (appear.length && mountedRuns++ < MAX_MOUNTED) queueMicrotask(() => appear.forEach(run => run({})))
}

const sendReaders = () =>
  send({ type: WorkerMessage.Readers, keys: watched ? (__try('', () => readerKeys(watched)) ?? []) : [] })

/** Preview sends no requests: a data source of the project answers with its sample data. */
self.fetch = url => {
  const mock = mocks[String(url)]
  if (!mock) return Promise.reject(new Error(`Preview sends no requests: ${url}`))
  const answer = { ok: true, status: 200, json: async () => structuredClone(mock.data) }
  // While data is taken over the request runs again: it answers at once and what was held is put back after it.
  const delay = isCarrying ? 0 : mock.delayMs
  return new Promise(resolve =>
    setTimeout(() => {
      resolve(answer)
      if (isCarrying) setTimeout(putBackAll)
    }, delay),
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
  __keep,
  __settle,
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

async function start({ code, pageId, sources, carried: previous }) {
  mocks = sources
  memory = previous ?? {}
  isCarrying = Object.keys(memory).length > 0
  current = Vue.ref(pageId)
  const AsyncFunction = (async () => {}).constructor
  const names = Object.keys(API)
  // How many lines the engine puts before the code, measured with a function made the same way.
  const probe = new AsyncFunction(...names, 'throw new Error()')
  await probe().catch(error => (headerLines = framesOf(error)[0] - 1))
  blocks = readBlocks(code)
  // Sloppy mode on purpose: `with` is how template names are looked up.
  await new AsyncFunction(...names, code)(...Object.values(API))
  if (pendingPath !== null) router.push(pendingPath)
  if (isCarrying) await new Promise(resolve => setTimeout(resolve, SOURCES_SETTLE))
  watchEffect(render, { flush: 'post' })
}

const HOST = {
  [HostMessage.Start]: start,
  [HostMessage.Watch]({ variable }) {
    watched = variable
    sendReaders()
  },
  [HostMessage.Event]({ key, event, args }) {
    stopCarrying()
    handlers.get(key)?.on[event]?.(args ?? {})
  },
  [HostMessage.Model]({ key, value, args }) {
    stopCarrying()
    const entry = handlers.get(key)
    entry?.setModel?.(value)
    entry?.on.change?.(args ?? { value })
  },
  [HostMessage.Navigate]({ pageId }) {
    stopCarrying()
    current.value = pageId
  },
}

self.onmessage = async ({ data }) => {
  try {
    await HOST[data.type](data)
  } catch (error) {
    report('', error)
    send({
      type: WorkerMessage.Render,
      tree: null,
      pageId: '',
      variables: [],
      state: {},
      memory: {},
      locals: [],
      problems,
      logs,
    })
  }
  // After the renders this caused: one that never ends is a stuck run as much as a handler is.
  await nextTick()
  setTimeout(() => send({ type: CHANNEL_ACK }))
}
