<script setup lang="ts">
const route = useRoute()
const { user } = useAuth()
const uiStore = useUiStore()

const applicationId = computed(() => route.params.id as string | undefined)
const isApplyLandingPage = computed(() => route.path.replace(/\/+$/, '') === '/apply')
const showApplicationSidebar = computed(() => !isApplyLandingPage.value)
const editState = useApplicationEditState(applicationId)
const { data: applications } = useApplicantApplications()
const currentApplication = computed(() => {
  const id = applicationId.value
  if (!id) return applications.value?.[0] ?? null

  return applications.value?.find(application => application.id === id) ?? null
})
const navbarOrganizationName = computed(() => {
  const detailName = editState.data.value?.basicInfo?.organizationName?.trim()
  if (detailName) return detailName

  const summaryName = currentApplication.value?.basicInfo?.organizationName?.trim()
  return summaryName || user.value?.name?.trim() || ''
})
const currentSection = computed(() => route.path.split('/').filter(Boolean).at(-1) ?? null)
const sectionLocked = computed(() => editState.isSectionLocked(currentSection.value))

function blockReadonlyInteraction(event: Event) {
  if (!sectionLocked.value) return

  const target = event.target as HTMLElement | null
  if (!target) return

  if (event.type === 'dragover' || event.type === 'drop') {
    event.preventDefault()
    event.stopPropagation()
    return
  }

  if (target.closest('[data-readonly-allowed], a')) return

  const writeTarget = target.closest(
    'input:not([type="hidden"]), select, textarea, button, [role="button"], [data-readonly-block]',
  )

  if (!writeTarget) return

  event.preventDefault()
  event.stopPropagation()
  if ('stopImmediatePropagation' in event) {
    event.stopImmediatePropagation()
  }
}
</script>

<template>
  <div class="min-h-screen bg-gray-50">
    <!-- Top Header -->
    <header class="sticky top-0 z-40 border-b border-gray-200 bg-white shadow-sm">
      <div class="flex h-16 items-center justify-between px-4 lg:px-6">
        <div class="flex items-center gap-3">
          <button
            v-if="showApplicationSidebar"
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
          <span
            v-if="navbarOrganizationName"
            class="max-w-40 truncate text-right text-sm text-gray-600 sm:max-w-xs"
            :title="navbarOrganizationName"
          >
            {{ navbarOrganizationName }}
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
        v-if="showApplicationSidebar"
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
        v-if="showApplicationSidebar && !uiStore.sidebarCollapsed"
        class="fixed inset-0 top-16 z-20 bg-black/50 lg:hidden"
        @click="uiStore.sidebarCollapsed = true"
      />

      <!-- Main Content -->
      <main class="flex-1" :class="{ 'lg:ml-64': showApplicationSidebar }">
        <div
          class="mx-auto p-4 lg:p-8"
          :class="[
            showApplicationSidebar ? 'max-w-4xl' : 'max-w-5xl',
            { 'applicant-readonly': sectionLocked },
          ]"
          @click.capture="blockReadonlyInteraction"
          @input.capture="blockReadonlyInteraction"
          @change.capture="blockReadonlyInteraction"
          @submit.capture="blockReadonlyInteraction"
          @dragover.capture="blockReadonlyInteraction"
          @drop.capture="blockReadonlyInteraction"
        >
          <div
            v-if="sectionLocked"
            class="mb-4 rounded-lg border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-800"
          >
            <div class="flex items-start gap-2">
              <LucideLock class="mt-0.5 h-4 w-4 shrink-0" />
              <p>此頁面目前已鎖定，僅可檢視內容；如需修改，請等待維運人員開放此頁面。</p>
            </div>
          </div>
          <slot />
        </div>
      </main>
    </div>
  </div>
</template>

<style scoped>
:deep(.applicant-readonly input:not([type="hidden"])),
:deep(.applicant-readonly select),
:deep(.applicant-readonly textarea) {
  pointer-events: none;
  background-color: rgb(249 250 251);
  color: rgb(75 85 99);
}

:deep(.applicant-readonly input[type="checkbox"]),
:deep(.applicant-readonly input[type="radio"]) {
  opacity: 0.65;
}

:deep(.applicant-readonly button:not([data-readonly-allowed])),
:deep(.applicant-readonly [role="button"]:not([data-readonly-allowed])) {
  pointer-events: none;
  opacity: 0.55;
}

:deep(.applicant-readonly [data-readonly-block]) {
  pointer-events: none;
  cursor: default;
}

:deep(.applicant-readonly label:has(input:not([type="hidden"]))) {
  pointer-events: none;
  cursor: default;
}

:deep(.applicant-readonly button[type="submit"]) {
  display: none;
}
</style>
