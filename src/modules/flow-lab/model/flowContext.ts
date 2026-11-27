import { inject, type InjectionKey } from 'vue'
import type { Flow } from './useFlow'

export const FLOW_KEY: InjectionKey<Flow> = Symbol('flow')

export function useFlowContext(): Flow {
  const flow = inject(FLOW_KEY)
  if (!flow) throw new Error('The flow engine is not provided.')
  return flow
}
