<script setup lang="ts">
definePageMeta({ layout: 'applicant' })
</script>

<template>
  <div class="space-y-6">
    <div>
      <h1 class="text-2xl font-bold text-gray-900">下載專區</h1>
    </div>

    <section>
      <h2 class="mb-3 text-base font-semibold text-gray-900">下載項目</h2>
      <div class="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
        <div class="rounded-lg border border-dashed border-gray-300 bg-white p-5 text-left shadow-sm">
          <LucideDownload class="h-6 w-6 text-gray-300" />
          <h3 class="mt-3 font-semibold text-gray-900">目前尚無檔案</h3>
          <p class="mt-1 text-sm text-gray-500">待檔案提供後可於此下載</p>
        </div>
      </div>
    </section>
  </div>
</template>
