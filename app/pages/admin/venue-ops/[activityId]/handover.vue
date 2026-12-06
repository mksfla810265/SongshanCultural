<script setup lang="ts">
definePageMeta({ layout: 'admin' })

const route = useRoute()
const basePath = useActivitySearchBasePath()
const activityId = computed(() => route.params.activityId as string)
</script>

<template>
  <VenueEquipmentHandover
    :activity-id="activityId"
    :api-path="`/api/admin/venue-ops/activities/${activityId}/handover-detail`"
    :back-to="`${basePath}/${activityId}`"
  />
</template>
