<script setup lang="ts">
import { FORM_ACCESS_PAGES } from '~~/shared/constants/form-access'
import { FORM_STEPS } from '~~/shared/constants/form-steps'
import type { ApplicationWorkflowHistory } from '~~/shared/types/application-workflow'
import { handleCaseClosureLockedError } from '~/utils/apiError'

definePageMeta({ layout: 'admin' })

interface FormBlockState {
  key: string
  section: string
  locked: boolean
}

interface FormBlockAccessPayload {
  activity: {
    id: string
    activityName?: string | null
    organizationName?: string | null
    venueIds?: string[]
    applicationStatus?: string | null
    submittedAt?: string | null
    formLocked: boolean
    canManageFormBlocks: boolean
    canStartRevision: boolean
    managementMessage?: string | null
  }
  blocks: FormBlockState[]
  history: ApplicationWorkflowHistory
}

const route = useRoute()
const notificationStore = useNotificationStore()
const activityId = computed(() => route.params.activityId as string)
const showApprovedReopenWarning = ref(false)
const showReopenModal = ref(false)
const selectedBlocks = ref<string[]>([])
const reopening = ref(false)

const { data: accessPayload, status, error } = useFetch<FormBlockAccessPayload>(
  computed(() => `/api/admin/operations/activities/${activityId.value}/form-blocks`),
)

const activity = computed(() => accessPayload.value?.activity)
const history = computed(() => accessPayload.value?.history)
const blockState = computed(() => new Map(
  (accessPayload.value?.blocks ?? []).map(block => [block.key, block]),
))

const pageRows = computed(() => FORM_ACCESS_PAGES
  .filter((page) => {
    const step = FORM_STEPS.find(item => item.key === page.key)
    if (!step?.conditionFn) return true
    return step.conditionFn({ basicInfo: { venueIds: activity.value?.venueIds ?? [] } })
  })
  .map((page) => {
    const step = FORM_STEPS.find(item => item.key === page.key)
    const blocks = page.blocks
      .map(block => ({ ...block, state: blockState.value.get(block.key) ?? null }))
      .filter(block => block.state)

    return {
      ...page,
      required: step?.required ?? false,
      blocks,
      openCount: blocks.filter(block => !block.state?.locked).length,
    }
  })
  .filter(page => page.blocks.length > 0))

const controllableBlocks = computed(() => pageRows.value.flatMap(page => page.blocks))
const openBlocks = computed(() => controllableBlocks.value.filter(block => !block.state?.locked))
const selectedCount = computed(() => selectedBlocks.value.length)

const backRoute = computed(() => {
  const date = Array.isArray(route.query.date) ? route.query.date[0] : route.query.date
  return typeof date === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(date)
    ? { path: `/admin/operations/${activityId.value}`, query: { date } }
    : { path: `/admin/operations/${activityId.value}` }
})

function openModal() {
  if (!activity.value?.canStartRevision) return
  selectedBlocks.value = openBlocks.value.map(block => block.key)
  showReopenModal.value = true
}

function requestReopen() {
  if (!activity.value?.canStartRevision) return

  if (history.value?.currentStatus === 'approved') {
    showApprovedReopenWarning.value = true
    return
  }

  openModal()
}

function closeApprovedReopenWarning() {
  showApprovedReopenWarning.value = false
}

function confirmApprovedReopen() {
  showApprovedReopenWarning.value = false
  openModal()
}

function closeModal() {
  if (reopening.value) return
  showReopenModal.value = false
  selectedBlocks.value = []
}

function toggleBlock(key: string) {
  selectedBlocks.value = selectedBlocks.value.includes(key)
    ? selectedBlocks.value.filter(item => item !== key)
    : [...selectedBlocks.value, key]
}

function togglePage(keys: string[]) {
  const allSelected = keys.every(key => selectedBlocks.value.includes(key))
  selectedBlocks.value = allSelected
    ? selectedBlocks.value.filter(key => !keys.includes(key))
    : Array.from(new Set([...selectedBlocks.value, ...keys]))
}

async function startRevision() {
  if (!selectedBlocks.value.length || reopening.value) return
  reopening.value = true

  try {
    const payload = await $fetch<FormBlockAccessPayload>(
      `/api/admin/operations/activities/${activityId.value}/form-reopen`,
      {
        method: 'POST',
        body: { blocks: selectedBlocks.value },
      },
    )
    accessPayload.value = payload
    showReopenModal.value = false
    selectedBlocks.value = []
    notificationStore.add(
      'success',
      `${payload.history.currentRevisionLabel}已啟動`,
      '活動單位現在可以重新填寫所選區塊。',
    )
  } catch (reopenError: any) {
    if (handleCaseClosureLockedError(reopenError)) return

    notificationStore.add(
      'error',
      '無法啟動重新填寫',
      reopenError?.data?.message || reopenError?.message || '請稍後再試。',
    )
  } finally {
    reopening.value = false
  }
}

function statusClass(value?: string | null) {
  if (value === 'approved') return 'bg-emerald-50 text-emerald-700 ring-emerald-100'
  if (value === 'draft') return 'bg-orange-50 text-orange-700 ring-orange-100'
  if (value === 'reviewing') return 'bg-amber-50 text-amber-700 ring-amber-100'
  return 'bg-gray-50 text-gray-700 ring-gray-100'
}
</script>

<template>
  <div class="space-y-6">
    <NuxtLink :to="backRoute" class="inline-flex items-center gap-1 text-sm text-gray-500 hover:text-gray-700">
      <LucideArrowLeft class="h-4 w-4" />
      返回活動詳情
    </NuxtLink>

    <div v-if="status === 'pending'" class="flex justify-center py-16">
      <LucideLoader2 class="h-8 w-8 animate-spin text-teal-700" />
    </div>

    <div v-else-if="error" class="rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">
      表單開放資料載入失敗，請稍後再試。
    </div>

    <template v-else-if="activity && history">
      <div class="flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between">
        <div>
          <p class="text-sm font-medium text-teal-700">活動編號 #{{ activity.id }}</p>
          <h1 class="mt-1 text-2xl font-bold text-gray-900">表單開放管理</h1>
          <p class="mt-1 text-sm text-gray-500">
            {{ activity.activityName || '未命名活動' }}・{{ activity.organizationName || '-' }}
          </p>
        </div>
        <button
          type="button"
          class="inline-flex items-center justify-center gap-2 rounded-md bg-teal-700 px-4 py-2.5 text-sm font-semibold text-white transition-colors hover:bg-teal-800 disabled:cursor-not-allowed disabled:bg-gray-300"
          :disabled="!activity.canStartRevision"
          @click="requestReopen"
        >
          <LucideRotateCcw class="h-4 w-4" />
          啟動重新填寫
        </button>
      </div>

      <div class="grid gap-3 sm:grid-cols-3">
        <div class="rounded-lg border border-gray-200 bg-white p-4 shadow-sm">
          <p class="text-xs font-medium text-gray-500">目前狀態</p>
          <span class="mt-2 inline-flex rounded-full px-3 py-1 text-sm font-semibold ring-1" :class="statusClass(history.currentStatus)">
            {{ history.currentStatusLabel }}
          </span>
        </div>
        <div class="rounded-lg border border-gray-200 bg-white p-4 shadow-sm">
          <p class="text-xs font-medium text-gray-500">填寫階段</p>
          <p class="mt-2 text-lg font-semibold text-gray-900">{{ history.currentRevisionLabel }}</p>
        </div>
        <div class="rounded-lg border border-gray-200 bg-white p-4 shadow-sm">
          <p class="text-xs font-medium text-gray-500">目前開放區塊</p>
          <p class="mt-2 text-lg font-semibold text-gray-900">{{ openBlocks.length }} 個</p>
        </div>
      </div>

      <div
        class="rounded-lg border px-4 py-3 text-sm"
        :class="activity.canStartRevision
          ? 'border-blue-200 bg-blue-50 text-blue-800'
          : 'border-amber-200 bg-amber-50 text-amber-800'"
      >
        <div class="flex items-start gap-2">
          <LucideInfo class="mt-0.5 h-4 w-4 shrink-0" />
          <p>{{ activity.managementMessage }}</p>
        </div>
      </div>

      <section v-if="openBlocks.length" class="rounded-xl border border-orange-200 bg-orange-50/60 p-5">
        <h2 class="flex items-center gap-2 font-semibold text-orange-900">
          <LucideLockOpen class="h-4 w-4" />
          本次已開放區塊
        </h2>
        <div class="mt-3 flex flex-wrap gap-2">
          <span
            v-for="block in openBlocks"
            :key="block.key"
            class="rounded-full bg-white px-3 py-1.5 text-xs font-medium text-orange-700 ring-1 ring-orange-200"
          >
            {{ block.label }}
          </span>
        </div>
      </section>

      <section class="space-y-4">
        <div>
          <h2 class="text-lg font-semibold text-gray-900">申請案歷程</h2>
          <p class="mt-1 text-sm text-gray-500">每次開放、送出與核准狀態都會保留紀錄。</p>
        </div>
        <ApplicationHistoryTimeline :history="history" />
      </section>
    </template>

    <Teleport to="body">
      <Transition name="modal-fade">
        <div
          v-if="showApprovedReopenWarning"
          class="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 px-4 py-6"
          role="dialog"
          aria-modal="true"
          aria-labelledby="approved-reopen-warning-title"
          @click.self="closeApprovedReopenWarning"
        >
          <div class="w-full max-w-md overflow-hidden rounded-xl bg-white shadow-2xl">
            <div class="flex items-start gap-3 border-b border-amber-100 bg-amber-50 px-5 py-4">
              <span class="inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-amber-100 text-amber-700">
                <LucideTriangleAlert class="h-5 w-5" />
              </span>
              <div>
                <h2 id="approved-reopen-warning-title" class="font-semibold text-gray-950">此案件已審核通過</h2>
                <p class="mt-1 text-sm leading-6 text-gray-600">
                  啟動重新填寫後將撤銷目前的核准狀態。活動單位完成並重新送出後，案件會回到審核中。
                </p>
              </div>
            </div>
            <div class="flex justify-end gap-2 px-5 py-4">
              <button
                type="button"
                class="rounded-md border border-gray-200 px-4 py-2 text-sm font-medium text-gray-700 hover:bg-gray-50"
                @click="closeApprovedReopenWarning"
              >
                取消
              </button>
              <button
                type="button"
                class="rounded-md bg-amber-600 px-4 py-2 text-sm font-semibold text-white hover:bg-amber-700"
                @click="confirmApprovedReopen"
              >
                繼續發起
              </button>
            </div>
          </div>
        </div>
      </Transition>
    </Teleport>

    <Teleport to="body">
      <Transition name="modal-fade">
        <div
          v-if="showReopenModal"
          class="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 px-4 py-6"
          @click.self="closeModal"
        >
          <div class="flex max-h-[92vh] w-full max-w-4xl flex-col overflow-hidden rounded-xl bg-white shadow-2xl">
            <div class="flex items-start justify-between gap-4 border-b border-gray-100 px-6 py-5">
              <div>
                <h2 class="text-xl font-semibold text-gray-950">啟動重新填寫</h2>
                <p class="mt-1 text-sm text-gray-500">
                  {{ openBlocks.length
                    ? '已帶入目前開放的區塊；確認後會記錄為新一次發起。'
                    : '選擇這次要讓活動單位重新輸入的區塊。' }}
                </p>
              </div>
              <button type="button" class="rounded-md p-2 text-gray-400 hover:bg-gray-100" @click="closeModal">
                <LucideX class="h-5 w-5" />
              </button>
            </div>

            <div class="flex-1 space-y-4 overflow-y-auto bg-gray-50/60 p-6">
              <section
                v-for="(page, pageIndex) in pageRows"
                :key="page.key"
                class="overflow-hidden rounded-lg border border-gray-200 bg-white"
              >
                <button
                  type="button"
                  class="flex w-full items-center justify-between gap-3 border-b border-gray-100 bg-gray-50/70 px-4 py-3 text-left"
                  @click="togglePage(page.blocks.map(block => block.key))"
                >
                  <span class="flex items-center gap-3">
                    <span class="flex h-7 w-7 items-center justify-center rounded-full bg-white text-xs font-semibold text-gray-600 ring-1 ring-gray-200">
                      {{ pageIndex + 1 }}
                    </span>
                    <span class="font-semibold text-gray-900">{{ page.label }}</span>
                  </span>
                  <span class="text-xs font-medium text-teal-700">整頁選取</span>
                </button>

                <label
                  v-for="block in page.blocks"
                  :key="block.key"
                  class="flex cursor-pointer items-start gap-3 border-b border-gray-100 px-4 py-3 last:border-b-0 hover:bg-teal-50/40"
                >
                  <input
                    type="checkbox"
                    class="mt-0.5 rounded border-gray-300 text-teal-600 focus:ring-teal-500"
                    :checked="selectedBlocks.includes(block.key)"
                    @change="toggleBlock(block.key)"
                  >
                  <span>
                    <span class="block text-sm font-medium text-gray-900">{{ block.label }}</span>
                    <span v-if="block.description" class="mt-0.5 block text-xs text-gray-500">{{ block.description }}</span>
                  </span>
                </label>
              </section>
            </div>

            <div class="flex flex-col gap-3 border-t border-gray-100 bg-white px-6 py-4 sm:flex-row sm:items-center sm:justify-between">
              <p class="text-sm text-gray-500">已選擇 {{ selectedCount }} 個區塊</p>
              <div class="flex justify-end gap-2">
                <button type="button" class="rounded-md border border-gray-200 px-4 py-2 text-sm font-medium text-gray-700 hover:bg-gray-50" @click="closeModal">
                  取消
                </button>
                <button
                  type="button"
                  class="inline-flex items-center gap-2 rounded-md bg-teal-700 px-4 py-2 text-sm font-semibold text-white hover:bg-teal-800 disabled:cursor-not-allowed disabled:bg-gray-300"
                  :disabled="selectedCount === 0 || reopening"
                  @click="startRevision"
                >
                  <LucideLoader2 v-if="reopening" class="h-4 w-4 animate-spin" />
                  確認開放
                </button>
              </div>
            </div>
          </div>
        </div>
      </Transition>
    </Teleport>
  </div>
</template>
