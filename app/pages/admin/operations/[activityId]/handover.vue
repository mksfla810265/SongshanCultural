<script setup lang="ts">
definePageMeta({ layout: 'admin' })

const route = useRoute()
const activityId = computed(() => route.params.activityId as string)
</script>

<template>
  <VenueEquipmentHandover
    :activity-id="activityId"
    :api-path="`/api/admin/operations/${activityId}/handover`"
    :back-to="`/admin/operations/${activityId}`"
  />
</template>
