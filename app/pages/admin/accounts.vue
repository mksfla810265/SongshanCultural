<script setup lang="ts">
import { ACCOUNT_MANAGEMENT_ROLES, ROLE_LABELS, type Role } from '~~/shared/constants/roles'

definePageMeta({
  layout: 'admin',
  middleware: 'role',
  allowedRoles: ['admin'],
})

interface StaffUser {
  id: string
  name: string
  email: string
  role: Role
  roles?: Role[]
  isActive: boolean
}

const roleGroups = [
  { label: '管理員', roles: ['admin'] as Role[] },
  { label: '維運', roles: ['operations_manager', 'operations_staff'] as Role[] },
  { label: '場務', roles: ['venue_ops'] as Role[] },
  { label: '保全', roles: ['security'] as Role[] },
  { label: '機電', roles: ['electrical'] as Role[] },
  { label: '業務', roles: ['business_manager', 'business_staff'] as Role[] },
]

const managerToStaff: Partial<Record<Role, Role>> = {
  operations_manager: 'operations_staff',
  business_manager: 'business_staff',
}

const { data: staff, status, refresh } = useFetch<StaffUser[]>('/api/admin/staff')

const form = reactive({
  name: '',
  email: '',
  password: '',
  roles: [] as Role[],
})

const saving = ref(false)
const errorMessage = ref('')

function roleList(user: StaffUser): Role[] {
  return user.roles?.length ? user.roles : [user.role]
}

function hasRole(role: Role): boolean {
  return form.roles.includes(role)
}

function setRoles(roles: Role[]) {
  form.roles = Array.from(new Set(roles)).filter((role) => ACCOUNT_MANAGEMENT_ROLES.includes(role))
}

function toggleRole(role: Role, checked: boolean) {
  if (role === 'admin') {
    setRoles(checked ? [...ACCOUNT_MANAGEMENT_ROLES] : form.roles.filter((item) => item !== 'admin'))
    return
  }

  if (checked) {
    const nextRoles = [...form.roles, role]
    const coveredStaffRole = managerToStaff[role]
    if (coveredStaffRole) {
      nextRoles.push(coveredStaffRole)
    }
    setRoles(nextRoles)
    return
  }

  setRoles(form.roles.filter((item) => item !== role))
}

function isCoveredByManager(role: Role): boolean {
  return Object.entries(managerToStaff).some(([manager, staffRole]) => staffRole === role && hasRole(manager as Role))
}

function isRoleLocked(role: Role): boolean {
  return (role !== 'admin' && hasRole('admin')) || isCoveredByManager(role)
}

function coveredStaffLabel(role: Role): string {
  const staffRole = managerToStaff[role]
  return staffRole ? ROLE_LABELS[staffRole] : ''
}

async function createUser() {
  if (form.roles.length === 0) {
    errorMessage.value = '請至少選擇一個權限'
    return
  }

  saving.value = true
  errorMessage.value = ''

  try {
    await $fetch('/api/admin/staff', {
      method: 'POST',
      body: {
        name: form.name,
        email: form.email,
        password: form.password,
        roles: form.roles.filter((role) => ACCOUNT_MANAGEMENT_ROLES.includes(role)),
      },
    })
    form.name = ''
    form.email = ''
    form.password = ''
    form.roles = []
    await refresh()
  } catch (error: any) {
    errorMessage.value = error?.data?.message || error?.message || '新增帳號失敗'
  } finally {
    saving.value = false
  }
}
</script>

<template>
  <div class="space-y-6">
    <div>
      <h1 class="text-2xl font-semibold text-gray-900">帳號管理</h1>
      <p class="mt-1 text-sm text-gray-500">管理後臺人員帳號與權限</p>
    </div>

    <form class="rounded-lg border border-gray-200 bg-white p-5" @submit.prevent="createUser">
      <div class="grid gap-4 md:grid-cols-3">
        <label class="space-y-1">
          <span class="text-sm font-medium text-gray-700">姓名</span>
          <input v-model="form.name" required class="w-full rounded-md border border-gray-300 px-3 py-2 text-sm focus:border-teal-500 focus:outline-none focus:ring-1 focus:ring-teal-500">
        </label>
        <label class="space-y-1">
          <span class="text-sm font-medium text-gray-700">Email</span>
          <input v-model="form.email" required type="email" class="w-full rounded-md border border-gray-300 px-3 py-2 text-sm focus:border-teal-500 focus:outline-none focus:ring-1 focus:ring-teal-500">
        </label>
        <label class="space-y-1">
          <span class="text-sm font-medium text-gray-700">密碼</span>
          <input v-model="form.password" required type="password" class="w-full rounded-md border border-gray-300 px-3 py-2 text-sm focus:border-teal-500 focus:outline-none focus:ring-1 focus:ring-teal-500">
        </label>
      </div>

      <div class="mt-5 grid gap-3 md:grid-cols-2 xl:grid-cols-3">
        <fieldset v-for="group in roleGroups" :key="group.label" class="rounded-md border border-gray-200 p-4">
          <legend class="px-1 text-sm font-medium text-gray-700">{{ group.label }}</legend>
          <div class="space-y-3">
            <label v-for="role in group.roles" :key="role" class="flex items-start gap-3 text-sm">
              <input
                type="checkbox"
                class="mt-0.5 h-4 w-4 rounded border-gray-300 text-teal-700 focus:ring-teal-600"
                :checked="hasRole(role)"
                :disabled="isRoleLocked(role)"
                @change="toggleRole(role, ($event.target as HTMLInputElement).checked)"
              >
              <span>
                <span class="font-medium text-gray-800">{{ ROLE_LABELS[role] }}</span>
                <span v-if="managerToStaff[role]" class="block text-xs text-gray-500">包含 {{ coveredStaffLabel(role) }} 權限</span>
              </span>
            </label>
          </div>
        </fieldset>
      </div>

      <p v-if="errorMessage" class="mt-4 rounded-md border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-700">
        {{ errorMessage }}
      </p>

      <div class="mt-5 flex justify-end">
        <button
          type="submit"
          :disabled="saving"
          class="inline-flex items-center gap-2 rounded-md bg-teal-700 px-4 py-2 text-sm font-medium text-white hover:bg-teal-800 disabled:opacity-60"
        >
          <LucideLoader2 v-if="saving" class="h-4 w-4 animate-spin" />
          新增帳號
        </button>
      </div>
    </form>

    <div class="rounded-lg border border-gray-200 bg-white">
      <div class="border-b border-gray-100 px-5 py-4">
        <h2 class="font-semibold text-gray-900">帳號列表</h2>
      </div>

      <div v-if="status === 'pending'" class="flex justify-center py-10">
        <LucideLoader2 class="h-7 w-7 animate-spin text-teal-700" />
      </div>

      <div v-else class="divide-y divide-gray-100">
        <div v-for="staffUser in staff || []" :key="staffUser.id" class="grid gap-3 px-5 py-4 md:grid-cols-[1fr_1.5fr_2fr_auto] md:items-center">
          <div>
            <p class="font-medium text-gray-900">{{ staffUser.name }}</p>
            <p class="text-xs text-gray-500">#{{ staffUser.id }}</p>
          </div>
          <p class="text-sm text-gray-600">{{ staffUser.email }}</p>
          <div class="flex flex-wrap gap-1.5">
            <span
              v-for="role in roleList(staffUser)"
              :key="role"
              class="rounded-full bg-gray-100 px-2 py-0.5 text-xs font-medium text-gray-700"
            >
              {{ ROLE_LABELS[role] }}
            </span>
          </div>
          <span
            class="w-fit rounded-full px-2 py-0.5 text-xs font-medium"
            :class="staffUser.isActive ? 'bg-green-50 text-green-700' : 'bg-gray-100 text-gray-500'"
          >
            {{ staffUser.isActive ? '啟用' : '停用' }}
          </span>
        </div>

        <p v-if="!(staff || []).length" class="px-5 py-10 text-center text-sm text-gray-500">
          尚無帳號資料
        </p>
      </div>
    </div>
  </div>
</template>
