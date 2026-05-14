<script setup lang="ts">
import type { NuxtError } from '#app'

defineProps<{
  error: NuxtError
}>()

const handleClearError = () => clearError({ redirect: '/' })
</script>

<template>
  <div class="flex min-h-screen items-center justify-center bg-gray-50">
    <div class="text-center">
      <h1 class="text-6xl font-bold text-gray-300">{{ error.statusCode }}</h1>
      <p class="mt-4 text-lg text-gray-600">
        {{ error.statusCode === 404 ? '找不到頁面' : '發生錯誤' }}
      </p>
      <p v-if="error.message" class="mt-2 text-sm text-gray-500">
        {{ error.message }}
      </p>
      <button
        class="mt-6 rounded-lg bg-teal-700 px-6 py-2 text-white hover:bg-teal-800 transition-colors"
        @click="handleClearError"
      >
        返回首頁
      </button>
    </div>
  </div>
</template>
