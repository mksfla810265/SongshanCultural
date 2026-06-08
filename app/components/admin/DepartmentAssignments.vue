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
  email: string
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
}

const { data: staff } = useFetch<StaffUser[]>('/api/admin/staff', {
  query: computed(() => ({ department: props.department })),
})

const { data: assignments, status, refresh } = useFetch<AssignmentItem[]>('/api/admin/assignments', {
  query: computed(() => ({ department: props.department })),
})

const selectedAssignees = reactive<Record<string, string>>({})
const savingId = ref<string | null>(null)
const errorMessage = ref('')

watch(assignments, (items) => {
  for (const item of items || []) {
    selectedAssignees[item.id] = item.assignment?.assignee.id || ''
  }
}, { immediate: true })

async function saveAssignment(applicationId: string) {
  if (!selectedAssignees[applicationId]) return

  savingId.value = applicationId
  errorMessage.value = ''

  try {
    await $fetch('/api/admin/assignments', {
      method: 'POST',
      body: {
        department: props.department,
        applicationId,
        assigneeId: selectedAssignees[applicationId],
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
      <h1 class="text-2xl font-semibold text-gray-900">{{ DEPARTMENT_LABELS[department] }}活動指派</h1>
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
              <select v-model="selectedAssignees[item.id]" class="w-full rounded-md border border-gray-300 px-3 py-2 text-sm focus:border-teal-500 focus:outline-none focus:ring-1 focus:ring-teal-500">
                <option value="">未指派</option>
                <option v-for="person in staff || []" :key="person.id" :value="person.id">
                  {{ person.name }}（{{ ROLE_LABELS[person.role] }}）
                </option>
              </select>
            </td>
            <td class="px-4 py-3 text-right">
              <button
                :disabled="savingId === item.id || !selectedAssignees[item.id]"
                class="inline-flex items-center gap-2 rounded-md bg-teal-700 px-3 py-2 text-sm font-medium text-white hover:bg-teal-800 disabled:opacity-50"
                @click="saveAssignment(item.id)"
              >
                <LucideUserCheck class="h-4 w-4" />
                儲存
              </button>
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
