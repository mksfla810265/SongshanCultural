<script setup lang="ts">
import type { NuxtError } from '#app'

const props = defineProps<{
  error: NuxtError
}>()

const handleClearError = () => clearError({ redirect: '/' })

const isForbidden = computed(() => Number(props.error.statusCode) === 403)
</script>

<template>
  <div class="flex min-h-screen items-center justify-center bg-gray-50 px-4">
    <div class="w-full max-w-md rounded-xl border border-gray-200 bg-white p-8 text-center shadow-sm">
      <div
        class="mx-auto flex h-16 w-16 items-center justify-center rounded-full"
        :class="isForbidden ? 'bg-amber-50 text-amber-700' : 'bg-gray-100 text-gray-500'"
      >
        <LucideShieldAlert v-if="isForbidden" class="h-8 w-8" />
        <LucideCircleAlert v-else class="h-8 w-8" />
      </div>
      <p class="mt-5 text-sm font-semibold tracking-wide text-teal-700">{{ error.statusCode }}</p>
      <h1 class="mt-2 text-2xl font-bold text-gray-900">
        {{ isForbidden ? '您無權限進入此頁面' : error.statusCode === 404 ? '找不到頁面' : '發生錯誤' }}
      </h1>
      <p class="mt-3 text-sm leading-6 text-gray-500">
        {{ isForbidden ? (error.message || '目前帳號沒有此區域的瀏覽權限。') : error.message }}
      </p>
      <button
        class="mt-6 inline-flex items-center gap-2 rounded-lg bg-teal-700 px-5 py-2.5 text-sm font-medium text-white transition-colors hover:bg-teal-800"
        @click="handleClearError"
      >
        <LucideHouse class="h-4 w-4" />
        返回我的首頁
      </button>
    </div>
  </div>
</template>
