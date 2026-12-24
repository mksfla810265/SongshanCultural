<script setup lang="ts">
definePageMeta({ layout: 'admin' })

const route = useRoute()
const basePath = useActivitySearchBasePath()
const activityId = computed(() => route.params.activityId as string)
const date = computed(() => typeof route.query.date === 'string' ? route.query.date : '')
</script>

<template>
  <ChargeItemManager
    :activity-id="activityId"
    :date="date"
    :base-path="basePath"
  />
</template>
