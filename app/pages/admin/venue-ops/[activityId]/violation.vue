<script setup lang="ts">
definePageMeta({ layout: 'admin' })

const route = useRoute()
const basePath = useActivitySearchBasePath()
const activityId = computed(() => route.params.activityId as string)
const selectedDate = computed(() => {
  const date = Array.isArray(route.query.date) ? route.query.date[0] : route.query.date
  return typeof date === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(date) ? date : ''
})
</script>

<template>
  <ViolationRecordManager
    :activity-id="activityId"
    :base-path="basePath"
    :date="selectedDate"
  />
</template>
