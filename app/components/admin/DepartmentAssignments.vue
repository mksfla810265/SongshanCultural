<script setup lang="ts">
import { inlineApiErrorMessage } from '~/utils/apiError'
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

const activeAssignment = ref<AssignmentItem | null>(null)
const modalAssigneeId = ref('')
const staffSearch = ref('')
const savingId = ref<string | null>(null)
const errorMessage = ref('')
const modalPanel = ref<HTMLElement | null>(null)

const filteredStaff = computed(() => {
  const keyword = staffSearch.value.trim().toLocaleLowerCase()
  if (!keyword) return staff.value || []

  return (staff.value || []).filter(person =>
    [person.name, person.account, person.email, ROLE_LABELS[person.role]]
      .some(value => value?.toLocaleLowerCase().includes(keyword)),
  )
})

const modalAssignmentChanged = computed(() => {
  if (!activeAssignment.value) return false
  return modalAssigneeId.value !== (assignedPerson(activeAssignment.value)?.id || '')
})

const isRemovingAssignment = computed(() =>
  !!activeAssignment.value
  && !!assignedPerson(activeAssignment.value)
  && modalAssigneeId.value === '',
)

function assignedPerson(item: AssignmentItem) {
  return item.assignments?.[0]?.assignee
    ?? item.assignment?.assignee
    ?? null
}

function openAssignmentModal(item: AssignmentItem) {
  activeAssignment.value = item
  modalAssigneeId.value = assignedPerson(item)?.id || ''
  staffSearch.value = ''
  errorMessage.value = ''

  nextTick(() => modalPanel.value?.focus())
}

function closeAssignmentModal(force = false) {
  if (savingId.value && !force) return

  activeAssignment.value = null
  modalAssigneeId.value = ''
  staffSearch.value = ''
  errorMessage.value = ''
}

function personInitial(person: StaffUser) {
  return person.name.trim().charAt(0) || '?'
}

function prepareUnassign() {
  if (!activeAssignment.value || !assignedPerson(activeAssignment.value)) return

  modalAssigneeId.value = ''
  errorMessage.value = ''
}

function keepCurrentAssignment() {
  if (!activeAssignment.value) return

  modalAssigneeId.value = assignedPerson(activeAssignment.value)?.id || ''
}

async function saveAssignment() {
  const item = activeAssignment.value
  if (!item || !modalAssignmentChanged.value) return

  savingId.value = item.id
  errorMessage.value = ''

  try {
    const assigneeId = modalAssigneeId.value

    await $fetch('/api/admin/assignments', {
      method: 'POST',
      body: {
        department: props.department,
        applicationId: item.id,
        assigneeId,
        assigneeIds: assigneeId ? [assigneeId] : [],
      },
    })
    await refresh()
    closeAssignmentModal(true)
  } catch (error: any) {
    errorMessage.value = inlineApiErrorMessage(error, '指派失敗')
  } finally {
    savingId.value = null
  }
}
</script>

<template>
  <div class="space-y-6">
    <div>
      <h1 class="text-2xl font-semibold text-gray-900">活動單位指派</h1>
      <p class="mt-1 text-sm text-gray-500">查看活動目前的負責人員，並透過指派視窗進行調整。</p>
    </div>

    <div class="overflow-hidden rounded-lg border border-gray-200 bg-white">
      <table class="w-full table-fixed divide-y divide-gray-200">
        <thead class="bg-gray-50">
          <tr>
            <th class="w-[23%] px-2 py-3 text-left text-xs font-medium uppercase tracking-wide text-gray-500 sm:px-4">活動</th>
            <th class="w-[18%] px-2 py-3 text-left text-xs font-medium uppercase tracking-wide text-gray-500 sm:px-4">單位</th>
            <th class="w-[20%] px-2 py-3 text-left text-xs font-medium uppercase tracking-wide text-gray-500 sm:px-4">日期</th>
            <th class="w-[19%] px-2 py-3 text-left text-xs font-medium uppercase tracking-wide text-gray-500 sm:px-4">目前指派</th>
            <th class="w-[112px] px-2 py-3 text-center text-xs font-medium uppercase tracking-wide text-gray-500 sm:w-[128px] sm:px-4 xl:w-[220px] xl:text-right">操作</th>
          </tr>
        </thead>
        <tbody class="divide-y divide-gray-100">
          <tr v-if="status === 'pending'">
            <td colspan="5" class="px-4 py-8 text-center text-sm text-gray-500">
              <span class="inline-flex items-center gap-2">
                <LucideLoader2 class="h-4 w-4 animate-spin" />
                載入中
              </span>
            </td>
          </tr>
          <tr v-for="item in assignments || []" :key="item.id" class="transition-colors hover:bg-gray-50/70">
            <td class="px-2 py-4 align-middle sm:px-4">
              <p class="break-words text-sm font-semibold text-gray-900">{{ item.activityName || '未命名活動' }}</p>
              <p class="mt-1 break-all text-xs text-gray-400">#{{ item.id }}</p>
            </td>
            <td class="break-words px-2 py-4 align-middle text-sm text-gray-600 sm:px-4">{{ item.organizationName || '-' }}</td>
            <td class="px-2 py-4 align-middle text-sm text-gray-600 sm:px-4">
              <div class="space-y-1.5">
                <p class="flex min-w-0 gap-1">
                  <span class="shrink-0 text-xs text-gray-400">起</span>
                  <span class="min-w-0 break-all">{{ item.activityStartDate || '-' }}</span>
                </p>
                <p class="flex min-w-0 gap-1">
                  <span class="shrink-0 text-xs text-gray-400">迄</span>
                  <span class="min-w-0 break-all">{{ item.activityEndDate || '-' }}</span>
                </p>
              </div>
            </td>
            <td class="px-2 py-4 align-middle sm:px-4">
              <div v-if="assignedPerson(item)" class="flex min-w-0 flex-col items-start gap-2 sm:flex-row sm:items-center">
                <span class="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-teal-100 text-sm font-semibold text-teal-800">
                  {{ personInitial(assignedPerson(item)!) }}
                </span>
                <div class="min-w-0">
                  <p class="break-words text-sm font-medium text-gray-800">{{ assignedPerson(item)!.name }}</p>
                  <p class="break-words text-xs text-gray-500">{{ ROLE_LABELS[assignedPerson(item)!.role] }}</p>
                </div>
              </div>
              <span v-else class="inline-flex max-w-full items-center gap-1.5 rounded-full bg-amber-50 px-2.5 py-1 text-xs font-medium text-amber-700 ring-1 ring-inset ring-amber-200">
                <span class="h-1.5 w-1.5 shrink-0 rounded-full bg-amber-500" />
                <span class="break-words">尚未指派</span>
              </span>
            </td>
            <td class="px-2 py-4 align-middle sm:px-4">
              <div class="flex flex-col items-stretch gap-2 xl:flex-row xl:items-center xl:justify-end">
                <NuxtLink
                  :to="`/admin/operations/${item.id}`"
                  class="inline-flex min-w-0 items-center justify-center gap-1.5 whitespace-nowrap rounded-md border border-gray-300 bg-white px-2 py-2 text-sm font-medium text-gray-700 hover:bg-gray-50 sm:px-3"
                >
                  <LucideEye class="h-4 w-4 shrink-0" />
                  活動詳情
                </NuxtLink>
                <button
                  type="button"
                  class="inline-flex min-w-0 items-center justify-center gap-1.5 whitespace-nowrap rounded-md bg-teal-700 px-2 py-2 text-sm font-medium text-white hover:bg-teal-800 sm:px-3"
                  @click="openAssignmentModal(item)"
                >
                  <LucideUserRoundCog class="h-4 w-4 shrink-0" />
                  {{ assignedPerson(item) ? '調整' : '指派' }}
                </button>
              </div>
            </td>
          </tr>
          <tr v-if="status !== 'pending' && !(assignments || []).length">
            <td colspan="5" class="px-4 py-12 text-center">
              <LucideClipboardList class="mx-auto h-10 w-10 text-gray-300" />
              <p class="mt-3 text-sm text-gray-500">目前沒有可指派活動</p>
            </td>
          </tr>
        </tbody>
      </table>
    </div>

    <Teleport to="body">
      <Transition name="modal-fade">
        <div
          v-if="activeAssignment"
          class="fixed inset-0 z-[70] flex items-center justify-center bg-gray-950/60 p-4 sm:p-6"
          role="dialog"
          aria-modal="true"
          aria-labelledby="assignment-modal-title"
          @click.self="closeAssignmentModal()"
          @keydown.esc="closeAssignmentModal()"
        >
          <form
            ref="modalPanel"
            class="modal-panel flex max-h-[calc(100vh-2rem)] w-full max-w-2xl flex-col overflow-hidden rounded-2xl bg-white shadow-2xl ring-1 ring-black/5"
            tabindex="-1"
            @submit.prevent="saveAssignment"
          >
            <div class="flex items-start justify-between gap-4 border-b border-gray-100 px-5 py-4 sm:px-6">
              <div class="flex min-w-0 items-start gap-3">
                <span class="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-teal-50 text-teal-700">
                  <LucideUserRoundCog class="h-5 w-5" />
                </span>
                <div class="min-w-0">
                  <h2 id="assignment-modal-title" class="text-lg font-semibold text-gray-900">
                    指派{{ DEPARTMENT_LABELS[props.department] }}人員
                  </h2>
                  <p class="mt-0.5 truncate text-sm text-gray-500">
                    {{ activeAssignment.activityName || '未命名活動' }}
                  </p>
                </div>
              </div>
              <button
                type="button"
                :disabled="!!savingId"
                class="shrink-0 rounded-lg p-2 text-gray-400 hover:bg-gray-100 hover:text-gray-600 disabled:opacity-50"
                aria-label="關閉指派視窗"
                @click="closeAssignmentModal()"
              >
                <LucideX class="h-5 w-5" />
              </button>
            </div>

            <div class="min-h-0 flex-1 overflow-y-auto px-5 py-5 sm:px-6">
              <div class="grid gap-3 rounded-xl border border-gray-200 bg-gray-50 p-4 text-sm sm:grid-cols-2">
                <div>
                  <p class="text-xs font-medium text-gray-400">活動單位</p>
                  <p class="mt-1 font-medium text-gray-700">{{ activeAssignment.organizationName || '-' }}</p>
                </div>
                <div>
                  <p class="text-xs font-medium text-gray-400">活動日期</p>
                  <p class="mt-1 font-medium text-gray-700">
                    {{ activeAssignment.activityStartDate || '-' }} ～ {{ activeAssignment.activityEndDate || '-' }}
                  </p>
                </div>
              </div>

              <div class="mt-5 flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
                <div>
                  <h3 class="text-sm font-semibold text-gray-900">選擇負責人員</h3>
                  <p class="mt-1 text-xs text-gray-500">每個活動可指派一位主要負責人。</p>
                </div>
                <label class="relative block w-full sm:w-64">
                  <LucideSearch class="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-gray-400" />
                  <input
                    v-model="staffSearch"
                    type="search"
                    class="w-full rounded-lg border border-gray-300 bg-white py-2 pl-9 pr-3 text-sm text-gray-700 outline-none transition focus:border-teal-600 focus:ring-2 focus:ring-teal-100"
                    placeholder="搜尋姓名或帳號"
                  >
                </label>
              </div>

              <div
                v-if="isRemovingAssignment"
                class="mt-4 flex items-start gap-3 rounded-xl border border-red-200 bg-red-50 p-4 text-red-800"
              >
                <LucideTriangleAlert class="mt-0.5 h-5 w-5 shrink-0" />
                <div>
                  <p class="text-sm font-semibold">即將取消目前指派</p>
                  <p class="mt-1 text-xs leading-5 text-red-700">
                    儲存後，此活動將不再顯示於原維運人員的活動清單。
                  </p>
                </div>
              </div>

              <div class="mt-3 grid gap-2 sm:grid-cols-2">
                <label
                  v-for="person in filteredStaff"
                  :key="person.id"
                  class="flex cursor-pointer items-center gap-3 rounded-xl border p-3 transition-colors"
                  :class="modalAssigneeId === person.id
                    ? 'border-teal-500 bg-teal-50 ring-1 ring-teal-200'
                    : 'border-gray-200 hover:border-gray-300 hover:bg-gray-50'"
                >
                  <input
                    v-model="modalAssigneeId"
                    type="radio"
                    name="modal-assignee"
                    :value="person.id"
                    class="h-4 w-4 shrink-0 border-gray-300 text-teal-700 focus:ring-teal-600"
                  >
                  <span
                    class="flex h-9 w-9 shrink-0 items-center justify-center rounded-full text-sm font-semibold"
                    :class="modalAssigneeId === person.id ? 'bg-teal-700 text-white' : 'bg-gray-100 text-gray-600'"
                  >
                    {{ personInitial(person) }}
                  </span>
                  <span class="min-w-0">
                    <span class="block truncate text-sm font-medium text-gray-800">{{ person.name }}</span>
                    <span class="block truncate text-xs text-gray-500">
                      {{ ROLE_LABELS[person.role] }} · {{ person.account }}
                    </span>
                  </span>
                </label>
              </div>

              <div v-if="filteredStaff.length === 0" class="mt-3 rounded-xl border-2 border-dashed border-gray-200 py-8 text-center">
                <LucideUserSearch class="mx-auto h-8 w-8 text-gray-300" />
                <p class="mt-2 text-sm text-gray-500">找不到符合條件的人員</p>
              </div>

              <p v-if="errorMessage" class="mt-4 rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-700">
                {{ errorMessage }}
              </p>
            </div>

            <div class="flex flex-col gap-3 border-t border-gray-100 bg-gray-50 px-5 py-4 sm:flex-row sm:items-center sm:justify-between sm:px-6">
              <div>
                <button
                  v-if="assignedPerson(activeAssignment) && !isRemovingAssignment"
                  type="button"
                  :disabled="!!savingId"
                  class="inline-flex w-full items-center justify-center gap-2 rounded-lg px-3 py-2.5 text-sm font-medium text-red-600 hover:bg-red-50 disabled:opacity-50 sm:w-auto"
                  @click="prepareUnassign"
                >
                  <LucideUserRoundX class="h-4 w-4" />
                  取消指派
                </button>
                <button
                  v-else-if="isRemovingAssignment"
                  type="button"
                  :disabled="!!savingId"
                  class="inline-flex w-full items-center justify-center rounded-lg px-3 py-2.5 text-sm font-medium text-gray-600 hover:bg-gray-100 disabled:opacity-50 sm:w-auto"
                  @click="keepCurrentAssignment"
                >
                  保留目前指派
                </button>
              </div>

              <div class="flex flex-col-reverse gap-2 sm:flex-row">
                <button
                  type="button"
                  :disabled="!!savingId"
                  class="inline-flex items-center justify-center rounded-lg border border-gray-300 bg-white px-4 py-2.5 text-sm font-medium text-gray-700 hover:bg-gray-50 disabled:opacity-50"
                  @click="closeAssignmentModal()"
                >
                  關閉
                </button>
                <button
                  type="submit"
                  :disabled="!modalAssignmentChanged || !!savingId"
                  class="inline-flex min-w-[112px] items-center justify-center gap-2 rounded-lg px-4 py-2.5 text-sm font-semibold text-white disabled:opacity-50"
                  :class="isRemovingAssignment ? 'bg-red-600 hover:bg-red-700' : 'bg-teal-700 hover:bg-teal-800'"
                >
                  <LucideLoader2 v-if="savingId" class="h-4 w-4 animate-spin" />
                  <LucideUserRoundX v-else-if="isRemovingAssignment" class="h-4 w-4" />
                  <LucideUserCheck v-else class="h-4 w-4" />
                  {{ savingId ? '儲存中' : isRemovingAssignment ? '確認取消指派' : '儲存指派' }}
                </button>
              </div>
            </div>
          </form>
        </div>
      </Transition>
    </Teleport>
  </div>
</template>
