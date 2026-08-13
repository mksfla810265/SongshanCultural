<script setup lang="ts">
import ActivityClosedDialog from '~/components/ActivityClosedDialog.vue'
import CaseClosureLockedDialog from '~/components/CaseClosureLockedDialog.vue'

usePageTitle()
</script>

<template>
  <div>
    <NuxtRouteAnnouncer />
    <NuxtLayout>
      <NuxtPage />
    </NuxtLayout>
    <NotificationToast />
    <IdleWarningDialog />
    <ActivityClosedDialog />
    <CaseClosureLockedDialog />
  </div>
</template>
