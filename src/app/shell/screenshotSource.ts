import { nextTick } from 'vue'
import { isScriptProject, type useUiTreeStore } from '../../modules/ui-builder/entities/ui-node'
import { sanitizeThemeSettings, useThemeSettings } from '../../modules/theme/entities/theme-settings'

/** What to take a picture of, as the editor describes it. */
export interface ScreenshotSource {
  /** The exported project, theme included. */
  document: string
  /** The page to show. */
  path: string
  /** What the variables hold in the running Preview, or null for their starting values. */
  state: Record<string, unknown> | null
}

declare global {
  interface Window {
    uiBuilderScreenshot?: (source: ScreenshotSource) => Promise<void>
  }
}

const wait = (ms: number) => new Promise(resolve => setTimeout(resolve, ms))
const SETTLE_MS = 100

/** Brings the store to the state to be pictured. Resolves once data sources have answered. */
export async function showScreenshotSource(store: ReturnType<typeof useUiTreeStore>, source: ScreenshotSource) {
  const { theme } = JSON.parse(source.document)
  if (theme) useThemeSettings().settings.value = sanitizeThemeSettings(theme)
  store.importDocument(source.document)
  const delays = Object.values(store.project.sources ?? {}).map(({ delayMs }) => delayMs)
  const sourcesAnswered = () => wait(Math.max(0, ...delays) + SETTLE_MS)
  // Code runs from the start for the picture: the values of a running Preview cannot be put into it.
  if (isScriptProject(store.project)) {
    await store.scriptAgent.start()
    await store.scriptAgent.navigate(source.path)
    return sourcesAnswered()
  }
  store.startPreview()
  // Preview starts over once more on the next tick, so the page is chosen after that.
  await nextTick()
  store.navigate(source.path)
  await sourcesAnswered()
  if (source.state) Object.assign(store.runtimeState, source.state)
}
