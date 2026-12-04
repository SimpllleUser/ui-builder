import { createLanguageService } from './languageService'
import { QueryKind, type TypeQuery, type TypeRequest, type TypeResponse } from './protocol'

const service = createLanguageService()

function answer(query: TypeQuery): TypeResponse['result'] {
  switch (query.kind) {
    case QueryKind.Complete:
      return service.complete(query.code, query.position)
    case QueryKind.Describe:
      return service.describe(query.code, query.position, query.label)
    case QueryKind.Check:
      return service.check(query.code)
    case QueryKind.Hover:
      return service.hover(query.code, query.position)
  }
}

self.onmessage = ({ data: { id, query } }: MessageEvent<TypeRequest>) => {
  const response: TypeResponse = { id, result: answer(query) }
  self.postMessage(response)
}
