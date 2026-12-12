<script setup lang="ts">
defineProps<{
  signature: string
  alt: string
}>()

function orientSignature(event: Event) {
  const image = event.currentTarget as HTMLImageElement
  // The mobile signature pad's rotated layout could save its canvas in portrait coordinates.
  image.toggleAttribute('data-sideways', image.naturalHeight > image.naturalWidth)
}
</script>

<template>
  <div class="power-signature-preview relative overflow-hidden border bg-white">
    <img :src="signature" :alt="alt" class="h-full w-full object-contain" @load="orientSignature">
  </div>
</template>

<style scoped>
.power-signature-preview {
  container-type: size;
}

.power-signature-preview img[data-sideways] {
  position: absolute;
  top: 50%;
  left: 50%;
  width: 100cqh;
  height: 100cqw;
  max-width: none;
  transform: translate(-50%, -50%) rotate(-90deg);
}
</style>
