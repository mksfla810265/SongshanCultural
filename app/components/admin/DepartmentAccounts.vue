<script setup lang="ts">
import {
  DEPARTMENT_LABELS,
  DEPARTMENT_ROLES,
  ROLE_LABELS,
  type DepartmentKey,
  type Role,
} from '~~/shared/constants/roles'

const props = defineProps<{ department: DepartmentKey }>()

interface StaffUser {
  id: string
  name: string
  account: string
  email?: string | null
  role: Role
  isActive: boolean
}

const { data: staff, status, refresh } = useFetch<StaffUser[]>('/api/admin/staff', {
  query: computed(() => ({ department: props.department })),
})

const form = reactive({
  name: '',
  account: '',
  password: '',
  role: DEPARTMENT_ROLES[props.department].staff as Role,
})

const saving = ref(false)
const errorMessage = ref('')

const roleOptions = computed(() => [
  DEPARTMENT_ROLES[props.department].manager,
  DEPARTMENT_ROLES[props.department].staff,
])

watch(
  () => props.department,
  (department) => {
    form.role = DEPARTMENT_ROLES[department].staff
  },
)

async function createUser() {
  saving.value = true
  errorMessage.value = ''

  try {
    await $fetch('/api/admin/staff', {
      method: 'POST',
      body: {
        department: props.department,
        name: form.name,
        account: form.account,
        password: form.password,
        roles: [form.role],
      },
    })
    form.name = ''
    form.account = ''
    form.password = ''
    form.role = DEPARTMENT_ROLES[props.department].staff
    await refresh()
  } catch (error: any) {
    errorMessage.value = error?.data?.message || error?.message || '新增失敗'
  } finally {
    saving.value = false
  }
}
</script>

<template>
  <div class="space-y-6">
    <div>
      <h1 class="text-2xl font-semibold text-gray-900">{{ DEPARTMENT_LABELS[department] }}帳號管理</h1>
    </div>

    <form class="grid gap-4 rounded-lg border border-gray-200 bg-white p-5 md:grid-cols-5" @submit.prevent="createUser">
      <label class="space-y-1">
        <span class="text-sm font-medium text-gray-700">姓名</span>
        <input v-model="form.name" required class="w-full rounded-md border border-gray-300 px-3 py-2 text-sm focus:border-teal-500 focus:outline-none focus:ring-1 focus:ring-teal-500" />
      </label>
      <label class="space-y-1">
        <span class="text-sm font-medium text-gray-700">帳號</span>
        <input v-model="form.account" required type="text" autocomplete="username" maxlength="255" pattern="[A-Za-z0-9]+" title="只能使用英文字母與數字" class="w-full rounded-md border border-gray-300 px-3 py-2 text-sm focus:border-teal-500 focus:outline-none focus:ring-1 focus:ring-teal-500" />
      </label>
      <label class="space-y-1">
        <span class="text-sm font-medium text-gray-700">密碼</span>
        <input v-model="form.password" required type="password" class="w-full rounded-md border border-gray-300 px-3 py-2 text-sm focus:border-teal-500 focus:outline-none focus:ring-1 focus:ring-teal-500" />
      </label>
      <label class="space-y-1">
        <span class="text-sm font-medium text-gray-700">角色</span>
        <select v-model="form.role" class="w-full rounded-md border border-gray-300 px-3 py-2 text-sm focus:border-teal-500 focus:outline-none focus:ring-1 focus:ring-teal-500">
          <option v-for="role in roleOptions" :key="role" :value="role">{{ ROLE_LABELS[role] }}</option>
        </select>
      </label>
      <div class="flex items-end">
        <button type="submit" :disabled="saving" class="inline-flex w-full items-center justify-center gap-2 rounded-md bg-teal-700 px-4 py-2 text-sm font-medium text-white hover:bg-teal-800 disabled:opacity-50">
          <LucideUserPlus class="h-4 w-4" />
          新增
        </button>
      </div>
      <p v-if="errorMessage" class="md:col-span-5 text-sm text-red-600">{{ errorMessage }}</p>
    </form>

    <div class="overflow-hidden rounded-lg border border-gray-200 bg-white">
      <table class="min-w-full divide-y divide-gray-200">
        <thead class="bg-gray-50">
          <tr>
            <th class="px-4 py-3 text-left text-xs font-medium uppercase tracking-wide text-gray-500">姓名</th>
            <th class="px-4 py-3 text-left text-xs font-medium uppercase tracking-wide text-gray-500">帳號</th>
            <th class="px-4 py-3 text-left text-xs font-medium uppercase tracking-wide text-gray-500">角色</th>
          </tr>
        </thead>
        <tbody class="divide-y divide-gray-100">
          <tr v-if="status === 'pending'">
            <td colspan="3" class="px-4 py-6 text-center text-sm text-gray-500">載入中</td>
          </tr>
          <tr v-for="item in staff || []" :key="item.id">
            <td class="px-4 py-3 text-sm font-medium text-gray-900">{{ item.name }}</td>
            <td class="px-4 py-3 text-sm text-gray-600">{{ item.account }}</td>
            <td class="px-4 py-3 text-sm text-gray-600">{{ ROLE_LABELS[item.role] }}</td>
          </tr>
        </tbody>
      </table>
    </div>
  </div>
</template>
