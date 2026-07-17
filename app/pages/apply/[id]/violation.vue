<script setup lang="ts">
definePageMeta({ layout: 'applicant' })

const route = useRoute()
const applicationId = computed(() => String(route.params.id))
const applicationApiPath = computed(() => `/api/applications/${applicationId.value}`)
const violationApiPath = computed(() => `${applicationApiPath.value}/violations`)
</script>

<template>
  <ViolationRecordManager
    :activity-id="applicationId"
    base-path="/apply"
    :read-only="true"
    :activity-api-path="applicationApiPath"
    :records-api-path="violationApiPath"
    back-label="返回申請頁面"
  />
</template>
