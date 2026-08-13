<script setup lang="ts">
const lockStore = useCaseClosureLockStore()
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
        v-if="lockStore.visible"
        class="fixed inset-0 z-[200] flex items-center justify-center bg-gray-950/55 px-4 backdrop-blur-sm"
        role="dialog"
        aria-modal="true"
        aria-labelledby="case-closure-lock-title"
      >
        <div class="w-full max-w-md rounded-2xl bg-white p-6 shadow-2xl sm:p-8">
          <div class="mx-auto flex h-14 w-14 items-center justify-center rounded-full bg-amber-100 text-amber-700">
            <LucideLockKeyhole class="h-7 w-7" />
          </div>
          <div class="mt-5 text-center">
            <h2 id="case-closure-lock-title" class="text-xl font-bold text-gray-900">
              案件內容已鎖定
            </h2>
            <p class="mt-3 text-sm leading-6 text-gray-600">
              {{ lockStore.message }}
            </p>
          </div>
          <button
            type="button"
            class="mt-6 w-full rounded-lg bg-teal-700 px-4 py-2.5 text-sm font-medium text-white hover:bg-teal-800"
            @click="lockStore.close"
          >
            我知道了
          </button>
        </div>
      </div>
    </Transition>
  </Teleport>
</template>
