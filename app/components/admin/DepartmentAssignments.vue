<script setup lang="ts">
import {
  DEPARTMENT_LABELS,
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
}

interface AssignmentItem {
  id: string
  activityName?: string
  organizationName?: string
  activityStartDate?: string
  activityEndDate?: string
  status: string
  assignment?: {
    assignee: StaffUser
    assignedAt?: string
  } | null
  assignments?: {
    assignee: StaffUser
    assignedAt?: string
  }[]
}

const { data: staff } = useFetch<StaffUser[]>('/api/admin/staff', {
  query: computed(() => ({ department: props.department, includeAdmins: true })),
})

const { data: assignments, status, refresh } = useFetch<AssignmentItem[]>('/api/admin/assignments', {
  query: computed(() => ({ department: props.department })),
})

const selectedAssignees = reactive<Record<string, string>>({})
const savingId = ref<string | null>(null)
const errorMessage = ref('')

watch(assignments, (items) => {
  for (const item of items || []) {
    const assigneeId = item.assignments?.[0]?.assignee.id
      ?? item.assignment?.assignee.id
      ?? ''

    selectedAssignees[item.id] = assigneeId
  }
}, { immediate: true })

async function saveAssignment(applicationId: string) {
  savingId.value = applicationId
  errorMessage.value = ''

  try {
    const assigneeId = selectedAssignees[applicationId] || ''

    await $fetch('/api/admin/assignments', {
      method: 'POST',
      body: {
        department: props.department,
        applicationId,
        assigneeId,
        assigneeIds: assigneeId ? [assigneeId] : [],
      },
    })
    await refresh()
  } catch (error: any) {
    errorMessage.value = error?.data?.message || error?.message || '指派失敗'
  } finally {
    savingId.value = null
  }
}
</script>

<template>
  <div class="space-y-6">
    <div>
      <h1 class="text-2xl font-semibold text-gray-900">活動單位指派</h1>
    </div>

    <p v-if="errorMessage" class="rounded-md border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-700">{{ errorMessage }}</p>

    <div class="overflow-hidden rounded-lg border border-gray-200 bg-white">
      <table class="min-w-full divide-y divide-gray-200">
        <thead class="bg-gray-50">
          <tr>
            <th class="px-4 py-3 text-left text-xs font-medium uppercase tracking-wide text-gray-500">活動</th>
            <th class="px-4 py-3 text-left text-xs font-medium uppercase tracking-wide text-gray-500">單位</th>
            <th class="px-4 py-3 text-left text-xs font-medium uppercase tracking-wide text-gray-500">日期</th>
            <th class="px-4 py-3 text-left text-xs font-medium uppercase tracking-wide text-gray-500">指派人員</th>
            <th class="px-4 py-3 text-right text-xs font-medium uppercase tracking-wide text-gray-500">操作</th>
          </tr>
        </thead>
        <tbody class="divide-y divide-gray-100">
          <tr v-if="status === 'pending'">
            <td colspan="5" class="px-4 py-6 text-center text-sm text-gray-500">載入中</td>
          </tr>
          <tr v-for="item in assignments || []" :key="item.id">
            <td class="px-4 py-3 text-sm font-medium text-gray-900">{{ item.activityName || '未命名活動' }}</td>
            <td class="px-4 py-3 text-sm text-gray-600">{{ item.organizationName || '-' }}</td>
            <td class="px-4 py-3 text-sm text-gray-600">{{ item.activityStartDate || '-' }} ~ {{ item.activityEndDate || '-' }}</td>
            <td class="px-4 py-3">
              <div class="grid gap-2 sm:grid-cols-2">
                <label
                  v-for="person in staff || []"
                  :key="person.id"
                  class="flex items-center gap-2 rounded-md border border-gray-200 px-3 py-2 text-sm text-gray-700"
                  :class="selectedAssignees[item.id] === person.id ? 'border-teal-500 bg-teal-50 text-teal-800' : ''"
                >
                  <input
                    v-model="selectedAssignees[item.id]"
                    type="radio"
                    :name="`assignee-${item.id}`"
                    :value="person.id"
                    class="h-4 w-4 border-gray-300 text-teal-700 focus:ring-teal-500"
                  >
                  <span>{{ person.name }}（{{ ROLE_LABELS[person.role] }}）</span>
                </label>
              </div>
              <p v-if="!(staff || []).length" class="text-sm text-gray-500">目前沒有可指派人員</p>
            </td>
            <td class="px-4 py-3 text-right">
              <div class="flex flex-col items-end gap-2">
                <NuxtLink
                  :to="`/admin/operations/${item.id}`"
                  class="inline-flex items-center gap-2 rounded-md border border-gray-300 bg-white px-3 py-2 text-sm font-medium text-gray-700 hover:bg-gray-50"
                >
                  <LucideEye class="h-4 w-4" />
                  活動詳情
                </NuxtLink>
                <button
                  :disabled="savingId === item.id"
                  class="inline-flex items-center gap-2 rounded-md bg-teal-700 px-3 py-2 text-sm font-medium text-white hover:bg-teal-800 disabled:opacity-50"
                  @click="saveAssignment(item.id)"
                >
                  <LucideUserCheck class="h-4 w-4" />
                  儲存
                </button>
              </div>
            </td>
          </tr>
          <tr v-if="status !== 'pending' && !(assignments || []).length">
            <td colspan="5" class="px-4 py-6 text-center text-sm text-gray-500">目前沒有可指派活動</td>
          </tr>
        </tbody>
      </table>
    </div>
  </div>
</template>
