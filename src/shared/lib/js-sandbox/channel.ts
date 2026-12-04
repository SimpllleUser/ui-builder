/**
 * A long-lived worker kept away from the page (see `sandbox.ts` for why the frame), spoken to by messages. Every
 * message sent must be answered with `{ type: 'ack' }` in time, otherwise the code is taken to be stuck and stopped.
 */
import vueSource from 'vue/dist/vue.runtime.global.prod.js?raw'

const TIME_LIMIT_MS = 2000
/** The answer every message needs. The worker's code finds it in `CHANNEL_ACK`. */
const ACK = 'ack'
const READY = 'channel-ready'
const FAILED = 'channel-failed'

const FRAME_SCRIPT = `
let worker
const reply = message => parent.postMessage(message, '*')
addEventListener('message', ({ data, source }) => {
  if (source !== parent) return
  if (data.runtime) {
    worker?.terminate()
    try {
      worker = new Worker(URL.createObjectURL(new Blob([data.runtime], { type: 'text/javascript' })))
    } catch (error) {
      return reply({ type: '${FAILED}', message: String(error), channel: data.channel })
    }
    const channel = data.channel
    worker.onmessage = ({ data: message }) => reply({ ...message, channel })
    worker.onerror = event => reply({ type: '${FAILED}', message: event.message, channel })
  } else if (data.stop) worker?.terminate()
  else worker?.postMessage(data.message)
})
reply({ type: '${READY}' })
`

const POLICY = "default-src 'none'; script-src 'unsafe-inline' 'unsafe-eval' blob:; worker-src blob:"
// `</script` inside the script would end the element early.
const frameDocument = () =>
  `<!doctype html><meta http-equiv="Content-Security-Policy" content="${POLICY}"><script>${FRAME_SCRIPT}</scr` + 'ipt>'

export interface ChannelHandlers {
  onMessage(message: { type: string } & Record<string, unknown>): void
  /** The code could not start, or did not answer in time and was stopped. */
  onFailure(reason: string): void
}

/** `runtime` runs after Vue's global build, in a scope of its own. */
export function createWorkerChannel(runtime: string, { onMessage, onFailure }: ChannelHandlers) {
  let frame: HTMLIFrameElement | null = null
  let isReady = false
  let queue: unknown[] = []
  let channel = 0
  let timer: ReturnType<typeof setTimeout> | undefined
  /** Answers come in the order messages were sent, so counting them says which one is done. */
  let sent = 0
  let answered = 0
  let waiting: Array<{ number: number; resolve: () => void }> = []
  const settle = (upTo: number) => {
    answered = upTo
    waiting.filter(item => item.number <= upTo).forEach(item => item.resolve())
    waiting = waiting.filter(item => item.number > upTo)
  }
  const source = [vueSource, ';(() => {', `const CHANNEL_ACK = ${JSON.stringify(ACK)}`, runtime, '})()'].join('\n')

  const deliver = (data: unknown) => {
    if (isReady) frame?.contentWindow?.postMessage(data, '*')
    else queue.push(data)
  }
  const stop = () => {
    clearTimeout(timer)
    timer = undefined
    channel++
    deliver({ stop: true })
    // Nothing more will be answered.
    settle(sent)
  }
  const listen = ({ source: from, data }: MessageEvent) => {
    if (!frame || from !== frame.contentWindow) return
    if (data.type === READY) {
      isReady = true
      queue.forEach(deliver)
      queue = []
      return
    }
    if (data.channel !== channel) return
    if (data.type === ACK) {
      settle(answered + 1)
      clearTimeout(timer)
      timer = undefined
      if (answered < sent) expectAnswer()
    } else if (data.type === FAILED) onFailure(`The code could not run: ${data.message}`)
    else onMessage(data)
  }

  const open = () => {
    if (frame) return
    frame = document.createElement('iframe')
    frame.setAttribute('sandbox', 'allow-scripts')
    frame.setAttribute('aria-hidden', 'true')
    frame.style.display = 'none'
    frame.srcdoc = frameDocument()
    window.addEventListener('message', listen)
    document.body.append(frame)
  }

  /** The time limit runs from the first unanswered message. */
  function expectAnswer() {
    timer ??= setTimeout(() => {
      stop()
      onFailure(`The code ran longer than ${TIME_LIMIT_MS / 1000} s and was stopped. An endless loop?`)
    }, TIME_LIMIT_MS)
  }

  /** Resolves when the worker has dealt with this message, or the run has ended. */
  const post = (message: unknown) => {
    // Counted only once it is on its way: one that cannot be sent throws, and nothing will answer it.
    deliver({ message })
    const number = ++sent
    expectAnswer()
    return new Promise<void>(resolve => waiting.push({ number, resolve }))
  }

  return {
    /** A fresh worker: nothing of the run before is left. */
    restart(message: unknown) {
      open()
      stop()
      deliver({ runtime: source, channel })
      return post(message)
    },
    send: post,
    stop,
    dispose() {
      // Nothing was opened where there is no page, as in tests.
      if (!frame) return
      stop()
      window.removeEventListener('message', listen)
      frame.remove()
      frame = null
      isReady = false
      queue = []
    },
  }
}
