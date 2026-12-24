<script setup lang="ts">
definePageMeta({
  layout: 'default',
})

const { login } = useAuth()

const account = ref('')
const password = ref('')
const isLoading = ref(false)
const errorMessage = ref('')

async function handleLogin() {
  if (!account.value || !password.value) {
    errorMessage.value = '請輸入帳號和密碼'
    return
  }

  isLoading.value = true
  errorMessage.value = ''

  try {
    await login(account.value, password.value)
  } catch (e: any) {
    errorMessage.value = e?.data?.message || '登入失敗，請檢查帳號密碼'
  } finally {
    isLoading.value = false
  }
}
</script>

<template>
  <div class="flex min-h-screen items-center justify-center bg-gradient-to-br from-teal-50 to-gray-100 px-4">
    <div class="w-full max-w-md">
      <!-- Logo & Title -->
      <div class="mb-8 text-center">
        <div class="mx-auto mb-4 flex h-16 w-16 items-center justify-center rounded-2xl bg-teal-700 text-white">
          <LucideBuilding2 class="h-8 w-8" />
        </div>
        <h1 class="text-2xl font-bold text-gray-900">松山文創園區</h1>
        <p class="mt-1 text-sm text-gray-500">場地使用流程管理系統</p>
      </div>

      <!-- Login Form -->
      <form
        class="rounded-xl border border-gray-200 bg-white p-8 shadow-sm"
        @submit.prevent="handleLogin"
      >
        <div class="space-y-5">
          <div>
            <label for="account" class="block text-sm font-medium text-gray-700">
              帳號
            </label>
            <input
              id="account"
              v-model="account"
              type="text"
              autocomplete="username"
              maxlength="255"
              required
              class="mt-1 block w-full rounded-lg border border-gray-300 px-3 py-2 text-sm shadow-sm focus:border-teal-500 focus:outline-none focus:ring-1 focus:ring-teal-500"
              placeholder="請輸入帳號"
            />
          </div>

          <div>
            <label for="password" class="block text-sm font-medium text-gray-700">
              密碼
            </label>
            <input
              id="password"
              v-model="password"
              type="password"
              autocomplete="current-password"
              required
              class="mt-1 block w-full rounded-lg border border-gray-300 px-3 py-2 text-sm shadow-sm focus:border-teal-500 focus:outline-none focus:ring-1 focus:ring-teal-500"
              placeholder="請輸入密碼"
            />
          </div>

          <!-- Error Message -->
          <div v-if="errorMessage" class="rounded-lg bg-red-50 p-3 text-sm text-red-600">
            {{ errorMessage }}
          </div>

          <button
            type="submit"
            :disabled="isLoading"
            class="flex w-full items-center justify-center rounded-lg bg-teal-700 px-4 py-2.5 text-sm font-medium text-white hover:bg-teal-800 focus:outline-none focus:ring-2 focus:ring-teal-500 focus:ring-offset-2 disabled:cursor-not-allowed disabled:opacity-50 transition-colors"
          >
            <LucideLoader2 v-if="isLoading" class="mr-2 h-4 w-4 animate-spin" />
            {{ isLoading ? '登入中...' : '登入' }}
          </button>
        </div>
      </form>
    </div>
  </div>
</template>
