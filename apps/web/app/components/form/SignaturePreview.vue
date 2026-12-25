<script setup lang="ts">
import { prepareSignature } from '~/utils/printAssets'

const props = defineProps<{
  signature: string
  alt: string
  rotatePortrait?: boolean
}>()

const image = ref<HTMLImageElement>()
const preview = ref(props.signature)

function fitSignature() {
  const element = image.value
  if (!element?.naturalWidth || preview.value !== props.signature) return
  // Decide orientation from the original canvas, before trimming the whitespace.
  const rotate = !!props.rotatePortrait && element.naturalHeight > element.naturalWidth
  preview.value = prepareSignature(element, props.signature, rotate)
}

watch(() => [props.signature, props.rotatePortrait], () => {
  preview.value = props.signature
})
onMounted(fitSignature)
</script>

<template>
  <div class="relative overflow-hidden">
    <img
      ref="image"
      :src="preview"
      :alt="alt"
      class="absolute left-[5%] top-[5%] h-[90%] w-[90%] object-contain"
      loading="lazy"
      @load="fitSignature"
    >
  </div>
</template>
