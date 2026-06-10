<script setup lang="ts">
definePageMeta({ layout: 'applicant' })

const route = useRoute()
const applicationId = route.params.id as string

void applicationId
</script>

<template>
  <div />
</template>
