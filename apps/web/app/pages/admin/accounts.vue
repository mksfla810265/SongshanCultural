<script setup lang="ts">
import { ACCOUNT_MANAGEMENT_ROLES, ROLE_LABELS, type Role } from '#shared/constants/roles'

definePageMeta({
  layout: 'admin',
  middleware: 'role',
  allowedRoles: ['admin'],
})

interface StaffUser {
  id: string
  name: string
  account: string
  email?: string | null
  role: Role
  roles?: Role[]
  isActive: boolean
}

type AccountForm = {
  name: string
  account: string
  password: string
  roles: Role[]
}

const roleGroups = [
  { label: '管理員', roles: ['admin'] as Role[] },
  { label: '維運', roles: ['operations_manager', 'operations_staff'] as Role[] },
  { label: '場務', roles: ['venue_ops'] as Role[] },
  { label: '保全', roles: ['security'] as Role[] },
  { label: '機電', roles: ['electrical'] as Role[] },
  { label: '業務', roles: ['business_staff'] as Role[] },
]

const managerToStaff: Partial<Record<Role, Role>> = {
  operations_manager: 'operations_staff',
}

const { data: staff, status, refresh } = useFetch<StaffUser[]>('/api/admin/staff')

const createForm = reactive<AccountForm>({
  name: '',
  account: '',
  password: '',
  roles: [],
})

const editForm = reactive<Pick<AccountForm, 'roles'>>({
  roles: [],
})

const isCreateOpen = ref(false)
const authStore = useAuthStore()
const { refreshSession } = useAuth()
const resettingUser = ref<StaffUser | null>(null)
const resetPasswordValue = ref('')
const resetError = ref('')
const resetting = ref(false)

function openResetModal(user: StaffUser) {
  resettingUser.value = user
  resetPasswordValue.value = ''
  resetError.value = ''
}

async function resetPassword() {
  if (!resettingUser.value || resetting.value) return
  resetting.value = true
  resetError.value = ''
  try {
    const id = resettingUser.value.id
    await $fetch(`/api/admin/staff/${id}/reset-password`, {
      method: 'POST', body: { password: resetPasswordValue.value },
    })
    resettingUser.value = null
    resetPasswordValue.value = ''
    showToast('success', '密碼已重置，人員登入後須修改密碼。')
    if (id === authStore.userId) await refreshSession()
  } catch (error: any) {
    resetError.value = error?.data?.data?.message ?? error?.data?.message ?? '重置密碼失敗。'
  } finally {
    resetting.value = false
  }
}

const editingUser = ref<StaffUser | null>(null)
const saving = ref(false)
const updatingUserId = ref<string | null>(null)
const errorMessage = ref('')
const toast = ref<{ type: 'success' | 'error', message: string } | null>(null)
let toastTimer: ReturnType<typeof setTimeout> | null = null

function roleList(user: StaffUser): Role[] {
  return user.roles?.length ? user.roles : [user.role]
}

function normalizeRoles(roles: Role[]): Role[] {
  const nextRoles = Array.from(new Set(roles)).filter((role) => ACCOUNT_MANAGEMENT_ROLES.includes(role))

  if (nextRoles.includes('admin')) {
    return [...ACCOUNT_MANAGEMENT_ROLES]
  }

  for (const [manager, staffRole] of Object.entries(managerToStaff)) {
    if (nextRoles.includes(manager as Role) && !nextRoles.includes(staffRole)) {
      nextRoles.push(staffRole)
    }
  }

  return nextRoles
}

function hasRole(roles: Role[], role: Role): boolean {
  return roles.includes(role)
}

function setRoles(target: { roles: Role[] }, roles: Role[]) {
  target.roles = normalizeRoles(roles)
}

function toggleRole(target: { roles: Role[] }, role: Role, checked: boolean) {
  if (checked) {
    setRoles(target, [...target.roles, role])
    return
  }

  setRoles(target, target.roles.filter((item) => item !== role))
}

function isCoveredByManager(roles: Role[], role: Role): boolean {
  return Object.entries(managerToStaff).some(([manager, staffRole]) => staffRole === role && roles.includes(manager as Role))
}

function isRoleLocked(roles: Role[], role: Role): boolean {
  return (role !== 'admin' && roles.includes('admin')) || isCoveredByManager(roles, role)
}

function coveredStaffLabel(role: Role): string {
  const staffRole = managerToStaff[role]
  return staffRole ? ROLE_LABELS[staffRole] : ''
}

function resetCreateForm() {
  createForm.name = ''
  createForm.account = ''
  createForm.password = ''
  createForm.roles = []
  errorMessage.value = ''
}

function openCreateModal() {
  resetCreateForm()
  isCreateOpen.value = true
}

function closeCreateModal() {
  if (saving.value) return
  isCreateOpen.value = false
  resetCreateForm()
}

function openEditModal(user: StaffUser) {
  editingUser.value = user
  editForm.roles = [...roleList(user)]
  errorMessage.value = ''
}

function closeEditModal() {
  if (saving.value) return
  editingUser.value = null
  editForm.roles = []
  errorMessage.value = ''
}

function showToast(type: 'success' | 'error', message: string) {
  toast.value = { type, message }

  if (toastTimer) {
    clearTimeout(toastTimer)
  }

  toastTimer = setTimeout(() => {
    toast.value = null
  }, 3000)
}

function resolveErrorMessage(error: any, fallback: string): string {
  const validationAccount = error?.data?.errors?.account?.[0]
  const message = validationAccount || error?.data?.message || error?.message || fallback

  return String(message).includes('account') && String(message).includes('taken')
    ? '帳號已有人使用'
    : message
}

async function createUser() {
  if (createForm.roles.length === 0) {
    errorMessage.value = '請至少選擇一個權限'
    return
  }

  saving.value = true
  errorMessage.value = ''

  try {
    await $fetch('/api/admin/staff', {
      method: 'POST',
      body: {
        name: createForm.name,
        account: createForm.account,
        password: createForm.password,
        roles: normalizeRoles(createForm.roles),
      },
    })
    await refresh()
    closeCreateModal()
    showToast('success', '設定完成')
  } catch (error: any) {
    const message = resolveErrorMessage(error, '新增帳號失敗')
    errorMessage.value = message
    showToast('error', message)
  } finally {
    saving.value = false
  }
}

async function updateUserRoles() {
  if (!editingUser.value) return

  if (editForm.roles.length === 0) {
    errorMessage.value = '請至少選擇一個權限'
    return
  }

  saving.value = true
  errorMessage.value = ''

  try {
    await $fetch(`/api/admin/staff/${editingUser.value.id}`, {
      method: 'PATCH',
      body: {
        roles: normalizeRoles(editForm.roles),
      },
    })
    await refresh()
    closeEditModal()
    showToast('success', '設定完成')
  } catch (error: any) {
    const message = resolveErrorMessage(error, '更新權限失敗')
    errorMessage.value = message
    showToast('error', message)
  } finally {
    saving.value = false
  }
}

function isSelf(user: StaffUser): boolean {
  return user.id === authStore.userId
}

async function toggleActive(user: StaffUser, checked: boolean) {
  if (isSelf(user)) return

  const previous = user.isActive
  user.isActive = checked
  updatingUserId.value = user.id

  try {
    await $fetch(`/api/admin/staff/${user.id}`, {
      method: 'PATCH',
      body: {
        isActive: checked,
      },
    })
    await refresh()
    showToast('success', '設定完成')
  } catch (error: any) {
    user.isActive = previous
    showToast('error', resolveErrorMessage(error, '更新啟用狀態失敗'))
  } finally {
    updatingUserId.value = null
  }
}
</script>

<template>
  <div class="space-y-6">
    <div>
      <h1 class="text-2xl font-semibold text-gray-900">帳號管理</h1>
      <p class="mt-1 text-sm text-gray-500">管理後臺人員帳號、啟用狀態與權限</p>
    </div>

    <div>
      <div class="flex flex-col gap-3 pb-4 sm:flex-row sm:items-center sm:justify-between">
        <h2 class="font-semibold text-gray-900">帳號列表</h2>
        <button
          type="button"
          class="inline-flex items-center justify-center gap-2 rounded-md bg-teal-700 px-4 py-2 text-sm font-medium text-white hover:bg-teal-800"
          @click="openCreateModal"
        >
          <LucideUserPlus class="h-4 w-4" />
          新增帳號
        </button>
      </div>

      <div v-if="status === 'pending'" class="flex justify-center py-10">
        <LucideLoader2 class="h-7 w-7 animate-spin text-teal-700" />
      </div>

      <div v-else class="divide-y divide-gray-100 border-y border-gray-200 bg-white">
        <div
          v-for="staffUser in staff || []"
          :key="staffUser.id"
          class="grid gap-4 px-5 py-4 lg:grid-cols-[1.1fr_1.4fr_2fr_9rem_7rem] lg:items-center"
        >
          <div>
            <p class="font-medium text-gray-900">{{ staffUser.name }}</p>
            <p class="text-xs text-gray-500">#{{ staffUser.id }}</p>
          </div>
          <p class="text-sm text-gray-600">{{ staffUser.account }}</p>
          <div class="flex flex-wrap gap-1.5">
            <span
              v-for="role in roleList(staffUser)"
              :key="role"
              class="rounded-full bg-gray-100 px-2 py-0.5 text-xs font-medium text-gray-700"
            >
              {{ ROLE_LABELS[role] }}
            </span>
          </div>
          <label
            class="inline-flex w-fit items-center gap-2 text-sm text-gray-700"
            :class="{ 'cursor-not-allowed': isSelf(staffUser) }"
            :title="isSelf(staffUser) ? '無法停用自己的帳號' : undefined"
          >
            <input
              type="checkbox"
              class="peer sr-only"
              :checked="staffUser.isActive"
              :disabled="isSelf(staffUser) || updatingUserId === staffUser.id"
              @change="toggleActive(staffUser, ($event.target as HTMLInputElement).checked)"
            >
            <span class="h-6 w-11 rounded-full bg-gray-200 p-0.5 transition peer-checked:bg-teal-700 peer-disabled:opacity-60">
              <span
                class="block h-5 w-5 rounded-full bg-white shadow transition"
                :class="staffUser.isActive ? 'translate-x-5' : 'translate-x-0'"
              />
            </span>
            <span class="min-w-8">{{ staffUser.isActive ? '啟用' : '停用' }}</span>
          </label>
          <div class="flex w-fit flex-col gap-2">
            <button
              type="button"
              class="inline-flex w-full items-center justify-center gap-2 whitespace-nowrap rounded-md border border-gray-300 px-3 py-2 text-sm font-medium text-gray-700 hover:bg-gray-50"
              @click="openEditModal(staffUser)"
            >
              <LucideShieldCheck class="h-4 w-4" />
              編輯權限
            </button>
            <button
              type="button"
              class="inline-flex w-full items-center justify-center gap-2 whitespace-nowrap rounded-md border border-gray-300 px-3 py-2 text-sm font-medium text-gray-700 hover:bg-gray-50"
              @click="openResetModal(staffUser)"
            >
              <LucideRotateCcw class="h-4 w-4" />
              重置密碼
            </button>
          </div>
        </div>

        <p v-if="!(staff || []).length" class="px-5 py-10 text-center text-sm text-gray-500">
          尚無帳號資料
        </p>
      </div>
    </div>

    <Teleport to="body">
      <div v-if="resettingUser" class="fixed inset-0 z-50 flex items-center justify-center bg-gray-900/40 px-4" role="dialog" aria-modal="true" aria-labelledby="reset-password-title">
        <form class="w-full max-w-md space-y-4 rounded-lg bg-white p-6 shadow-xl" @submit.prevent="resetPassword">
          <h3 id="reset-password-title" class="text-lg font-semibold">重置密碼：{{ resettingUser.name }}</h3>
          <p class="text-sm text-gray-600">設定此帳號的初始密碼。人員登入後必須修改密碼才能繼續使用。</p>
          <label class="block text-sm">初始密碼
            <input v-model="resetPasswordValue" type="password" autocomplete="new-password" required maxlength="128" class="mt-1 w-full rounded border border-gray-300 px-3 py-2">
          </label>
          <p v-if="resetError" role="alert" class="text-sm text-red-600">{{ resetError }}</p>
          <div class="flex justify-end gap-2">
            <button type="button" :disabled="resetting" class="rounded border px-4 py-2" @click="resettingUser = null; resetPasswordValue = ''">取消</button>
            <button :disabled="resetting" class="rounded bg-teal-700 px-4 py-2 text-white disabled:opacity-50">{{ resetting ? '重置中…' : '確認重置' }}</button>
          </div>
        </form>
      </div>
      <Transition name="modal-fade">
        <div
          v-if="isCreateOpen"
          class="fixed inset-0 z-40 flex items-center justify-center bg-gray-900/40 px-4 py-6"
          @click.self="closeCreateModal"
        >
        <form class="modal-panel max-h-full w-full max-w-2xl overflow-y-auto rounded-lg bg-white shadow-xl" @submit.prevent="createUser">
          <div class="flex items-center justify-between border-b border-gray-100 px-4 py-3">
            <h3 class="text-lg font-semibold text-gray-900">新增帳號</h3>
            <button type="button" class="rounded-md p-2 text-gray-500 hover:bg-gray-100 hover:text-gray-700" @click="closeCreateModal">
              <LucideX class="h-5 w-5" />
            </button>
          </div>

          <div class="space-y-4 px-4 py-4">
            <div class="grid gap-3 md:grid-cols-3">
              <label class="space-y-1">
                <span class="text-sm font-medium text-gray-700">姓名</span>
                <input v-model="createForm.name" required class="w-full rounded-md border border-gray-300 px-3 py-2 text-sm focus:border-teal-500 focus:outline-none focus:ring-1 focus:ring-teal-500">
              </label>
              <label class="space-y-1">
                <span class="text-sm font-medium text-gray-700">帳號</span>
                <input v-model="createForm.account" required type="text" autocomplete="username" maxlength="255" pattern="[A-Za-z0-9]+" title="只能使用英文字母與數字" class="w-full rounded-md border border-gray-300 px-3 py-2 text-sm focus:border-teal-500 focus:outline-none focus:ring-1 focus:ring-teal-500">
              </label>
              <label class="space-y-1">
                <span class="text-sm font-medium text-gray-700">密碼</span>
                <input v-model="createForm.password" required type="password" class="w-full rounded-md border border-gray-300 px-3 py-2 text-sm focus:border-teal-500 focus:outline-none focus:ring-1 focus:ring-teal-500">
              </label>
            </div>

            <div>
              <p class="mb-2 text-sm font-medium text-gray-700">權限</p>
              <div class="grid gap-x-4 gap-y-2 md:grid-cols-2">
                <template v-for="group in roleGroups" :key="group.label">
                  <label v-for="role in group.roles" :key="role" class="flex min-h-9 items-center gap-2 rounded-md px-2 text-sm hover:bg-gray-50">
                    <input
                      type="checkbox"
                      class="h-4 w-4 rounded border-gray-300 text-teal-700 focus:ring-teal-600"
                      :checked="hasRole(createForm.roles, role)"
                      :disabled="isRoleLocked(createForm.roles, role)"
                      @change="toggleRole(createForm, role, ($event.target as HTMLInputElement).checked)"
                    >
                    <span class="min-w-0">
                      <span class="font-medium text-gray-800">{{ ROLE_LABELS[role] }}</span>
                      <span v-if="managerToStaff[role]" class="block text-xs text-gray-500">包含 {{ coveredStaffLabel(role) }} 權限</span>
                    </span>
                  </label>
                </template>
              </div>
            </div>

            <p v-if="errorMessage" class="rounded-md border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-700">
              {{ errorMessage }}
            </p>
          </div>

          <div class="flex justify-end gap-2 border-t border-gray-100 px-4 py-3">
            <button type="button" class="rounded-md border border-gray-300 px-4 py-2 text-sm font-medium text-gray-700 hover:bg-gray-50" @click="closeCreateModal">
              取消
            </button>
            <button type="submit" :disabled="saving" class="inline-flex items-center gap-2 rounded-md bg-teal-700 px-4 py-2 text-sm font-medium text-white hover:bg-teal-800 disabled:opacity-60">
              <LucideLoader2 v-if="saving" class="h-4 w-4 animate-spin" />
              儲存
            </button>
          </div>
        </form>
        </div>
      </Transition>

      <Transition name="modal-fade">
        <div
          v-if="editingUser"
          class="fixed inset-0 z-40 flex items-center justify-center bg-gray-900/40 px-4 py-6"
          @click.self="closeEditModal"
        >
        <form class="modal-panel max-h-full w-full max-w-2xl overflow-y-auto rounded-lg bg-white shadow-xl" @submit.prevent="updateUserRoles">
          <div class="flex items-center justify-between border-b border-gray-100 px-4 py-3">
            <div>
              <h3 class="text-lg font-semibold text-gray-900">編輯權限</h3>
              <p class="mt-1 text-sm text-gray-500">{{ editingUser.name }} · {{ editingUser.account }}</p>
            </div>
            <button type="button" class="rounded-md p-2 text-gray-500 hover:bg-gray-100 hover:text-gray-700" @click="closeEditModal">
              <LucideX class="h-5 w-5" />
            </button>
          </div>

          <div class="space-y-4 px-4 py-4">
            <div>
              <p class="mb-2 text-sm font-medium text-gray-700">權限</p>
              <div class="grid gap-x-4 gap-y-2 md:grid-cols-2">
                <template v-for="group in roleGroups" :key="group.label">
                  <label v-for="role in group.roles" :key="role" class="flex min-h-9 items-center gap-2 rounded-md px-2 text-sm hover:bg-gray-50">
                    <input
                      type="checkbox"
                      class="h-4 w-4 rounded border-gray-300 text-teal-700 focus:ring-teal-600"
                      :checked="hasRole(editForm.roles, role)"
                      :disabled="isRoleLocked(editForm.roles, role)"
                      @change="toggleRole(editForm, role, ($event.target as HTMLInputElement).checked)"
                    >
                    <span class="min-w-0">
                      <span class="font-medium text-gray-800">{{ ROLE_LABELS[role] }}</span>
                      <span v-if="managerToStaff[role]" class="block text-xs text-gray-500">包含 {{ coveredStaffLabel(role) }} 權限</span>
                    </span>
                  </label>
                </template>
              </div>
            </div>

            <p v-if="errorMessage" class="rounded-md border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-700">
              {{ errorMessage }}
            </p>
          </div>

          <div class="flex justify-end gap-2 border-t border-gray-100 px-4 py-3">
            <button type="button" class="rounded-md border border-gray-300 px-4 py-2 text-sm font-medium text-gray-700 hover:bg-gray-50" @click="closeEditModal">
              取消
            </button>
            <button type="submit" :disabled="saving" class="inline-flex items-center gap-2 rounded-md bg-teal-700 px-4 py-2 text-sm font-medium text-white hover:bg-teal-800 disabled:opacity-60">
              <LucideLoader2 v-if="saving" class="h-4 w-4 animate-spin" />
              儲存
            </button>
          </div>
        </form>
        </div>
      </Transition>

      <div
        v-if="toast"
        class="fixed right-4 top-4 z-50 flex items-center gap-2 rounded-md border px-4 py-3 text-sm font-medium shadow-lg"
        :class="toast.type === 'success' ? 'border-green-200 bg-green-50 text-green-700' : 'border-red-200 bg-red-50 text-red-700'"
      >
        <LucideCheckCircle2 v-if="toast.type === 'success'" class="h-4 w-4" />
        <LucideCircleAlert v-else class="h-4 w-4" />
        {{ toast.message }}
      </div>
    </Teleport>
  </div>
</template>
