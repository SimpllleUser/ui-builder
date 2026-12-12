<script setup lang="ts">
import JsView from './JsView.vue'
</script>

<template>
  <VApp>
    <VMain class="page-scroll">
      <VContainer fluid>
        <h1 class="text-h6 mb-3">Code lab</h1>
        <JsView :is-active="true" />
      </VContainer>
    </VMain>
  </VApp>
</template>

<style scoped>
/* The editor's global styles, loaded for this page too, stop the document from scrolling. */
.page-scroll {
  flex: 1 1 0;
  min-height: 0;
  overflow: auto;
}
</style>
