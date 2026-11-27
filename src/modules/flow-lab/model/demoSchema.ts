import { EntityKind, SourceKind, TriggerKind, type FlowSchema } from './schema'

/** Sample data only: change or replace it freely. */
export const demoSchema = (): FlowSchema => ({
  entities: [
    { kind: EntityKind.Constant, name: 'taxRate', value: 0.2 },
    { kind: EntityKind.Constant, name: 'coupons', value: { SALE10: 0.1, SALE25: 0.25 } },
    {
      kind: EntityKind.Source,
      name: 'cart',
      source: SourceKind.Reactive,
      value: {
        items: [
          { title: 'Keyboard', price: 45, qty: 1 },
          { title: 'Mouse', price: 20, qty: 1 },
        ],
      },
    },
    { kind: EntityKind.Source, name: 'coupon', source: SourceKind.Ref, value: '' },
    { kind: EntityKind.Source, name: 'delivery', source: SourceKind.Ref, value: '' },
    { kind: EntityKind.Computation, name: 'subtotal', formula: '= SUMPRODUCT(cart.items, "price", "qty")' },
    { kind: EntityKind.Computation, name: 'discount', formula: '= subtotal * LOOKUP(coupons, coupon, 0)' },
    { kind: EntityKind.Computation, name: 'total', formula: '= ROUND((subtotal - discount) * (1 + taxRate), 2)' },
    { kind: EntityKind.Computation, name: 'freeShipping', formula: '= total >= 100' },
    {
      kind: EntityKind.Action,
      name: 'addKeyboard',
      trigger: { kind: TriggerKind.Manual },
      steps: [{ target: 'cart.items.0.qty', expression: '= cart.items.0.qty + 1' }],
    },
    {
      kind: EntityKind.Action,
      name: 'applyCoupon',
      trigger: { kind: TriggerKind.Manual },
      steps: [{ target: 'coupon', expression: '= "SALE10"' }],
    },
    {
      kind: EntityKind.Action,
      name: 'updateDelivery',
      trigger: { kind: TriggerKind.Change, path: 'total', debounceMs: 300 },
      steps: [{ target: 'delivery', expression: '= IF(freeShipping, "free", "paid")' }],
    },
  ],
})
