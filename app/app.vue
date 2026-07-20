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
  </div>
</template>
