<script setup lang="ts">
definePageMeta({ layout: 'applicant' })

const route = useRoute()
const applicationId = route.params.id as string

await navigateTo(`/apply/${applicationId}/rules`, { replace: true })
</script>

<template>
  <div />
</template>
