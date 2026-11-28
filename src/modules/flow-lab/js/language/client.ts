import {
  QueryKind,
  type CompletionItem,
  type Description,
  type TypeProblem,
  type TypeQuery,
  type TypeResponse,
} from './protocol'

/** Asks the TypeScript worker, so typing never waits for type checking. */
export type TypeClient = ReturnType<typeof createTypeClient>

export function createTypeClient() {
  const worker = new Worker(new URL('./worker.ts', import.meta.url), { type: 'module' })
  const waiting = new Map<number, (result: TypeResponse['result']) => void>()
  let lastId = 0

  worker.onmessage = ({ data }: MessageEvent<TypeResponse>) => {
    waiting.get(data.id)?.(data.result)
    waiting.delete(data.id)
  }

  const ask = (query: TypeQuery) =>
    new Promise<TypeResponse['result']>(resolve => {
      waiting.set(++lastId, resolve)
      worker.postMessage({ id: lastId, query })
    })

  return {
    async complete(code: string, position: number): Promise<CompletionItem[]> {
      const result = await ask({ kind: QueryKind.Complete, code, position })
      return Array.isArray(result) ? (result as CompletionItem[]) : []
    },
    async check(code: string): Promise<TypeProblem[]> {
      const result = await ask({ kind: QueryKind.Check, code })
      return Array.isArray(result) ? (result as TypeProblem[]) : []
    },
    async describe(code: string, position: number, label: string): Promise<Description | null> {
      const result = await ask({ kind: QueryKind.Describe, code, position, label })
      return Array.isArray(result) ? null : result
    },
    async hover(code: string, position: number): Promise<Description | null> {
      const result = await ask({ kind: QueryKind.Hover, code, position })
      return Array.isArray(result) ? null : result
    },
    dispose: () => worker.terminate(),
  }
}
