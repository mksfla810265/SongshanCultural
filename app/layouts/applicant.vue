<script setup lang="ts">
const route = useRoute()
const { user } = useAuth()
const uiStore = useUiStore()

const applicationId = computed(() => route.params.id as string | undefined)
</script>

<template>
  <div class="min-h-screen bg-gray-50">
    <!-- Top Header -->
    <header class="sticky top-0 z-40 border-b border-gray-200 bg-white shadow-sm">
      <div class="flex h-16 items-center justify-between px-4 lg:px-6">
        <div class="flex items-center gap-3">
          <button
            class="lg:hidden rounded-md p-2 text-gray-500 hover:bg-gray-100"
            @click="uiStore.sidebarCollapsed = !uiStore.sidebarCollapsed"
          >
            <LucideMenu class="h-5 w-5" />
          </button>
          <NuxtLink to="/apply" class="flex items-center gap-2">
            <LucideBuilding2 class="h-6 w-6 text-teal-700" />
            <span class="text-lg font-semibold text-gray-900 hidden sm:inline">
              松山文創園區場地管理系統
            </span>
          </NuxtLink>
        </div>
        <div class="flex items-center gap-4">
          <span v-if="user" class="text-sm text-gray-600">
            {{ user.name }}
          </span>
          <button
            class="rounded-md px-3 py-1.5 text-sm text-gray-600 hover:bg-gray-100"
            @click="useAuth().logout()"
          >
            登出
          </button>
        </div>
      </div>
    </header>

    <div class="flex">
      <!-- Sidebar - Application Steps -->
      <aside
        class="fixed inset-y-0 left-0 top-16 z-30 w-64 transform border-r border-gray-200 bg-white transition-transform lg:translate-x-0"
        :class="uiStore.sidebarCollapsed ? '-translate-x-full' : 'translate-x-0'"
      >
        <div class="flex h-full flex-col overflow-y-auto p-4">
          <div v-if="applicationId" class="space-y-1">
            <ApplicationStepper :application-id="applicationId" />
          </div>
          <div v-else class="p-4 text-sm text-gray-500">
            請選擇或建立申請案
          </div>
        </div>
      </aside>

      <!-- Backdrop for mobile -->
      <div
        v-if="!uiStore.sidebarCollapsed"
        class="fixed inset-0 top-16 z-20 bg-black/50 lg:hidden"
        @click="uiStore.sidebarCollapsed = true"
      />

      <!-- Main Content -->
      <main class="flex-1 lg:ml-64">
        <div class="mx-auto max-w-4xl p-4 lg:p-8">
          <slot />
        </div>
      </main>
    </div>
  </div>
</template>
