/** Every function returns a new list: data changes only through an action. */
import { FunctionGroup } from '../functions'
import { defineGroup, eager } from './define'
import { ownValue, requireInteger, requireList, requireNumber, requireText } from './values'

const matching = (field: unknown, value: unknown) => {
  const key = requireText(field)
  return (item: unknown) => ownValue(item, key) === value
}

function compareValues(first: unknown, second: unknown): number {
  if (typeof first === 'string' && typeof second === 'string') return first.localeCompare(second)
  return requireNumber(first) - requireNumber(second)
}

function sortBy(list: unknown, field: unknown): unknown[] {
  const key = requireText(field)
  return [...requireList(list)].sort((first, second) => compareValues(ownValue(first, key), ownValue(second, key)))
}

const unique = (list: unknown) => [...new Map(requireList(list).map(item => [JSON.stringify(item), item])).values()]

function removeAt(list: unknown, index: unknown): unknown[] {
  const items = requireList(list)
  const position = requireInteger(index)
  if (position < 0 || position >= items.length) throw new Error(`Немає елемента з номером ${position}.`)
  return items.filter((_, current) => current !== position)
}

export const LIST_FUNCTIONS = defineGroup(FunctionGroup.List, [
  {
    name: 'LIST',
    args: ['value?…'],
    description: 'Новий список зі значень; LIST() — порожній.',
    run: eager((...values) => values),
  },
  {
    name: 'FIRST',
    args: ['list'],
    description: 'Перший елемент.',
    run: eager(list => requireList(list)[0]),
  },
  {
    name: 'LAST',
    args: ['list'],
    description: 'Останній елемент.',
    run: eager(list => requireList(list).at(-1)),
  },
  {
    name: 'AT',
    args: ['list', 'index'],
    description: 'Елемент за номером (з 0; від’ємний — з кінця).',
    run: eager((list, index) => requireList(list).at(requireInteger(index))),
  },
  {
    name: 'JOIN',
    args: ['list', 'separator'],
    description: 'Склеює список у текст.',
    run: eager((list, separator) => requireList(list).join(requireText(separator))),
  },
  {
    name: 'UNIQUE',
    args: ['list'],
    description: 'Без повторів.',
    run: eager(unique),
  },
  {
    name: 'REVERSE',
    args: ['list'],
    description: 'У зворотному порядку.',
    run: eager(list => [...requireList(list)].reverse()),
  },
  {
    name: 'SORT_BY',
    args: ['list', 'field'],
    description: 'Сортує за полем за зростанням; для спадання додайте REVERSE.',
    run: eager(sortBy),
  },
  {
    name: 'PLUCK',
    args: ['list', 'field'],
    description: 'Список значень одного поля.',
    run: eager((list, field) => {
      const key = requireText(field)
      return requireList(list).map(item => ownValue(item, key))
    }),
  },
  {
    name: 'FILTER_BY',
    args: ['list', 'field', 'value'],
    description: 'Елементи, у яких поле дорівнює значенню.',
    run: eager((list, field, value) => requireList(list).filter(matching(field, value))),
  },
  {
    name: 'FIND_BY',
    args: ['list', 'field', 'value'],
    description: 'Перший елемент, у якого поле дорівнює значенню.',
    run: eager((list, field, value) => requireList(list).find(matching(field, value))),
  },
  {
    name: 'COUNT_BY',
    args: ['list', 'field', 'value'],
    description: 'Кількість елементів, у яких поле дорівнює значенню.',
    run: eager((list, field, value) => requireList(list).filter(matching(field, value)).length),
  },
  {
    name: 'APPEND',
    args: ['list', 'item'],
    description: 'Список із доданим у кінець елементом.',
    run: eager((list, item) => [...requireList(list), item]),
  },
  {
    name: 'REMOVE_AT',
    args: ['list', 'index'],
    description: 'Список без елемента з цим номером (з 0).',
    run: eager(removeAt),
  },
])
