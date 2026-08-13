<script setup lang="ts">
const authStore = useAuthStore()
const leaving = ref(false)

async function returnHome() {
  if (leaving.value) return

  leaving.value = true
  try {
    await $fetch('/api/auth/logout', { method: 'POST' })
  } catch {
    // Client state is still cleared when backend logout is unavailable.
  } finally {
    authStore.clear()
    authStore.setActivityClosed(false)
    await navigateTo('/login', { replace: true })
    leaving.value = false
  }
}
</script>

<template>
  <Teleport to="body">
    <Transition
      enter-active-class="transition duration-200 ease-out"
      enter-from-class="opacity-0"
      enter-to-class="opacity-100"
      leave-active-class="transition duration-150 ease-in"
      leave-from-class="opacity-100"
      leave-to-class="opacity-0"
    >
      <div
        v-if="authStore.activityClosed"
        class="fixed inset-0 z-[100] flex items-center justify-center bg-gray-950/60 px-4 backdrop-blur-sm"
        role="dialog"
        aria-modal="true"
        aria-labelledby="activity-closed-title"
      >
        <div class="w-full max-w-md rounded-2xl bg-white p-6 shadow-2xl sm:p-8">
          <div class="mx-auto flex h-14 w-14 items-center justify-center rounded-full bg-amber-100 text-amber-700">
            <LucideLockKeyhole class="h-7 w-7" />
          </div>
          <div class="mt-5 text-center">
            <h2 id="activity-closed-title" class="text-xl font-bold text-gray-900">
              此活動已完成結案
            </h2>
            <p class="mt-3 text-sm leading-6 text-gray-600">
              活動單位帳號已停止使用，無法繼續查看或調整申請內容。如有疑問，請聯絡維運管理人員。
            </p>
          </div>
          <button
            type="button"
            class="mt-6 inline-flex w-full items-center justify-center gap-2 rounded-lg bg-teal-700 px-4 py-2.5 text-sm font-medium text-white hover:bg-teal-800 disabled:cursor-wait disabled:opacity-60"
            :disabled="leaving"
            @click="returnHome"
          >
            <LucideLoader2 v-if="leaving" class="h-4 w-4 animate-spin" />
            確認並返回首頁
          </button>
        </div>
      </div>
    </Transition>
  </Teleport>
</template>
