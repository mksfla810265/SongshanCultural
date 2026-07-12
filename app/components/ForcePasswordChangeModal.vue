<script setup lang="ts">
const authStore = useAuthStore()

const currentPassword = ref('')
const newPassword = ref('')
const newPasswordConfirmation = ref('')
const saving = ref(false)
const errorMessage = ref('')

const isOpen = computed(() => Boolean(authStore.user?.requiresPasswordChange))

watch(isOpen, (open) => {
  if (!open) {
    currentPassword.value = ''
    newPassword.value = ''
    newPasswordConfirmation.value = ''
    errorMessage.value = ''
  }
})

async function submitPasswordChange() {
  if (!currentPassword.value || !newPassword.value || !newPasswordConfirmation.value) {
    errorMessage.value = '請完整輸入目前密碼與新密碼'
    return
  }

  if (newPassword.value !== newPasswordConfirmation.value) {
    errorMessage.value = '新密碼與確認密碼不一致'
    return
  }

  saving.value = true
  errorMessage.value = ''

  try {
    await $fetch('/api/auth/change-password', {
      method: 'POST',
      body: {
        currentPassword: currentPassword.value,
        newPassword: newPassword.value,
        newPassword_confirmation: newPasswordConfirmation.value,
      },
    })

    authStore.clear()
    await navigateTo('/login', { replace: true })
  } catch (error: any) {
    errorMessage.value = error?.data?.message || error?.message || '密碼變更失敗'
  } finally {
    saving.value = false
  }
}
</script>

<template>
  <Teleport to="body">
    <Transition name="modal-fade">
      <div
        v-if="isOpen"
        class="fixed inset-0 z-[80] flex items-center justify-center bg-gray-950/55 px-4 py-6"
      >
        <form
          class="w-full max-w-md rounded-lg bg-white shadow-xl"
          @submit.prevent="submitPasswordChange"
        >
          <div class="border-b border-gray-100 px-5 py-4">
            <div class="flex items-center gap-3">
              <span class="inline-flex h-10 w-10 items-center justify-center rounded-lg bg-teal-50 text-teal-700">
                <LucideKeyRound class="h-5 w-5" />
              </span>
              <div>
                <h2 class="text-base font-semibold text-gray-900">首次登入請更換密碼</h2>
                <p class="mt-1 text-sm text-gray-500">完成後系統會登出，請使用新密碼重新登入。</p>
              </div>
            </div>
          </div>

          <div class="space-y-4 px-5 py-4">
            <label class="block">
              <span class="mb-1 block text-sm font-medium text-gray-700">目前密碼</span>
              <input
                v-model="currentPassword"
                type="password"
                autocomplete="current-password"
                required
                class="w-full rounded-md border border-gray-300 px-3 py-2 text-sm focus:border-teal-500 focus:outline-none focus:ring-1 focus:ring-teal-500"
              >
            </label>

            <label class="block">
              <span class="mb-1 block text-sm font-medium text-gray-700">新密碼</span>
              <input
                v-model="newPassword"
                type="password"
                autocomplete="new-password"
                required
                class="w-full rounded-md border border-gray-300 px-3 py-2 text-sm focus:border-teal-500 focus:outline-none focus:ring-1 focus:ring-teal-500"
              >
              <span class="mt-1 block text-xs text-gray-500">至少 12 碼，需含大小寫英文、數字與符號。</span>
            </label>

            <label class="block">
              <span class="mb-1 block text-sm font-medium text-gray-700">確認新密碼</span>
              <input
                v-model="newPasswordConfirmation"
                type="password"
                autocomplete="new-password"
                required
                class="w-full rounded-md border border-gray-300 px-3 py-2 text-sm focus:border-teal-500 focus:outline-none focus:ring-1 focus:ring-teal-500"
              >
            </label>

            <p v-if="errorMessage" class="rounded-md border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-700">
              {{ errorMessage }}
            </p>
          </div>

          <div class="flex justify-end border-t border-gray-100 px-5 py-4">
            <button
              type="submit"
              :disabled="saving"
              class="inline-flex items-center justify-center gap-2 rounded-md bg-teal-700 px-4 py-2 text-sm font-medium text-white hover:bg-teal-800 disabled:cursor-not-allowed disabled:opacity-60"
            >
              <LucideLoader2 v-if="saving" class="h-4 w-4 animate-spin" />
              變更密碼並重新登入
            </button>
          </div>
        </form>
      </div>
    </Transition>
  </Teleport>
</template>
