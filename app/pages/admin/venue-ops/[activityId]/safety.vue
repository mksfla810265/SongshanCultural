<script setup lang="ts">
definePageMeta({ layout: 'admin' })

const route = useRoute()
const basePath = useActivitySearchBasePath()
const activityId = computed(() => route.params.activityId as string)
</script>

<template>
  <SafetyInspectionManager
    :activity-id="activityId"
    :base-path="basePath"
  />
</template>
