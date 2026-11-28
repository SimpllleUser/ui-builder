/**
 * Runs code away from the page: a frame with an opaque origin (no access to the editor, its storage or cookies), a
 * policy that allows no network, and inside it a worker that can be stopped when the code never ends.
 */
// The development build: only it says what a computed read and what triggered a watcher.
import vueSource from 'vue/dist/vue.runtime.global.js?raw'
import { RunMessage, type RunOutput } from './protocol'
import formatSource from './runner/format.js?raw'
import mainSource from './runner/main.js?raw'
import stateSource from './runner/state.js?raw'
import trackedVueSource from './runner/vue.js?raw'

/** Vue's global build, then the runner in a scope of its own. */
const RUNTIME = [vueSource, ';(() => {', formatSource, stateSource, trackedVueSource, mainSource, '})()'].join('\n')

const TIME_LIMIT_MS = 2000

const FRAME_SCRIPT = `
let worker, timer
const reply = message => parent.postMessage(message, '*')
addEventListener('message', ({ data, source }) => {
  if (source !== parent) return
  worker?.terminate()
  clearTimeout(timer)
  if (data.stop) return
  try {
    worker = new Worker(URL.createObjectURL(new Blob([data.runtime], { type: 'text/javascript' })))
  } catch (error) {
    return reply({ type: '${RunMessage.Failed}', run: data.run, message: String(error) })
  }
  const current = worker
  worker.onmessage = ({ data: message }) => {
    // Either way the thread is alive, so there is no endless loop to stop.
    if (message.type === '${RunMessage.Settled}' || message.type === '${RunMessage.Waiting}') clearTimeout(timer)
    reply({ ...message, run: data.run })
  }
  worker.onerror = event => reply({ type: '${RunMessage.Failed}', run: data.run, message: event.message })
  timer = setTimeout(() => {
    current.terminate()
    reply({ type: '${RunMessage.Timeout}', run: data.run })
  }, ${TIME_LIMIT_MS})
  worker.postMessage({ code: data.code })
})
reply({ type: '${RunMessage.Ready}' })
`

const POLICY = "default-src 'none'; script-src 'unsafe-inline' 'unsafe-eval' blob:; worker-src blob:"

// `</script` inside the script would end the element early.
const frameDocument = () =>
  `<!doctype html><meta http-equiv="Content-Security-Policy" content="${POLICY}"><script>${FRAME_SCRIPT}</scr` + 'ipt>'

export interface SandboxHandlers {
  onOutput: (output: RunOutput) => void
  onProblem: (message: string) => void
  /** True while the code waits on a promise, false once it has finished. */
  onWaiting: (isWaiting: boolean) => void
}

export function createSandbox({ onOutput, onProblem, onWaiting }: SandboxHandlers) {
  const frame = document.createElement('iframe')
  frame.setAttribute('sandbox', 'allow-scripts')
  frame.setAttribute('aria-hidden', 'true')
  frame.style.display = 'none'
  frame.srcdoc = frameDocument()

  let isReady = false
  let run = 0
  let code: string | null = null

  const post = () => {
    if (!isReady || code === null) return
    frame.contentWindow?.postMessage({ run, code, runtime: RUNTIME }, '*')
  }

  const listen = ({ source, data }: MessageEvent) => {
    if (source !== frame.contentWindow) return
    if (data.type === RunMessage.Ready) {
      isReady = true
      return post()
    }
    if (data.run !== run) return
    if (data.type === RunMessage.Output) onOutput(data.output)
    else if (data.type === RunMessage.Waiting) onWaiting(true)
    else if (data.type === RunMessage.Settled) onWaiting(false)
    else if (data.type === RunMessage.Timeout)
      onProblem(`Код виконувався довше ${TIME_LIMIT_MS / 1000} с і був зупинений. Нескінченний цикл?`)
    else if (data.type === RunMessage.Failed) onProblem(`Не вдалося виконати: ${data.message}`)
  }

  window.addEventListener('message', listen)
  document.body.append(frame)

  return {
    /** Stops whatever ran before. */
    run(next: string) {
      run++
      code = next
      post()
    },
    /** Ends the code, timers included; what it already reported stays. */
    stop() {
      run++
      code = null
      if (isReady) frame.contentWindow?.postMessage({ stop: true }, '*')
    },
    dispose() {
      window.removeEventListener('message', listen)
      frame.remove()
    },
  }
}
