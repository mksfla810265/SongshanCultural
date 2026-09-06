<script setup lang="ts">
import { DialogRoot, DialogPortal, DialogOverlay, DialogContent, DialogTitle, DialogDescription } from 'radix-vue'
import type { User } from '~~/shared/types'

const authStore = useAuthStore()
const { logout } = useAuth()
const currentPassword = ref('')
const password = ref('')
const confirmation = ref('')
const saving = ref(false)
const errorMessage = ref('')

async function submit() {
  if (saving.value) return
  errorMessage.value = ''
  if (password.value !== confirmation.value) {
    errorMessage.value = '兩次輸入的新密碼不一致。'
    return
  }
  saving.value = true
  try {
    const result = await $fetch<{ user: User }>('/api/auth/change-password', {
      method: 'POST',
      body: { current_password: currentPassword.value, password: password.value, password_confirmation: confirmation.value },
    })
    currentPassword.value = password.value = confirmation.value = ''
    authStore.setUser(result.user)
  } catch (error: any) {
    errorMessage.value = error?.data?.data?.message ?? error?.data?.message ?? '修改密碼失敗，請稍後再試。'
  } finally {
    saving.value = false
  }
}
</script>

<template>
  <DialogRoot :open="!!authStore.user?.mustChangePassword">
    <DialogPortal>
      <DialogOverlay class="fixed inset-0 z-[110] bg-gray-950/60" />
      <DialogContent class="fixed left-1/2 top-1/2 z-[111] w-[calc(100%_-_2rem)] max-w-md -translate-x-1/2 -translate-y-1/2 rounded-xl bg-white p-6 shadow-xl" @escape-key-down.prevent @pointer-down-outside.prevent @interact-outside.prevent>
        <DialogTitle class="text-xl font-semibold">首次登入／密碼重置後，請修改密碼</DialogTitle>
        <DialogDescription class="mt-2 text-sm text-gray-600">請設定至少 8 碼且不同於目前密碼的新密碼，完成後才能使用系統。</DialogDescription>
        <form class="mt-5 space-y-4" @submit.prevent="submit">
          <label class="block text-sm">目前密碼
            <input v-model="currentPassword" type="password" autocomplete="current-password" required class="mt-1 w-full rounded border border-gray-300 px-3 py-2">
          </label>
          <label class="block text-sm">新密碼
            <input v-model="password" type="password" autocomplete="new-password" minlength="8" maxlength="128" required class="mt-1 w-full rounded border border-gray-300 px-3 py-2">
          </label>
          <label class="block text-sm">確認新密碼
            <input v-model="confirmation" type="password" autocomplete="new-password" minlength="8" maxlength="128" required class="mt-1 w-full rounded border border-gray-300 px-3 py-2">
          </label>
          <p v-if="errorMessage" role="alert" class="text-sm text-red-600">{{ errorMessage }}</p>
          <div class="flex justify-end gap-3">
            <button type="button" :disabled="saving" class="rounded border px-4 py-2" @click="logout">登出</button>
            <button :disabled="saving" class="rounded bg-teal-700 px-4 py-2 text-white disabled:opacity-50">{{ saving ? '儲存中…' : '確認修改' }}</button>
          </div>
        </form>
      </DialogContent>
    </DialogPortal>
  </DialogRoot>
</template>
