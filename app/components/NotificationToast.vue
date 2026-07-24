<script setup lang="ts">
const store = useNotificationStore()

const iconMap: Record<string, string> = {
  success: 'check-circle',
  error: 'x-circle',
  warning: 'alert-triangle',
  info: 'info',
}

const colorMap: Record<string, string> = {
  success: 'bg-green-50 border-green-200 text-green-800',
  error: 'bg-red-50 border-red-200 text-red-800',
  warning: 'bg-amber-50 border-amber-200 text-amber-800',
  info: 'bg-blue-50 border-blue-200 text-blue-800',
}
</script>

<template>
  <Teleport to="body">
    <div class="pointer-events-none fixed right-4 top-20 z-[120] flex flex-col gap-2">
      <TransitionGroup
        enter-active-class="transition duration-300 ease-out"
        enter-from-class="translate-x-full opacity-0"
        enter-to-class="translate-x-0 opacity-100"
        leave-active-class="transition duration-200 ease-in"
        leave-from-class="translate-x-0 opacity-100"
        leave-to-class="translate-x-full opacity-0"
      >
        <div
          v-for="notification in store.notifications"
          :key="notification.id"
          class="pointer-events-auto max-h-[70vh] w-96 max-w-[calc(100vw-2rem)] overflow-y-auto rounded-lg border p-4 shadow-lg"
          :class="colorMap[notification.type]"
        >
          <div class="flex items-start gap-3">
            <div class="shrink-0">
              <component
                :is="`Lucide${iconMap[notification.type].split('-').map((s: string) => s[0].toUpperCase() + s.slice(1)).join('')}`"
                class="h-5 w-5"
              />
            </div>
            <div class="flex-1">
              <p class="text-sm font-medium">{{ notification.title }}</p>
              <p v-if="notification.message" class="mt-1 whitespace-pre-line text-xs leading-5 opacity-80">
                {{ notification.message }}
              </p>
            </div>
            <button
              class="shrink-0 opacity-60 hover:opacity-100"
              @click="store.remove(notification.id)"
            >
              <LucideX class="h-4 w-4" />
            </button>
          </div>
        </div>
      </TransitionGroup>
    </div>
  </Teleport>
</template>
