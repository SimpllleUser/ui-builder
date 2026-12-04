/* What the program calls while it describes the page: names, loops, copies and elements. */
const MAX_MOUNTED = 200

const pages = new Map()
const handlers = new Map()
const instances = new Map()
const holders = new Map()
/** What every linked field held when it appeared, for “reset the form”. */
const starting = new Map()
const exposed = new Map()
let layout = null
let currentPage = null
let seen = new Set()
let mounted = new Set()
let pendingMounted = []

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
    instance = { scope, names, nodeId }
    instances.set(key, instance)
  }
  return instance.names
}

function textOf(value) {
  const raw = unref(value)
  if (raw === undefined || raw === null) return ''
  return typeof raw === 'object' ? JSON.stringify(__plain(raw)) : String(raw)
}

/** Everything an element reads to be what it is, including what decided that it is there (`around`). */
const readsOf = ({ text, props, show, model, around = [] }) => [
  ...(text ? [() => textOf(text())] : []),
  ...Object.values(props ?? {}).map(read => () => __plain(read())),
  ...(show ? [show] : []),
  ...(model ? [() => __plain(model())] : []),
  ...around,
]

function __element(description) {
  const { id, key, text, props, show, model, setModel, on } = description
  const node = { id, key, children: [], slots: {}, rows: {} }
  drawnReads.set(key, readsOf(description))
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
