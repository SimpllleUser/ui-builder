import { createRegistry } from '../functions'
import { GENERAL_FUNCTIONS } from './general'
import { LIST_FUNCTIONS } from './list'
import { NUMBER_FUNCTIONS } from './number'
import { OBJECT_FUNCTIONS } from './object'
import { TEXT_FUNCTIONS } from './text'

export const DEFAULT_FUNCTIONS = createRegistry([
  ...GENERAL_FUNCTIONS,
  ...TEXT_FUNCTIONS,
  ...NUMBER_FUNCTIONS,
  ...LIST_FUNCTIONS,
  ...OBJECT_FUNCTIONS,
])
