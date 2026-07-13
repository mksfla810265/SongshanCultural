<script setup lang="ts">
import { FORM_ACCESS_PAGES } from '~~/shared/constants/form-access'
import { FORM_STEPS } from '~~/shared/constants/form-steps'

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
    canManageFormBlocks: boolean
    managementMessage?: string | null
  }
  blocks: FormBlockState[]
}

const route = useRoute()
const notificationStore = useNotificationStore()
const activityId = computed(() => route.params.activityId as string)
const pendingBlock = ref<string | null>(null)

const { data: accessPayload, status, error } = useFetch<FormBlockAccessPayload>(
  computed(() => `/api/admin/operations/activities/${activityId.value}/form-blocks`),
)

const activity = computed(() => accessPayload.value?.activity)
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
const openCount = computed(() => controllableBlocks.value.filter(block => !block.state?.locked).length)
const lockedCount = computed(() => controllableBlocks.value.length - openCount.value)

const backRoute = computed(() => {
  const date = Array.isArray(route.query.date) ? route.query.date[0] : route.query.date
  return typeof date === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(date)
    ? { path: `/admin/operations/${activityId.value}`, query: { date } }
    : { path: `/admin/operations/${activityId.value}` }
})

async function setBlockLocked(block: FormBlockState) {
  if (!activity.value?.canManageFormBlocks || pendingBlock.value) return

  const nextLocked = !block.locked
  pendingBlock.value = block.key

  try {
    const payload = await $fetch<FormBlockAccessPayload>(
      `/api/admin/operations/activities/${activityId.value}/form-blocks/${encodeURIComponent(block.key)}`,
      {
        method: 'PATCH',
        body: { locked: nextLocked },
      },
    )
    accessPayload.value = payload
    notificationStore.add(
      'success',
      nextLocked ? '區塊已鎖定' : '區塊已開放',
      nextLocked ? '活動單位已無法修改此區塊。' : '活動單位現在可以修改此區塊。',
    )
  } catch (updateError: any) {
    notificationStore.add(
      'error',
      '狀態更新失敗',
      updateError?.data?.message || updateError?.message || '請稍後再試',
    )
  } finally {
    pendingBlock.value = null
  }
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
      表單開放狀態載入失敗，請稍後重新整理。
    </div>

    <template v-else-if="activity">
      <div class="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
        <div>
          <p class="text-sm font-medium text-teal-700">活動編碼 #{{ activity.id }}</p>
          <h1 class="mt-1 text-2xl font-bold text-gray-900">表單開放管理</h1>
          <p class="mt-1 text-sm text-gray-500">
            {{ activity.activityName || '未命名活動' }} · {{ activity.organizationName || '-' }}
          </p>
        </div>
        <div class="flex gap-2">
          <span class="rounded-full bg-green-50 px-3 py-1.5 text-xs font-semibold text-green-700 ring-1 ring-green-100">
            可編輯 {{ openCount }} 個區塊
          </span>
          <span class="rounded-full bg-gray-100 px-3 py-1.5 text-xs font-semibold text-gray-600 ring-1 ring-gray-200">
            已鎖定 {{ lockedCount }} 個區塊
          </span>
        </div>
      </div>

      <div
        class="rounded-lg border px-4 py-3 text-sm"
        :class="activity.canManageFormBlocks
          ? 'border-blue-200 bg-blue-50 text-blue-800'
          : 'border-amber-200 bg-amber-50 text-amber-800'"
      >
        <div class="flex items-start gap-2">
          <LucideInfo v-if="activity.canManageFormBlocks" class="mt-0.5 h-4 w-4 shrink-0" />
          <LucideTriangleAlert v-else class="mt-0.5 h-4 w-4 shrink-0" />
          <p>
            {{ activity.managementMessage || '可逐一控制頁面內各區塊是否能修改；未開放的內容仍可檢視。' }}
          </p>
        </div>
      </div>

      <div class="space-y-4">
        <section
          v-for="(page, pageIndex) in pageRows"
          :key="page.key"
          class="overflow-hidden rounded-xl border border-gray-200 bg-white shadow-sm"
        >
          <div class="flex flex-col gap-2 border-b border-gray-100 bg-gray-50/70 px-5 py-4 sm:flex-row sm:items-center sm:justify-between">
            <div class="flex items-center gap-3">
              <span class="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-white text-xs font-semibold text-gray-600 ring-1 ring-gray-200">
                {{ pageIndex + 1 }}
              </span>
              <div>
                <div class="flex items-center gap-2">
                  <h2 class="font-semibold text-gray-900">{{ page.label }}</h2>
                  <span v-if="page.required" class="rounded bg-amber-50 px-1.5 py-0.5 text-[11px] font-medium text-amber-700">必填頁</span>
                </div>
                <p class="mt-0.5 text-xs text-gray-400">/apply/{{ activity.id }}/{{ page.key }}</p>
              </div>
            </div>
            <span class="text-xs font-medium text-gray-500">
              {{ page.openCount }} / {{ page.blocks.length }} 個區塊可編輯
            </span>
          </div>

          <div class="divide-y divide-gray-100">
            <div
              v-for="block in page.blocks"
              :key="block.key"
              class="flex flex-col gap-3 px-5 py-4 sm:flex-row sm:items-center sm:justify-between sm:pl-16"
            >
              <div class="min-w-0">
                <h3 class="font-medium text-gray-900">{{ block.label }}</h3>
                <p v-if="block.description" class="mt-1 text-xs text-gray-500">{{ block.description }}</p>
              </div>

              <div v-if="block.state" class="flex shrink-0 items-center justify-between gap-3 sm:justify-end">
                <span
                  class="inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-xs font-semibold"
                  :class="block.state.locked ? 'bg-gray-100 text-gray-600' : 'bg-green-50 text-green-700'"
                >
                  <LucideLock v-if="block.state.locked" class="h-3.5 w-3.5" />
                  <LucideLockOpen v-else class="h-3.5 w-3.5" />
                  {{ block.state.locked ? '已鎖定' : '可編輯' }}
                </span>
                <button
                  type="button"
                  class="inline-flex min-w-24 items-center justify-center gap-1.5 rounded-md border px-3 py-2 text-xs font-semibold transition-colors disabled:cursor-not-allowed disabled:opacity-50"
                  :class="block.state.locked
                    ? 'border-green-200 bg-green-50 text-green-700 hover:bg-green-100'
                    : 'border-gray-200 bg-white text-gray-700 hover:bg-gray-50'"
                  :disabled="!activity.canManageFormBlocks || pendingBlock !== null"
                  @click="setBlockLocked(block.state)"
                >
                  <LucideLoader2 v-if="pendingBlock === block.key" class="h-3.5 w-3.5 animate-spin" />
                  <LucideLockOpen v-else-if="block.state.locked" class="h-3.5 w-3.5" />
                  <LucideLock v-else class="h-3.5 w-3.5" />
                  {{ block.state.locked ? '開放編輯' : '重新鎖定' }}
                </button>
              </div>
            </div>
          </div>
        </section>
      </div>
    </template>
  </div>
</template>
