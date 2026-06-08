<script setup lang="ts">
definePageMeta({ layout: 'admin' })
</script>

<template>
  <div class="space-y-6">
    <div>
      <h1 class="text-2xl font-semibold text-gray-900">維運總覽</h1>
    </div>

    <div class="grid gap-4 md:grid-cols-2">
      <NuxtLink to="/admin/operations/accounts" class="rounded-lg border border-gray-200 bg-white p-5 shadow-sm hover:border-teal-300">
        <LucideUsers class="h-6 w-6 text-teal-700" />
        <h2 class="mt-3 font-semibold text-gray-900">帳號管理</h2>
      </NuxtLink>
      <NuxtLink to="/admin/operations/assignments" class="rounded-lg border border-gray-200 bg-white p-5 shadow-sm hover:border-teal-300">
        <LucideUserCheck class="h-6 w-6 text-teal-700" />
        <h2 class="mt-3 font-semibold text-gray-900">活動指派</h2>
      </NuxtLink>
    </div>
  </div>
</template>
