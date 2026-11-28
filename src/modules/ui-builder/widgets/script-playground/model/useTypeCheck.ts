import { useDebounceFn } from '@vueuse/core'
import { computed, shallowRef, watch, type Ref } from 'vue'
import type { TypeClient, TypeProblem } from '../../../../../shared/lib/js-language'

const TYPING_PAUSE_MS = 400

/** Type errors of the code. They only warn: the code runs whether or not there are any. */
export function useTypeCheck(client: TypeClient, code: Ref<string>) {
  const answer = shallowRef<{ code: string; problems: TypeProblem[] }>({ code: '', problems: [] })

  const check = async () => {
    const checked = code.value
    answer.value = { code: checked, problems: await client.check(checked) }
  }
  watch(code, useDebounceFn(check, TYPING_PAUSE_MS))
  check()

  // Positions of an older version of the code would underline the wrong characters.
  return computed(() => (answer.value.code === code.value ? answer.value.problems : []))
}
