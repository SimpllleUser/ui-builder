import { EntityKind, SourceKind, TriggerKind, type FlowEntity, type FlowSchema, type Trigger } from '../model/schema'
import { demoSchema } from '../model/demoSchema'

export interface Example {
  id: string
  title: string
  summary: string
  /** What to do in the sandbox and what should happen. */
  tryIt: string[]
  schema: () => FlowSchema
}

const constant = (name: string, value: unknown): FlowEntity => ({ kind: EntityKind.Constant, name, value })
const refSource = (name: string, value: unknown): FlowEntity => ({
  kind: EntityKind.Source,
  name,
  source: SourceKind.Ref,
  value,
})
const reactiveSource = (name: string, value: object): FlowEntity => ({
  kind: EntityKind.Source,
  name,
  source: SourceKind.Reactive,
  value,
})
const computation = (name: string, formula: string): FlowEntity => ({ kind: EntityKind.Computation, name, formula })
const manual: Trigger = { kind: TriggerKind.Manual }
const onChange = (path: string, debounceMs?: number): Trigger => ({ kind: TriggerKind.Change, path, debounceMs })
/** Steps are written as `[target, expression]` pairs. */
const action = (name: string, trigger: Trigger, ...steps: Array<[string, string]>): FlowEntity => ({
  kind: EntityKind.Action,
  name,
  trigger,
  steps: steps.map(([target, expression]) => ({ target, expression })),
})

export const EXAMPLES: Example[] = [
  {
    id: 'chain',
    title: 'Ланцюжок обчислень',
    summary: 'Дані → обчислення → обчислення. Перераховується лише те, що залежить від зміненого значення.',
    tryIt: [
      'Запустіть `addOne`: зміняться `qty`, `net` і `gross`, а `label` не підсвітиться, бо не читає `qty`.',
      'Запустіть `rename`: зміниться тільки `label`.',
      'Натисніть олівець у `gross` і введіть `= net + gross`: цикл не дасть зберегти формулу.',
    ],
    schema: () => ({
      entities: [
        constant('vatRate', 0.2),
        refSource('price', 100),
        refSource('qty', 1),
        refSource('product', 'Чашка'),
        computation('net', '= price * qty'),
        computation('gross', '= ROUND(net * (1 + vatRate), 2)'),
        computation('label', '= CONCAT("Товар: ", product)'),
        action('addOne', manual, ['qty', '= qty + 1']),
        action('rename', manual, ['product', '= "Тарілка"']),
      ],
    }),
  },
  {
    id: 'lookup',
    title: 'Таблиця з константи',
    summary: 'LOOKUP бере значення за ключем. Третій аргумент — значення за замовчуванням.',
    tryIt: [
      'Запустіть `choosePro`: `monthly` стане 25.',
      'Запустіть `chooseUnknown`: ключа немає в `tariffs`, тож `monthly` дорівнюватиме 0, без помилки.',
      'У формулі `monthly` константа `tariffs` і дані `plan` мають різні чипи.',
    ],
    schema: () => ({
      entities: [
        constant('tariffs', { free: 0, basic: 10, pro: 25 }),
        refSource('plan', 'basic'),
        refSource('months', 12),
        computation('monthly', '= LOOKUP(tariffs, plan, 0)'),
        computation('yearly', '= monthly * months'),
        action('choosePro', manual, ['plan', '= "pro"']),
        action('chooseUnknown', manual, ['plan', '= "enterprise"']),
      ],
    }),
  },
  {
    id: 'steps',
    title: 'Кроки по черзі',
    summary: 'Кроки дії виконуються зверху вниз, і кожен бачить результат попередніх.',
    tryIt: [
      'Запустіть `transfer`: у журналі буде три записи, а `account.last` покаже вже новий залишок.',
      'Натискайте далі, поки `account.checking` не стане меншим за `amount`: `canTransfer` стане false.',
      '`transfer` умову не перевіряє й може піти в мінус. `safeTransfer` перевіряє її у виразах кроків.',
      'У `safeTransfer` спершу змінюється `savings`: після зміни `checking` умова `canTransfer` могла б уже стати іншою.',
    ],
    schema: () => ({
      entities: [
        constant('amount', 40),
        reactiveSource('account', { checking: 100, savings: 0, last: '' }),
        computation('canTransfer', '= account.checking >= amount'),
        computation('sum', '= account.checking + account.savings'),
        action(
          'transfer',
          manual,
          ['account.checking', '= account.checking - amount'],
          ['account.savings', '= account.savings + amount'],
          ['account.last', '= CONCAT("залишок: ", account.checking)'],
        ),
        action(
          'safeTransfer',
          manual,
          ['account.savings', '= IF(canTransfer, account.savings + amount, account.savings)'],
          ['account.checking', '= IF(canTransfer, account.checking - amount, account.checking)'],
        ),
      ],
    }),
  },
  {
    id: 'reactions',
    title: 'Реакції та debounce',
    summary: 'Дія з ON CHANGE запускається сама, коли значення за її шляхом змінюється.',
    tryIt: [
      'Швидко натисніть `click` кілька разів: `level` оновиться одразу, а `savedClicks` — один раз, через 800 мс паузи.',
      'У журналі видно, яка саме дія спричинила кожне присвоєння.',
      '«Скинути приклад» повертає початкові значення і не запускає реакції.',
    ],
    schema: () => ({
      entities: [
        refSource('clicks', 0),
        refSource('level', 'низький'),
        refSource('savedClicks', 0),
        computation('isMany', '= clicks >= 3'),
        action('click', manual, ['clicks', '= clicks + 1']),
        action('updateLevel', onChange('isMany'), ['level', '= IF(isMany, "високий", "низький")']),
        action('autosave', onChange('clicks', 800), ['savedClicks', '= clicks']),
      ],
    }),
  },
  {
    id: 'errors',
    title: 'Помилки під час виконання',
    summary: 'Те, чого не видно з формули (ділення на нуль, відсутній ключ), показується біля блока.',
    tryIt: [
      '`unsafe` одразу показує помилку, а `dependent` — що помилка в `unsafe`.',
      '`guarded` безпечний: IF обчислює лише потрібну гілку.',
      'Запустіть `fix`: помилки зникнуть самі.',
      'Запустіть `broken`: перший крок виконається, на другому дія зупиниться з помилкою.',
    ],
    schema: () => ({
      entities: [
        refSource('total', 100),
        refSource('count', 0),
        reactiveSource('report', { runs: 0 }),
        computation('unsafe', '= total / count'),
        computation('dependent', '= unsafe + 1'),
        computation('guarded', '= IF(count = 0, 0, total / count)'),
        action('fix', manual, ['count', '= 4']),
        action('broken', manual, ['report.runs', '= report.runs + 1'], ['report.missing.value', '= 1']),
      ],
    }),
  },
  {
    id: 'cart',
    title: 'Кошик (все разом)',
    summary: 'Та сама схема, що відкривається на дошці вперше.',
    tryIt: [
      'Запустіть `addKeyboard` і `applyCoupon`, стежте за підсвічуванням і журналом.',
      'Реакція `updateDelivery` оновить `delivery` через 300 мс після зміни `total`.',
    ],
    schema: demoSchema,
  },
]
