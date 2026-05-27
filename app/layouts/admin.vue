<script setup lang="ts">
const { user } = useAuth()
const { can } = usePermission()
const uiStore = useUiStore()

interface NavItem {
  label: string
  icon: string
  to: string
  resource: string
  children?: NavItem[]
}

const navGroups = computed<NavItem[]>(() => {
  const items: NavItem[] = []

  if (can('read', 'venue-ops')) {
    items.push({
      label: '場務',
      icon: 'clipboard-list',
      to: '/admin/venue-ops',
      resource: 'venue-ops',
      children: [
        { label: '活動單位資料', icon: 'search', to: '/admin/venue-ops', resource: 'venue-ops' },
        { label: '場務排班', icon: 'calendar-days', to: '/admin/venue-ops/schedule', resource: 'venue-ops' },
        { label: '檔期行事曆', icon: 'calendar', to: '/admin/venue-ops/calendar', resource: 'venue-ops' },
      ],
    })
  }

  if (can('read', 'security')) {
    items.push({
      label: '保全',
      icon: 'shield',
      to: '/admin/security',
      resource: 'security',
      children: [
        { label: '點交點回時程表', icon: 'clock', to: '/admin/security/handover-schedule', resource: 'security' },
        { label: '場地使用負責人員', icon: 'users', to: '/admin/security/personnel', resource: 'security' },
      ],
    })
  }

  if (can('read', 'electrical')) {
    items.push({
      label: '機電',
      icon: 'zap',
      to: '/admin/electrical',
      resource: 'electrical',
      children: [
        { label: '機電時程表', icon: 'clock', to: '/admin/electrical/schedule', resource: 'electrical' },
        { label: '空調', icon: 'thermometer', to: '/admin/electrical/air-conditioning', resource: 'electrical' },
        { label: '生態池水位', icon: 'droplets', to: '/admin/electrical/pond', resource: 'electrical' },
        { label: '機電排班', icon: 'calendar-days', to: '/admin/electrical/staff-schedule', resource: 'electrical' },
      ],
    })
  }

  if (can('read', 'business')) {
    items.push({
      label: '業務',
      icon: 'briefcase',
      to: '/admin/business',
      resource: 'business',
      children: [
        { label: '活動單位申請核准', icon: 'clipboard-check', to: '/admin/business/verify', resource: 'business' },
        { label: '場地實際使用時間表', icon: 'clock', to: '/admin/business/usage-times', resource: 'business' },
        { label: '租燈和垃圾清運費用', icon: 'receipt', to: '/admin/business/fees', resource: 'business' },
        { label: '廣告位置', icon: 'megaphone', to: '/admin/business/advertising', resource: 'business' },
      ],
    })
  }

  if (can('read', 'case-closure')) {
    items.push({
      label: '結案',
      icon: 'file-check',
      to: '/admin/case-closure',
      resource: 'case-closure',
    })
  }

  // Shared items
  items.push({
    label: '園區異常回報',
    icon: 'alert-triangle',
    to: '/admin/anomaly',
    resource: 'anomaly',
  })

  if (can('read', 'search')) {
    items.push({
      label: '活動單位資料查詢',
      icon: 'search',
      to: '/admin/search',
      resource: 'search',
    })
  }

  items.push(
    { label: '每日活動', icon: 'list', to: '/admin/daily', resource: 'daily' },
    { label: '人流統計', icon: 'bar-chart-2', to: '/admin/visitor-count', resource: 'visitor-count' },
  )

  return items
})

const expandedGroup = ref<string | null>(null)

function toggleGroup(label: string) {
  expandedGroup.value = expandedGroup.value === label ? null : label
}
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
          <NuxtLink to="/admin" class="flex items-center gap-2">
            <LucideBuilding2 class="h-6 w-6 text-teal-700" />
            <span class="text-lg font-semibold text-gray-900 hidden sm:inline">
              園區管理後臺
            </span>
          </NuxtLink>
        </div>
        <div class="flex items-center gap-4">
          <span v-if="user" class="text-sm text-gray-600">
            {{ user.name }}（{{ user.role }})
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
      <!-- Sidebar -->
      <aside
        class="fixed inset-y-0 left-0 top-16 z-30 w-60 transform border-r border-gray-200 bg-white transition-transform lg:translate-x-0"
        :class="uiStore.sidebarCollapsed ? '-translate-x-full' : 'translate-x-0'"
      >
        <nav class="flex h-full flex-col overflow-y-auto py-4">
          <NuxtLink
            to="/admin"
            class="mx-3 mb-2 flex items-center gap-2 rounded-md px-3 py-2 text-sm font-medium text-gray-700 hover:bg-gray-100"
            active-class="bg-teal-50 text-teal-700"
          >
            <LucideLayoutDashboard class="h-4 w-4" />
            儀表板
          </NuxtLink>

          <div class="mx-3 my-2 border-t border-gray-100" />

          <div v-for="item in navGroups" :key="item.label">
            <!-- Group with children -->
            <template v-if="item.children">
              <button
                class="mx-3 flex w-[calc(100%-24px)] items-center justify-between rounded-md px-3 py-2 text-sm font-medium text-gray-700 hover:bg-gray-100"
                @click="toggleGroup(item.label)"
              >
                <span class="flex items-center gap-2">
                  <component :is="`Lucide${item.icon.split('-').map((s: string) => s[0].toUpperCase() + s.slice(1)).join('')}`" class="h-4 w-4" />
                  {{ item.label }}
                </span>
                <LucideChevronDown
                  class="h-4 w-4 transition-transform"
                  :class="expandedGroup === item.label ? 'rotate-180' : ''"
                />
              </button>
              <div v-show="expandedGroup === item.label" class="ml-6 space-y-0.5">
                <NuxtLink
                  v-for="child in item.children"
                  :key="child.to"
                  :to="child.to"
                  class="mx-3 flex items-center gap-2 rounded-md px-3 py-1.5 text-sm text-gray-600 hover:bg-gray-100"
                  active-class="bg-teal-50 text-teal-700"
                >
                  {{ child.label }}
                </NuxtLink>
              </div>
            </template>

            <!-- Single item -->
            <NuxtLink
              v-else
              :to="item.to"
              class="mx-3 flex items-center gap-2 rounded-md px-3 py-2 text-sm font-medium text-gray-700 hover:bg-gray-100"
              active-class="bg-teal-50 text-teal-700"
            >
              {{ item.label }}
            </NuxtLink>
          </div>
        </nav>
      </aside>

      <!-- Backdrop for mobile -->
      <div
        v-if="!uiStore.sidebarCollapsed"
        class="fixed inset-0 top-16 z-20 bg-black/50 lg:hidden"
        @click="uiStore.sidebarCollapsed = true"
      />

      <!-- Main Content -->
      <main class="flex-1 lg:ml-60">
        <div class="p-4 lg:p-8">
          <slot />
        </div>
      </main>
    </div>
  </div>
</template>
