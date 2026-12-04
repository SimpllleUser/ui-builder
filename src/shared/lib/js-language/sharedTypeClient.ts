/** One type service for the small fields, started when the first of them is used and kept: starting it takes a while. */
import { createTypeClient, type TypeClient } from './language/client'

let client: TypeClient | null = null

export const sharedTypeClient = () => (client ??= createTypeClient())
