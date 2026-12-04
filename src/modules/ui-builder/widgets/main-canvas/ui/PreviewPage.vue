<script setup lang="ts">
import { computed } from 'vue'
import { isScriptProject, NodeRenderer, ScriptNodeRenderer, useUiTreeStore } from '../../../entities/ui-node'
import { ThemeDefaultsProvider, useProjectThemeVariant } from '../../../../theme/entities/theme-settings'
import { usePreviewStyles } from '../model/usePreviewStyles'
import PreviewMessage from './PreviewMessage.vue'

/** The running project as the person using it sees it: the page, inside the shared layout when there is one. */
const store = useUiTreeStore()
const { themeName } = useProjectThemeVariant()
const previewStyles = usePreviewStyles()
// A new key draws the page anew, so elements appear again. A shared layout stays while its pages change.
const isScript = computed(() => isScriptProject(store.project))
const previewKey = computed(() => `${store.project.layout ? 'layout' : store.previewPage.id}:${store.previewRun}`)
</script>

<template>
  <div class="v-application preview-app" :class="`v-theme--${themeName}`">
    <component :is="'style'">{{ previewStyles }}</component>
    <ThemeDefaultsProvider>
      <template v-if="isScript">
        <ScriptNodeRenderer v-if="store.scriptTree" :key="store.previewRun" :resolved="store.scriptTree" />
      </template>
      <NodeRenderer v-else :key="previewKey" :node="store.previewRoot" :in-page="!store.project.layout" />
    </ThemeDefaultsProvider>
    <PreviewMessage />
  </div>
</template>
