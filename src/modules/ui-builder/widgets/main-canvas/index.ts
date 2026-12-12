// Public API of this slice: everything outside it imports from here, never from the files inside.
export { default as MainCanvas } from './ui/MainCanvas.vue'
export { default as PreviewPage } from './ui/PreviewPage.vue'
export { PREVIEW_FRAME_STYLE } from './model/previewFrameStyle'
export { useWireframeMode } from './model/useWireframeMode'
