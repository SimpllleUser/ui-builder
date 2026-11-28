import { FunctionGroup, type LazyArgument } from '../functions'
import { defineGroup, eager } from './define'
import { ownValue, requireList, requireNumber, requireText } from './values'

/** Numbers given one by one, as lists, or both. */
const numbers = (args: LazyArgument[]) => args.flatMap(argument => [argument()].flat()).map(requireNumber)

const sum = (values: number[]) => values.reduce((total, value) => total + value, 0)

function average(values: number[]): number {
  if (!values.length) throw new Error('Немає чисел для середнього.')
  return sum(values) / values.length
}

function remainder(value: unknown, divisor: unknown): number {
  if (requireNumber(divisor) === 0) throw new Error('Ділення на нуль.')
  return requireNumber(value) % requireNumber(divisor)
}

function toNumber(value: unknown): number {
  if (typeof value === 'number') return requireNumber(value)
  const text = requireText(value).trim()
  if (!text || !Number.isFinite(Number(text))) throw new Error(`«${text}» не є числом.`)
  return Number(text)
}

export const NUMBER_FUNCTIONS = defineGroup(FunctionGroup.Number, [
  {
    name: 'SUM',
    args: ['value…'],
    description: 'Сума чисел і списків чисел.',
    run: args => sum(numbers(args)),
  },
  {
    name: 'SUMPRODUCT',
    args: ['list', 'field', 'field'],
    description: 'Сума добутків двох полів кожного елемента списку.',
    run: eager((list, first, second) =>
      sum(
        requireList(list).map(
          item => requireNumber(ownValue(item, String(first))) * requireNumber(ownValue(item, String(second))),
        ),
      ),
    ),
  },
  {
    name: 'AVERAGE',
    args: ['value…'],
    description: 'Середнє чисел і списків чисел.',
    run: args => average(numbers(args)),
  },
  {
    name: 'MIN',
    args: ['value…'],
    description: 'Найменше з чисел.',
    run: args => Math.min(...numbers(args)),
  },
  {
    name: 'MAX',
    args: ['value…'],
    description: 'Найбільше з чисел.',
    run: args => Math.max(...numbers(args)),
  },
  {
    name: 'ROUND',
    args: ['number', 'digits?'],
    description: 'Округлення до заданої кількості знаків (типово 0).',
    run: eager((number, digits) => {
      const factor = 10 ** (digits === undefined ? 0 : requireNumber(digits))
      return Math.round(requireNumber(number) * factor) / factor
    }),
  },
  {
    name: 'FLOOR',
    args: ['number'],
    description: 'Округлення вниз.',
    run: eager(number => Math.floor(requireNumber(number))),
  },
  {
    name: 'CEIL',
    args: ['number'],
    description: 'Округлення вгору.',
    run: eager(number => Math.ceil(requireNumber(number))),
  },
  {
    name: 'ABS',
    args: ['number'],
    description: 'Модуль числа.',
    run: eager(number => Math.abs(requireNumber(number))),
  },
  {
    name: 'MOD',
    args: ['number', 'divisor'],
    description: 'Остача від ділення.',
    run: eager(remainder),
  },
  {
    name: 'POWER',
    args: ['number', 'exponent'],
    description: 'Піднесення до степеня.',
    run: eager((number, exponent) => requireNumber(requireNumber(number) ** requireNumber(exponent))),
  },
  {
    name: 'TO_NUMBER',
    args: ['value'],
    description: 'Текст як число.',
    run: eager(toNumber),
  },
])
