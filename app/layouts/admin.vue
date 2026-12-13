<script setup lang="ts">
import { useElementSize } from '@vueuse/core'
import { ACTIVITY_SEARCH_PATHS } from '~~/shared/constants/activity-search'
import {
  DEPARTMENT_RESOURCES,
  ROLE_LABELS,
  ROLE_DEPARTMENTS,
  isManagerRole,
  type DepartmentKey,
} from '~~/shared/constants/roles'
import type { Resource } from '~~/shared/constants/roles'

const { user, logout } = useAuth()
const { can } = usePermission()
const authStore = useAuthStore()
const uiStore = useUiStore()
const route = useRoute()
const header = ref<HTMLElement | null>(null)
const { height: headerHeight } = useElementSize(header, { width: 0, height: 64 }, { box: 'border-box' })

interface NavItem {
  label: string
  icon: string
  to: string
  resource: Resource
  children?: NavItem[]
}

const userRoles = computed(() => authStore.roles)
const roleLabel = computed(() => userRoles.value.map((role) => ROLE_LABELS[role]).join('、'))
const currentDepartments = computed(() => userRoles.value
  .map((role) => ROLE_DEPARTMENTS[role])
  .filter(Boolean) as DepartmentKey[])
const canManageDepartment = computed(() => userRoles.value.includes('admin') || userRoles.value.some((role) => isManagerRole(role)))

function managementChildren(basePath: string, resource: Resource): NavItem[] {
  if (resource !== 'operations') {
    return []
  }

  const department = (Object.entries(DEPARTMENT_RESOURCES) as [DepartmentKey, Resource][])
    .find(([, departmentResource]) => departmentResource === resource)?.[0]

  if (
    !canManageDepartment.value
    || (!userRoles.value.includes('admin') && (!department || !currentDepartments.value.includes(department)))
  ) {
    return []
  }

  return [
    { label: '活動指派', icon: 'user-check', to: `${basePath}/assignments`, resource },
  ]
}

const navGroups = computed<NavItem[]>(() => {
  const items: NavItem[] = []

  if (can('read', 'operations')) {
    items.push({
      label: '維運',
      icon: 'wrench',
      to: '/admin/operations',
      resource: 'operations',
      children: [
        { label: '活動查詢', icon: 'search', to: ACTIVITY_SEARCH_PATHS.operations, resource: 'operations' },
        { label: '被指派活動', icon: 'layout-dashboard', to: '/admin/operations', resource: 'operations' },
        { label: '結案作業', icon: 'file-check', to: '/admin/operations/case-closure', resource: 'operations' },
        ...managementChildren('/admin/operations', 'operations'),
        ...(can('approve', 'operations') ? [
          { label: '檔案下載', icon: 'download', to: '/admin/operations/file-download', resource: 'operations' as const },
        ] : []),
      ],
    })
  }

  if (can('read', 'venue-ops')) {
    items.push({
      label: '場務',
      icon: 'clipboard-list',
      to: ACTIVITY_SEARCH_PATHS.venueOps,
      resource: 'venue-ops',
      children: [
        { label: '活動查詢', icon: 'search', to: ACTIVITY_SEARCH_PATHS.venueOps, resource: 'venue-ops' },
        { label: '交接事項', icon: 'clipboard-check', to: '/admin/venue-ops/handover-items', resource: 'venue-ops' },
        ...managementChildren('/admin/venue-ops', 'venue-ops'),
      ],
    })
  }

  if (can('read', 'security')) {
    items.push({
      label: '保全',
      icon: 'shield',
      to: '/admin/security/personnel',
      resource: 'security',
      children: [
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
        { label: '場地使用確認', icon: 'calendar-check', to: '/admin/electrical/venue-usage-confirmation', resource: 'electrical' },
        { label: '生態水位池', icon: 'droplets', to: '/admin/electrical/pond', resource: 'electrical' },
        { label: '用電紀錄', icon: 'gauge', to: '/admin/electrical/power-usage', resource: 'electrical' },
        ...managementChildren('/admin/electrical', 'electrical'),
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
        { label: '活動查詢', icon: 'search', to: ACTIVITY_SEARCH_PATHS.business, resource: 'business' },
        { label: '場地實際使用時間表', icon: 'door-open', to: '/admin/business/usage-times', resource: 'business' },
        { label: '場地使用率', icon: 'bar-chart-2', to: '/admin/business/venue-utilization', resource: 'business' },
      ],
    })
  }

  if (userRoles.value.includes('admin')) {
    items.push({
      label: '管理員',
      icon: 'shield-check',
      to: ACTIVITY_SEARCH_PATHS.admin,
      resource: 'admin',
      children: [
        { label: '活動查詢', icon: 'search', to: ACTIVITY_SEARCH_PATHS.admin, resource: 'admin' },
        { label: '帳號管理', icon: 'users', to: '/admin/accounts', resource: 'admin' },
      ],
    })
  }

  if (can('read', 'activity-units')) {
    items.push({
      label: '活動單位申請與查詢',
      icon: 'clipboard-check',
      to: '/admin/business/verify',
      resource: 'activity-units',
    })
  }

  if (can('read', 'visitor-count')) {
    items.push({ label: '人流統計', icon: 'bar-chart-2', to: '/admin/visitor-count', resource: 'visitor-count' })
  }

  return items
})

const expandedGroup = ref<string | null>(null)

function toggleGroup(label: string) {
  expandedGroup.value = expandedGroup.value === label ? null : label
}

function iconComponent(icon: string) {
  return `Lucide${icon.split('-').map((s) => s[0].toUpperCase() + s.slice(1)).join('')}`
}

function normalizedPath(path: string) {
  const cleanPath = path.split('?')[0].split('#')[0]
  return cleanPath.length > 1 ? cleanPath.replace(/\/+$/, '') : cleanPath
}

function pathMatches(targetPath: string) {
  const currentPath = normalizedPath(route.path)
  const target = normalizedPath(targetPath)

  if (target === '/admin') return currentPath === target

  return currentPath === target || currentPath.startsWith(`${target}/`)
}

function isActiveLink(item: NavItem, siblings: NavItem[] = []) {
  if (!pathMatches(item.to)) return false

  const activeSiblings = siblings.filter(sibling => pathMatches(sibling.to))
  const mostSpecificLength = Math.max(item.to.length, ...activeSiblings.map(sibling => sibling.to.length))

  return item.to.length === mostSpecificLength
}

function isActiveGroup(item: NavItem) {
  return Boolean(item.children?.some(child => pathMatches(child.to)))
}

watch(
  () => route.path,
  () => {
    const activeGroup = navGroups.value.find(item => isActiveGroup(item))
    if (activeGroup) {
      expandedGroup.value = activeGroup.label
    }
  },
  { immediate: true },
)
</script>

<template>
  <div class="min-h-screen bg-gray-50">
    <header ref="header" class="sticky top-0 z-40 border-b border-gray-200 bg-white shadow-sm">
      <div class="grid min-h-16 grid-cols-[minmax(0,1fr)_auto] items-center gap-x-3 gap-y-2 px-4 py-3 sm:grid-cols-[auto_minmax(0,1fr)_auto] lg:px-6">
        <div class="flex min-w-0 items-center gap-3">
          <button
            class="rounded-md p-2 text-gray-500 hover:bg-gray-100 lg:hidden"
            @click="uiStore.sidebarCollapsed = !uiStore.sidebarCollapsed"
          >
            <LucideMenu class="h-5 w-5" />
          </button>
          <NuxtLink to="/admin" class="flex min-w-0 items-center gap-2">
            <LucideBuilding2 class="h-6 w-6 shrink-0 text-teal-700" />
            <span class="hidden text-lg font-semibold text-gray-900 sm:inline">松山文創園區場務管理系統</span>
          </NuxtLink>
        </div>
        <div
          v-if="user"
          class="col-span-2 row-start-2 wrap-anywhere sm:col-span-1 sm:col-start-2 sm:row-start-1 sm:text-right"
        >
          <p class="text-sm leading-5 font-medium text-gray-900">
            {{ user.name }}<span class="ml-1 font-normal text-gray-600">( {{ user.account }} )</span>
          </p>
          <p v-if="roleLabel" class="text-xs leading-5 text-gray-600">{{ roleLabel }}</p>
        </div>
        <button
          class="col-start-2 row-start-1 rounded-md px-3 py-1.5 text-sm whitespace-nowrap text-gray-600 hover:bg-gray-100 sm:col-start-3"
          @click="logout"
        >
          登出
        </button>
      </div>
    </header>

    <div class="flex" :style="{ '--admin-header-height': `${headerHeight}px` }">
      <aside
        class="fixed top-(--admin-header-height) bottom-0 left-0 z-30 w-60 transform border-r border-gray-200 bg-white transition-transform lg:translate-x-0"
        :class="uiStore.sidebarCollapsed ? '-translate-x-full' : 'translate-x-0'"
      >
        <nav class="flex h-full flex-col overflow-y-auto py-4">
          <NuxtLink
            to="/admin"
            class="mx-3 mb-2 flex items-center gap-2 rounded-md px-3 py-2 text-sm font-medium text-gray-700 hover:bg-gray-100"
            :class="pathMatches('/admin') ? 'bg-teal-50 text-teal-700' : ''"
          >
            <LucideLayoutDashboard class="h-4 w-4" />
            總覽
          </NuxtLink>

          <div class="mx-3 my-2 border-t border-gray-100" />

          <div v-for="item in navGroups" :key="item.label">
            <template v-if="item.children?.length">
              <button
                class="mx-3 flex w-[calc(100%-24px)] items-center justify-between rounded-md px-3 py-2 text-sm font-medium text-gray-700 hover:bg-gray-100"
                :class="isActiveGroup(item) ? 'bg-teal-50 text-teal-700' : ''"
                @click="toggleGroup(item.label)"
              >
                <span class="flex items-center gap-2">
                  <component :is="iconComponent(item.icon)" class="h-4 w-4" />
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
                  :class="isActiveLink(child, item.children) ? 'bg-teal-50 text-teal-700' : ''"
                >
                  <component :is="iconComponent(child.icon)" class="h-3.5 w-3.5" />
                  {{ child.label }}
                </NuxtLink>
              </div>
            </template>

            <NuxtLink
              v-else
              :to="item.to"
              class="mx-3 flex items-center gap-2 rounded-md px-3 py-2 text-sm font-medium text-gray-700 hover:bg-gray-100"
              :class="isActiveLink(item) ? 'bg-teal-50 text-teal-700' : ''"
            >
              <component :is="iconComponent(item.icon)" class="h-4 w-4" />
              {{ item.label }}
            </NuxtLink>
          </div>
        </nav>
      </aside>

      <div
        v-if="!uiStore.sidebarCollapsed"
        class="fixed inset-x-0 top-(--admin-header-height) bottom-0 z-20 bg-black/50 lg:hidden"
        @click="uiStore.sidebarCollapsed = true"
      />

      <main class="min-w-0 flex-1 lg:ml-60">
        <div class="min-w-0 p-4 lg:p-8">
          <slot />
        </div>
      </main>
    </div>
  </div>
</template>
