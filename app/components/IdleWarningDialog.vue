<script setup lang="ts">
const { isWarningVisible, remainingSeconds, resetTimer } = useIdleTimeout()

const formattedTime = computed(() => {
  const minutes = Math.floor(remainingSeconds.value / 60)
  const seconds = remainingSeconds.value % 60
  return `${minutes}:${seconds.toString().padStart(2, '0')}`
})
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
        v-if="isWarningVisible"
        class="fixed inset-0 z-[100] flex items-center justify-center bg-black/50"
      >
        <div class="mx-4 w-full max-w-sm rounded-xl bg-white p-6 shadow-2xl">
          <div class="flex items-center gap-3 text-amber-600">
            <LucideClock class="h-6 w-6" />
            <h3 class="text-lg font-semibold">閒置逾時提醒</h3>
          </div>
          <p class="mt-3 text-sm text-gray-600">
            系統偵測到您已閒置一段時間，將於
            <span class="font-mono font-bold text-red-600">{{ formattedTime }}</span>
            後自動登出並儲存資料。
          </p>
          <div class="mt-5 flex justify-end">
            <button
              class="rounded-lg bg-teal-700 px-4 py-2 text-sm font-medium text-white hover:bg-teal-800 transition-colors"
              @click="resetTimer()"
            >
              繼續使用
            </button>
          </div>
        </div>
      </div>
    </Transition>
  </Teleport>
</template>
