<script setup lang="ts">
import { ACCOUNT_MANAGEMENT_ROLES, type Role } from '~~/shared/constants/roles'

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

const roleLabels: Record<Role, string> = {
  applicant: '申請人',
  admin: '管理員',
  operations_manager: '維運管理人員',
  operations_staff: '維運一般人員',
  venue_manager: '場地管理人員',
  venue_staff: '場地一般人員',
  security_manager: '保全管理人員',
  security_staff: '保全一般人員',
  electrical_manager: '機電管理人員',
  electrical_staff: '機電一般人員',
  business_manager: '業務管理人員',
  business_staff: '業務一般人員',
  case_closure_manager: '結案管理人員',
  case_closure_staff: '結案一般人員',
}

const roleGroups = [
  { label: '系統', roles: ['admin'] as Role[] },
  { label: '維運', roles: ['operations_manager', 'operations_staff'] as Role[] },
  { label: '場地', roles: ['venue_manager', 'venue_staff'] as Role[] },
  { label: '保全', roles: ['security_manager', 'security_staff'] as Role[] },
  { label: '機電', roles: ['electrical_manager', 'electrical_staff'] as Role[] },
  { label: '業務', roles: ['business_manager', 'business_staff'] as Role[] },
  { label: '結案', roles: ['case_closure_manager', 'case_closure_staff'] as Role[] },
]

const managerToStaff: Partial<Record<Role, Role>> = {
  operations_manager: 'operations_staff',
  venue_manager: 'venue_staff',
  security_manager: 'security_staff',
  electrical_manager: 'electrical_staff',
  business_manager: 'business_staff',
  case_closure_manager: 'case_closure_staff',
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
  return staffRole ? roleLabels[staffRole] : ''
}

async function createUser() {
  if (form.roles.length === 0) {
    errorMessage.value = '請至少勾選一種角色'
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
      <p class="mt-1 text-sm text-gray-500">只有管理員可以新增帳號；管理人員已包含該單位一般人員權限。</p>
    </div>

    <form class="rounded-lg border border-gray-200 bg-white p-5" @submit.prevent="createUser">
      <div class="grid gap-4 md:grid-cols-3">
        <label class="space-y-1">
          <span class="text-sm font-medium text-gray-700">姓名</span>
          <input v-model="form.name" required class="w-full rounded-md border border-gray-300 px-3 py-2 text-sm focus:border-teal-500 focus:outline-none focus:ring-1 focus:ring-teal-500" />
        </label>
        <label class="space-y-1">
          <span class="text-sm font-medium text-gray-700">帳號</span>
          <input v-model="form.email" required type="email" class="w-full rounded-md border border-gray-300 px-3 py-2 text-sm focus:border-teal-500 focus:outline-none focus:ring-1 focus:ring-teal-500" />
        </label>
        <label class="space-y-1">
          <span class="text-sm font-medium text-gray-700">密碼</span>
          <input v-model="form.password" required type="password" class="w-full rounded-md border border-gray-300 px-3 py-2 text-sm focus:border-teal-500 focus:outline-none focus:ring-1 focus:ring-teal-500" />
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
              />
              <span>
                <span class="font-medium text-gray-800">{{ roleLabels[role] }}</span>
                <span v-if="managerToStaff[role]" class="block text-xs text-gray-500">包含 {{ coveredStaffLabel(role) }} 權限</span>
                <span v-if="isCoveredByManager(role)" class="block text-xs text-teal-700">已由管理人員角色涵蓋</span>
              </span>
            </label>
          </div>
        </fieldset>
      </div>

      <div class="mt-5 flex items-center gap-3">
        <button type="submit" :disabled="saving" class="inline-flex items-center gap-2 rounded-md bg-teal-700 px-4 py-2 text-sm font-medium text-white hover:bg-teal-800 disabled:opacity-50">
          <LucideUserPlus class="h-4 w-4" />
          新增帳號
        </button>
        <p v-if="errorMessage" class="text-sm text-red-600">{{ errorMessage }}</p>
      </div>
    </form>

    <div class="overflow-hidden rounded-lg border border-gray-200 bg-white">
      <table class="min-w-full divide-y divide-gray-200">
        <thead class="bg-gray-50">
          <tr>
            <th class="px-4 py-3 text-left text-xs font-medium uppercase tracking-wide text-gray-500">姓名</th>
            <th class="px-4 py-3 text-left text-xs font-medium uppercase tracking-wide text-gray-500">帳號</th>
            <th class="px-4 py-3 text-left text-xs font-medium uppercase tracking-wide text-gray-500">角色</th>
            <th class="px-4 py-3 text-left text-xs font-medium uppercase tracking-wide text-gray-500">狀態</th>
          </tr>
        </thead>
        <tbody class="divide-y divide-gray-100">
          <tr v-if="status === 'pending'">
            <td colspan="4" class="px-4 py-6 text-center text-sm text-gray-500">載入中</td>
          </tr>
          <tr v-for="item in staff || []" :key="item.id">
            <td class="px-4 py-3 text-sm font-medium text-gray-900">{{ item.name }}</td>
            <td class="px-4 py-3 text-sm text-gray-600">{{ item.email }}</td>
            <td class="px-4 py-3 text-sm text-gray-600">
              {{ roleList(item).map((role) => roleLabels[role]).join('、') }}
            </td>
            <td class="px-4 py-3 text-sm" :class="item.isActive ? 'text-green-700' : 'text-gray-500'">
              {{ item.isActive ? '啟用' : '停用' }}
            </td>
          </tr>
        </tbody>
      </table>
    </div>
  </div>
</template>
