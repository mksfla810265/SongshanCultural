<script setup lang="ts">
definePageMeta({ layout: 'admin' })

const route = useRoute()
const activityId = computed(() => route.params.activityId as string)
</script>

<template>
  <SafetyInspectionManager
    :activity-id="activityId"
    base-path="/admin/operations"
  />
</template>
