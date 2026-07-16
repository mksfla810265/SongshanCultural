<script setup lang="ts">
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
    <ForcePasswordChangeModal />
  </div>
</template>
