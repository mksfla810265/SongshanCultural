<script setup lang="ts">
definePageMeta({ layout: 'admin' })

const route = useRoute()
const basePath = useActivitySearchBasePath()
const activityId = computed(() => String(route.params.activityId))
const selectedDate = computed(() => {
  const date = Array.isArray(route.query.date) ? route.query.date[0] : route.query.date
  return typeof date === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(date) ? date : ''
})
</script>

<template>
  <DoorAccessManager
    :activity-id="activityId"
    :date="selectedDate"
    :navigation-base-path="basePath"
  />
</template>
