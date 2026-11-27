import { EntityKind, SourceKind, type FlowEntity } from '../model/schema'

export interface KindView {
  title: string
  icon: string
  color: string
}

export const KIND_VIEWS: Record<EntityKind, KindView> = {
  [EntityKind.Constant]: { title: 'Константи', icon: 'mdi-lock-outline', color: 'secondary' },
  [EntityKind.Source]: { title: 'Дані', icon: 'mdi-database-outline', color: 'primary' },
  [EntityKind.Computation]: { title: 'Обчислення', icon: 'mdi-equal', color: 'success' },
  [EntityKind.Action]: { title: 'Дії', icon: 'mdi-arrow-left', color: 'warning' },
}

export function tagOf(entity: FlowEntity): string {
  if (entity.kind === EntityKind.Source) return entity.source === SourceKind.Ref ? 'ref' : 'reactive'
  const tags = { [EntityKind.Constant]: 'const', [EntityKind.Computation]: 'computed', [EntityKind.Action]: 'action' }
  return tags[entity.kind]
}
