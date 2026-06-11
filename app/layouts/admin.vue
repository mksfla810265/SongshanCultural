<script setup lang="ts">
import {
  DEPARTMENT_RESOURCES,
  ROLE_LABELS,
  ROLE_DEPARTMENTS,
  isManagerRole,
  type DepartmentKey,
} from '~~/shared/constants/roles'
import type { Resource } from '~~/shared/constants/roles'

const { user } = useAuth()
const { can } = usePermission()
const uiStore = useUiStore()

interface NavItem {
  label: string
  icon: string
  to: string
  resource: Resource
  children?: NavItem[]
}

const userRoles = computed(() => user.value?.roles?.length ? user.value.roles : (user.value?.role ? [user.value.role] : []))
const roleLabel = computed(() => userRoles.value.map((role) => ROLE_LABELS[role]).join('、'))
const currentDepartments = computed(() => userRoles.value
  .map((role) => ROLE_DEPARTMENTS[role])
  .filter(Boolean) as DepartmentKey[])
const canManageDepartment = computed(() => userRoles.value.includes('admin') || userRoles.value.some((role) => isManagerRole(role)))

function managementChildren(basePath: string, resource: Resource): NavItem[] {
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
        { label: '被指派活動', icon: 'layout-dashboard', to: '/admin/operations', resource: 'operations' },
        ...managementChildren('/admin/operations', 'operations'),
      ],
    })
  }

  if (can('read', 'venue-ops')) {
    items.push({
      label: '場地',
      icon: 'clipboard-list',
      to: '/admin/venue-ops',
      resource: 'venue-ops',
      children: [
        { label: '活動查詢', icon: 'search', to: '/admin/venue-ops', resource: 'venue-ops' },
        { label: '場地時程', icon: 'calendar-days', to: '/admin/venue-ops/schedule', resource: 'venue-ops' },
        { label: '行事曆', icon: 'calendar', to: '/admin/venue-ops/calendar', resource: 'venue-ops' },
        ...managementChildren('/admin/venue-ops', 'venue-ops'),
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
        { label: '點交點回時程', icon: 'clock', to: '/admin/security/handover-schedule', resource: 'security' },
        { label: '場地使用負責人員', icon: 'users', to: '/admin/security/personnel', resource: 'security' },
        ...managementChildren('/admin/security', 'security'),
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
        { label: '水池', icon: 'droplets', to: '/admin/electrical/pond', resource: 'electrical' },
        { label: '機電排班', icon: 'calendar-days', to: '/admin/electrical/staff-schedule', resource: 'electrical' },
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
        { label: '活動單位申請', icon: 'clipboard-check', to: '/admin/business/verify', resource: 'business' },
        { label: '場地實際使用時間表', icon: 'clock', to: '/admin/business/usage-times', resource: 'business' },
        { label: '費用', icon: 'receipt', to: '/admin/business/fees', resource: 'business' },
        { label: '廣宣', icon: 'megaphone', to: '/admin/business/advertising', resource: 'business' },
        ...managementChildren('/admin/business', 'business'),
      ],
    })
  }

  if (can('read', 'case-closure')) {
    items.push({
      label: '結案',
      icon: 'file-check',
      to: '/admin/case-closure',
      resource: 'case-closure',
      children: [
        { label: '結案作業', icon: 'file-check', to: '/admin/case-closure', resource: 'case-closure' },
        ...managementChildren('/admin/case-closure', 'case-closure'),
      ],
    })
  }

  if (userRoles.value.includes('admin')) {
    items.push({ label: '帳號管理', icon: 'users', to: '/admin/accounts', resource: 'admin' })
  }

  if (can('read', 'anomaly')) {
    items.push({ label: '異常紀錄', icon: 'alert-triangle', to: '/admin/anomaly', resource: 'anomaly' })
  }

  if (can('read', 'search')) {
    items.push({ label: '活動查詢', icon: 'search', to: '/admin/search', resource: 'search' })
  }

  if (can('read', 'daily')) {
    items.push({ label: '每日活動', icon: 'list', to: '/admin/daily', resource: 'daily' })
  }

  if (can('read', 'visitor-count')) {
    items.push({ label: '人流統計', icon: 'bar-chart-2', to: '/admin/visitor-count', resource: 'visitor-count' })
  }

  return items
})

const expandedGroup = ref<string | null>(currentDepartments.value[0] ?? null)

function toggleGroup(label: string) {
  expandedGroup.value = expandedGroup.value === label ? null : label
}

function iconComponent(icon: string) {
  return `Lucide${icon.split('-').map((s) => s[0].toUpperCase() + s.slice(1)).join('')}`
}
</script>

<template>
  <div class="min-h-screen bg-gray-50">
    <header class="sticky top-0 z-40 border-b border-gray-200 bg-white shadow-sm">
      <div class="flex h-16 items-center justify-between px-4 lg:px-6">
        <div class="flex items-center gap-3">
          <button
            class="rounded-md p-2 text-gray-500 hover:bg-gray-100 lg:hidden"
            @click="uiStore.sidebarCollapsed = !uiStore.sidebarCollapsed"
          >
            <LucideMenu class="h-5 w-5" />
          </button>
          <NuxtLink to="/admin" class="flex items-center gap-2">
            <LucideBuilding2 class="h-6 w-6 text-teal-700" />
            <span class="hidden text-lg font-semibold text-gray-900 sm:inline">松山文創園區場地管理系統</span>
          </NuxtLink>
        </div>
        <div class="flex items-center gap-4">
          <span v-if="user" class="text-sm text-gray-600">
            {{ user.name }}（{{ roleLabel }}）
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
            總覽
          </NuxtLink>

          <div class="mx-3 my-2 border-t border-gray-100" />

          <div v-for="item in navGroups" :key="item.label">
            <template v-if="item.children?.length">
              <button
                class="mx-3 flex w-[calc(100%-24px)] items-center justify-between rounded-md px-3 py-2 text-sm font-medium text-gray-700 hover:bg-gray-100"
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
                  active-class="bg-teal-50 text-teal-700"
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
              active-class="bg-teal-50 text-teal-700"
            >
              <component :is="iconComponent(item.icon)" class="h-4 w-4" />
              {{ item.label }}
            </NuxtLink>
          </div>
        </nav>
      </aside>

      <div
        v-if="!uiStore.sidebarCollapsed"
        class="fixed inset-0 top-16 z-20 bg-black/50 lg:hidden"
        @click="uiStore.sidebarCollapsed = true"
      />

      <main class="flex-1 lg:ml-60">
        <div class="p-4 lg:p-8">
          <slot />
        </div>
      </main>
    </div>
  </div>
</template>
