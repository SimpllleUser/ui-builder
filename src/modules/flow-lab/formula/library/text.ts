import { FunctionGroup } from '../functions'
import { defineGroup, eager } from './define'
import { requireInteger, requireList, requireText } from './values'

export const TEXT_FUNCTIONS = defineGroup(FunctionGroup.Text, [
  {
    name: 'CONCAT',
    args: ['value…'],
    description: 'Склеює значення в один текст.',
    run: eager((...values) => values.map(String).join('')),
  },
  {
    name: 'LEN',
    args: ['value'],
    description: 'Довжина тексту або списку.',
    run: eager(value => (typeof value === 'string' ? value : requireList(value)).length),
  },
  {
    name: 'UPPER',
    args: ['text'],
    description: 'Великими літерами.',
    run: eager(text => requireText(text).toUpperCase()),
  },
  {
    name: 'LOWER',
    args: ['text'],
    description: 'Малими літерами.',
    run: eager(text => requireText(text).toLowerCase()),
  },
  {
    name: 'TRIM',
    args: ['text'],
    description: 'Без пробілів на краях.',
    run: eager(text => requireText(text).trim()),
  },
  {
    name: 'SUBSTRING',
    args: ['text', 'start', 'end?'],
    description: 'Частина тексту від позиції start (з 0) до end, не включаючи її.',
    run: eager((text, start, end) =>
      requireText(text).substring(requireInteger(start), end === undefined ? undefined : requireInteger(end)),
    ),
  },
  {
    name: 'REPLACE',
    args: ['text', 'search', 'replacement'],
    description: 'Замінює всі входження.',
    run: eager((text, search, replacement) =>
      requireText(text).replaceAll(requireText(search), () => requireText(replacement)),
    ),
  },
  {
    name: 'SPLIT',
    args: ['text', 'separator'],
    description: 'Ділить текст на список.',
    run: eager((text, separator) => requireText(text).split(requireText(separator))),
  },
  {
    name: 'CONTAINS',
    args: ['textOrList', 'value'],
    description: 'Чи є значення в тексті або списку.',
    run: eager((target, value) =>
      typeof target === 'string' ? target.includes(requireText(value)) : requireList(target).includes(value),
    ),
  },
  {
    name: 'STARTS_WITH',
    args: ['text', 'prefix'],
    description: 'Чи починається з prefix.',
    run: eager((text, prefix) => requireText(text).startsWith(requireText(prefix))),
  },
  {
    name: 'ENDS_WITH',
    args: ['text', 'suffix'],
    description: 'Чи закінчується на suffix.',
    run: eager((text, suffix) => requireText(text).endsWith(requireText(suffix))),
  },
])
