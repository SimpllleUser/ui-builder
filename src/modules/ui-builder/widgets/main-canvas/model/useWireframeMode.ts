import { createGlobalState, useStorage } from '@vueuse/core'

/** Whether the canvas draws the page as a wireframe. A choice of the person, not of the project, so it is not saved with it. */
export const useWireframeMode = createGlobalState(() => useStorage('ui-builder:wireframe', false))
