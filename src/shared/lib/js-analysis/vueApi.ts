/** The Vue functions the code can use without importing them. `js-sandbox/runner/main.js` lists the same names. */
/** What a script of a project can use to move between pages and to show a message. */
export enum AppHelper {
  Router = 'router',
  ShowMessage = 'showMessage',
}

export const VUE_API = [
  'ref',
  'reactive',
  'computed',
  'watch',
  'watchEffect',
  'readonly',
  'shallowRef',
  'shallowReactive',
  'toRef',
  'toRefs',
  'toRaw',
  'unref',
  'isRef',
  'isReactive',
  'nextTick',
  'triggerRef',
  'effectScope',
]
