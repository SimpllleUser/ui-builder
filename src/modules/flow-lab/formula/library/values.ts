/** What functions and operators accept. Every check throws a sentence that is shown in the block. */
import { FORBIDDEN_NAMES } from '../types'

function describe(value: unknown): string {
  if (value === undefined) return 'порожнє значення'
  // JSON writes NaN and Infinity as null, which would hide what actually came out.
  return typeof value === 'number' ? String(value) : JSON.stringify(value)
}

const isRecord = (value: unknown): value is Record<string, unknown> => value !== null && typeof value === 'object'

export function requireNumber(value: unknown): number {
  if (typeof value !== 'number' || !Number.isFinite(value)) throw new Error(`Потрібне число, а не ${describe(value)}.`)
  return value
}

export function requireInteger(value: unknown): number {
  if (!Number.isInteger(value)) throw new Error(`Потрібне ціле число, а не ${describe(value)}.`)
  return requireNumber(value)
}

export function requireText(value: unknown): string {
  if (typeof value !== 'string') throw new Error(`Потрібен текст, а не ${describe(value)}.`)
  return value
}

export function requireList(value: unknown): unknown[] {
  if (!Array.isArray(value)) throw new Error(`Потрібен список, а не ${describe(value)}.`)
  return value
}

export function requireObject(value: unknown): Record<string, unknown> {
  if (!isRecord(value) || Array.isArray(value)) throw new Error(`Потрібен об’єкт, а не ${describe(value)}.`)
  return value
}

export function requireKey(value: unknown): string {
  const key = String(value)
  if (FORBIDDEN_NAMES.has(key)) throw new Error(`Назва «${key}» заборонена.`)
  return key
}

/** Own properties only, so nothing outside the data can be reached. */
export const ownValue = (target: unknown, key: string): unknown =>
  isRecord(target) && !FORBIDDEN_NAMES.has(key) && Object.hasOwn(target, key) ? target[key] : undefined

export const isMissing = (value: unknown) => value === undefined || value === null || value === ''

export const asText = (value: unknown): string => (typeof value === 'string' ? value : (JSON.stringify(value) ?? ''))
