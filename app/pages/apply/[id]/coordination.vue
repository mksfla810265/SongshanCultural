<script setup lang="ts">
definePageMeta({ layout: 'applicant' })

const route = useRoute()
const applicationId = route.params.id as string

navigateTo(`/apply/${applicationId}/inspection`, { replace: true })
</script>

<template>
  <div />
</template>
