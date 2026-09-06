<script setup lang="ts">
import ActivityClosedDialog from '~/components/ActivityClosedDialog.vue'
import CaseClosureLockedDialog from '~/components/CaseClosureLockedDialog.vue'

usePageTitle()
const authStore = useAuthStore()
</script>

<template>
  <div>
    <NuxtRouteAnnouncer />
    <NuxtLayout v-if="!authStore.user?.mustChangePassword">
      <NuxtPage />
    </NuxtLayout>
    <ForcePasswordChangeDialog />
    <NotificationToast />
    <IdleWarningDialog />
    <ActivityClosedDialog />
    <CaseClosureLockedDialog />
  </div>
</template>
