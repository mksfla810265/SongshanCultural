<script setup lang="ts">
// Redirect to appropriate page based on role
const { user, isAuthenticated } = useAuth()

definePageMeta({
  layout: 'default',
})

watchEffect(() => {
  if (!isAuthenticated.value) {
    navigateTo('/login')
  } else if (user.value?.role === 'applicant') {
    navigateTo('/apply')
  } else {
    navigateTo('/admin')
  }
})
</script>

<template>
  <div class="flex min-h-screen items-center justify-center">
    <LucideLoader2 class="h-8 w-8 animate-spin text-teal-700" />
  </div>
</template>
