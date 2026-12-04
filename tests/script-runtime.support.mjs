// Runs the Preview worker's code outside a browser: Vue's build, the runtime files and a program, spoken to by
// the same messages the editor sends.
import vm from 'node:vm'
import { readFileSync } from 'node:fs'
import { createRequire } from 'node:module'
import { createServer } from 'vite'

const require = createRequire(import.meta.url)
const PREVIEW = '/src/modules/ui-builder/entities/ui-node/model/script/preview'
const RUNTIME_FILES = ['values', 'memory', 'problems', 'elements', 'readers', 'main']

export async function sourceServer() {
  return createServer({
    configFile: false,
    server: { middlewareMode: true, watch: null, ws: false },
    optimizeDeps: { noDiscovery: true, include: [] },
    appType: 'custom',
    logLevel: 'silent',
  })
}

let serial = 0
export const node = (type, extra = {}) => {
  const id = extra.id ?? `${type}${++serial}`
  return { id, type, name: id, props: {}, classes: [], children: [], slots: {}, ...extra }
}
export const text = (id, content, extra) => node('TEXT', { ...extra, id, name: content })
export const button = (id, code) => node('VBtn', { id, events: { click: [{ type: 'run', code }] } })
export const page = (children, script = '') => ({
  id: 'p1',
  name: 'Home',
  path: '/',
  script,
  root: node('VCard', { id: 'root', children }),
})

/** `find` walks the drawn tree by element id; every copy is returned. */
export const find = (tree, id) => [
  ...(tree.id === id ? [tree] : []),
  ...[...tree.children, ...Object.values(tree.slots ?? {}).flat()].flatMap(child => find(child, id)),
]

export async function startRun(server, { globalScript = '', pages, carried }) {
  const { buildProgram } = await server.ssrLoadModule(`${PREVIEW}/program/index.ts`)
  const { HostMessage, WorkerMessage } = await server.ssrLoadModule(`${PREVIEW}/protocol.ts`)
  const received = []
  const context = vm.createContext({ console: {}, setTimeout, clearTimeout, queueMicrotask, structuredClone })
  context.self = context
  context.postMessage = message => received.push(structuredClone(message))
  const runtime = RUNTIME_FILES.map(name =>
    readFileSync(new URL(`..${PREVIEW}/runtime/${name}.js`, import.meta.url), 'utf8'),
  )
  vm.runInContext(
    [
      readFileSync(require.resolve('vue/dist/vue.runtime.global.prod.js'), 'utf8'),
      `;(() => { const CHANNEL_ACK = 'ack'`,
      `const HostMessage = ${JSON.stringify(HostMessage)}`,
      `const WorkerMessage = ${JSON.stringify(WorkerMessage)}`,
      ...runtime,
      '})()',
    ].join('\n'),
    context,
    // Node's default file name would read like a frame of the program.
    { filename: 'worker.js' },
  )
  /** Resolves once the worker has answered, with everything it said meanwhile. */
  const send = async message => {
    const from = received.length
    // Copied, as between the editor and a worker.
    await context.onmessage({ data: structuredClone(message) })
    while (!received.slice(from).some(item => item.type === 'ack')) await new Promise(r => setTimeout(r, 1))
    return received.slice(from)
  }
  const { code } = buildProgram({ globalScript, pages, layout: null })
  await send({ type: HostMessage.Start, code, pageId: pages[0].id, sources: {}, carried })
  const view = () => received.findLast(item => item.type === WorkerMessage.Render)
  const names = new Map()
  const collect = element => {
    names.set(element.id, element.name)
    ;[...element.children, ...Object.values(element.slots ?? {}).flat()].forEach(collect)
  }
  pages.forEach(item => collect(item.root))
  function* walk(element) {
    yield element
    for (const child of [...element.children, ...Object.values(element.slots ?? {}).flat()]) yield* walk(child)
  }
  return {
    view,
    drawn: id => find(view().tree, id),
    /** Every drawn element with this name, found through the project's elements. */
    drawnByName: name => [...walk(view().tree)].filter(item => names.get(item.id) === name),
    async clickKey(key) {
      await send({ type: HostMessage.Event, key, event: 'click' })
    },
    async click(id, copy = 0) {
      await send({ type: HostMessage.Event, key: find(view().tree, id)[copy].key, event: 'click' })
    },
    /** The ids of the elements that show the variable, one per drawn copy. */
    async readers(variable) {
      const answer = await send({ type: HostMessage.Watch, variable })
      const keys = answer.findLast(item => item.type === WorkerMessage.Readers).keys
      return keys.map(key => key.split('/').at(-1).split(/[#:]/)[0])
    },
  }
}
