import { FunctionGroup } from '../functions'
import { defineGroup, eager } from './define'
import { requireKey, requireObject } from './values'

function toObject(...values: unknown[]): Record<string, unknown> {
  if (values.length % 2) throw new Error('OBJECT очікує пари «ключ, значення».')
  const entries: Array<[string, unknown]> = []
  for (let index = 0; index < values.length; index += 2) entries.push([requireKey(values[index]), values[index + 1]])
  return Object.fromEntries(entries)
}

export const OBJECT_FUNCTIONS = defineGroup(FunctionGroup.Object, [
  {
    name: 'OBJECT',
    args: ['key', 'value', 'more?…'],
    description: 'Новий об’єкт із пар «ключ, значення».',
    run: eager(toObject),
  },
  {
    name: 'KEYS',
    args: ['object'],
    description: 'Список ключів.',
    run: eager(object => Object.keys(requireObject(object))),
  },
  {
    name: 'VALUES',
    args: ['object'],
    description: 'Список значень.',
    run: eager(object => Object.values(requireObject(object))),
  },
  {
    name: 'HAS',
    args: ['object', 'key'],
    description: 'Чи є ключ в об’єкті.',
    run: eager((object, key) => Object.hasOwn(requireObject(object), String(key))),
  },
])
