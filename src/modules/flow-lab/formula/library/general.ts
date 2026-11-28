import { FunctionGroup } from '../functions'
import { defineGroup, eager } from './define'
import { asText, isMissing, ownValue } from './values'

const isEmpty = (value: unknown) =>
  isMissing(value) || (typeof value === 'object' && value !== null && !Object.keys(value).length)

export const GENERAL_FUNCTIONS = defineGroup(FunctionGroup.General, [
  {
    name: 'IF',
    args: ['condition', 'then', 'else'],
    description: 'Друге значення, якщо умова істинна, інакше третє.',
    run: ([condition, then, otherwise]) => (condition() ? then() : otherwise()),
  },
  {
    name: 'NOT',
    args: ['condition'],
    description: 'Заперечення.',
    run: eager(condition => !condition),
  },
  {
    name: 'LOOKUP',
    args: ['table', 'key', 'default'],
    description: 'Значення з таблиці за ключем, або default, якщо ключа немає.',
    run: ([table, key, fallback]) => {
      const found = ownValue(table(), String(key()))
      return found === undefined ? fallback() : found
    },
  },
  {
    name: 'IS_EMPTY',
    args: ['value'],
    description: 'Чи порожнє значення: нічого, "", порожній список або об’єкт.',
    run: eager(isEmpty),
  },
  {
    name: 'COALESCE',
    args: ['value…'],
    description: 'Перше значення, яке не порожнє ("" теж вважається порожнім).',
    run: args => {
      for (const argument of args) {
        const value = argument()
        if (!isMissing(value)) return value
      }
      return ''
    },
  },
  {
    name: 'TO_TEXT',
    args: ['value'],
    description: 'Значення як текст.',
    run: eager(asText),
  },
])
