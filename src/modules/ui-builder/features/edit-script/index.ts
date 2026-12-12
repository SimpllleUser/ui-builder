export { default as ScriptButton } from './ui/ScriptButton.vue'
export { useScriptPanel } from './model/useScriptPanel'
export { useScriptPanelToggle } from './model/useScriptPanelToggle'
export { useOpenProblem } from './model/useOpenProblem'
/** Loaded when first opened: it brings TypeScript with it. */
export const loadScriptPanel = () => import('./ui/ScriptPanel.vue')
