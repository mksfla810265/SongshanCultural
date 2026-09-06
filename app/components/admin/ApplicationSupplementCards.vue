<script setup lang="ts">
import dayjs from 'dayjs'
import utc from 'dayjs/plugin/utc'
import {
  DialogClose,
  DialogContent,
  DialogDescription,
  DialogOverlay,
  DialogPortal,
  DialogRoot,
  DialogTitle,
  DialogTrigger,
} from 'radix-vue'
import type { InspectionForm } from '~~/shared/schemas/inspection.schema'
import type { ApplicationSupplement } from '~~/shared/types/application-supplement'

dayjs.extend(utc)

const props = withDefaults(defineProps<ApplicationSupplement & {
  title?: string
  slotTitle?: string
  activityName?: string
}>(), {
  title: '場地檢查與建議事項',
})

const cards = [
  { key: 'inspection', label: '場地檢查', description: '查看申請單位預估的進場、檢查及撤場時間' },
  { key: 'faq', label: '建議事項', description: '查看其他疑問、特殊需求及系統建議' },
] as const

const inspectionGroups: Array<{
  title: string
  fields: Array<{ key: keyof InspectionForm, label: string, text?: boolean }>
}> = [
  {
    title: '進場階段',
    fields: [
      { key: 'venueHandoverTime', label: '場地點交時間' },
      { key: 'outdoorHandoverTime', label: '戶外裝置位置點交時間' },
      { key: 'equipmentPickupTime', label: '領取設備時間' },
      { key: 'powerConnectionTime', label: '接電時間' },
      { key: 'networkConnectionTime', label: '接網路時間' },
      { key: 'adPublishTime', label: '上刊時間' },
      { key: 'adPublishLocation', label: '上刊位置', text: true },
    ],
  },
  {
    title: '活動期間',
    fields: [
      { key: 'safetyInspectionTime', label: '場地安檢時間' },
    ],
  },
  {
    title: '撤場階段',
    fields: [
      { key: 'networkDisconnectTime', label: '斷網路時間' },
      { key: 'powerDisconnectTime', label: '斷電時間' },
      { key: 'adUnpublishTime', label: '下刊時間' },
      { key: 'adUnpublishLocation', label: '下刊位置', text: true },
      { key: 'equipmentReturnTime', label: '歸還設備時間' },
      { key: 'venueReturnTime', label: '場地點回時間' },
    ],
  },
]

const suggestionFields = [
  { key: 'specialRequests', label: '其他疑問或特殊需求' },
  { key: 'systemFeedback', label: '對此系統的建議' },
] as const

function displayText(value?: string | null) {
  return value?.trim() || '未填寫'
}

function displayTime(value?: string | null) {
  if (!value?.trim()) return '未填寫'
  const date = dayjs(value)
  return date.isValid() ? date.utcOffset(8).format('YYYY/MM/DD HH:mm') : '未填寫'
}
</script>

<template>
  <section>
    <div :class="props.slotTitle ? 'grid gap-4 lg:grid-cols-3' : ''">
      <div v-if="props.slotTitle" class="grid grid-rows-[auto_1fr]">
        <h2 class="mb-3 text-base font-semibold text-gray-900">{{ props.slotTitle }}</h2>
        <slot />
      </div>

      <div class="grid grid-rows-[auto_1fr]" :class="props.slotTitle ? 'lg:col-span-2' : ''">
        <h2 class="mb-3 text-base font-semibold text-gray-900">{{ props.title }}</h2>
        <div class="grid gap-4 sm:grid-cols-2" :class="props.slotTitle ? '' : 'lg:grid-cols-3'">
          <slot v-if="!props.slotTitle" />

          <DialogRoot v-for="card in cards" :key="card.key">
            <DialogTrigger as-child>
              <button
                type="button"
                class="rounded-lg border border-gray-200 bg-white p-5 text-left shadow-sm transition-all hover:border-teal-200 hover:shadow-md focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-teal-600"
              >
                <LucideCalendarClock v-if="card.key === 'inspection'" class="h-6 w-6 text-teal-600" />
                <LucideMessageSquare v-else class="h-6 w-6 text-teal-600" />
                <h3 class="mt-3 font-semibold text-gray-900">{{ card.label }}</h3>
                <p class="mt-1 text-sm text-gray-500">{{ card.description }}</p>
              </button>
            </DialogTrigger>

        <DialogPortal>
          <DialogOverlay class="fixed inset-0 z-[100] bg-gray-950/50" />
          <DialogContent
            class="fixed left-1/2 top-1/2 z-[101] flex max-h-[calc(100dvh-2rem)] w-[calc(100%-2rem)] max-w-2xl -translate-x-1/2 -translate-y-1/2 flex-col overflow-hidden rounded-2xl bg-white shadow-2xl focus:outline-none"
          >
            <header class="flex shrink-0 items-start justify-between gap-4 border-b border-gray-100 px-5 py-4 sm:px-6">
              <div class="min-w-0">
                <DialogTitle class="text-lg font-semibold text-gray-900">{{ card.label }}</DialogTitle>
                <DialogDescription class="mt-1 text-sm text-gray-500">
                  {{ props.activityName || '未命名活動' }}・申請單位填寫內容
                </DialogDescription>
              </div>
              <DialogClose as-child>
                <button type="button" class="shrink-0 rounded-lg p-2 text-gray-400 hover:bg-gray-100 hover:text-gray-700" :aria-label="`關閉${card.label}`">
                  <LucideX class="h-5 w-5" />
                </button>
              </DialogClose>
            </header>

            <div class="min-h-0 flex-1 overflow-y-auto p-5 sm:p-6">
              <template v-if="card.key === 'inspection'">
                <p class="mb-5 rounded-lg bg-teal-50 px-4 py-3 text-sm leading-6 text-teal-800">
                  以下為申請單位預估時間，實際時間以技術會議約定為主。
                </p>
                <div class="space-y-6">
                  <section v-for="group in inspectionGroups" :key="group.title">
                    <h3 class="mb-3 text-sm font-semibold text-gray-900">{{ group.title }}</h3>
                    <dl class="grid gap-4 rounded-lg bg-gray-50 p-4 sm:grid-cols-2">
                      <div v-for="field in group.fields" :key="field.key" class="min-w-0">
                        <dt class="text-xs text-gray-500">{{ field.label }}</dt>
                        <dd class="mt-1 whitespace-pre-wrap break-words text-sm font-medium text-gray-700">
                          {{ field.text ? displayText(props.inspection?.[field.key]) : displayTime(props.inspection?.[field.key]) }}
                        </dd>
                      </div>
                    </dl>
                  </section>
                </div>
              </template>

              <dl v-else class="space-y-5">
                <div v-for="field in suggestionFields" :key="field.key">
                  <dt class="mb-2 text-sm font-semibold text-gray-900">{{ field.label }}</dt>
                  <dd class="whitespace-pre-wrap break-words rounded-lg bg-gray-50 p-4 text-sm leading-6 text-gray-700">{{ displayText(props.faq?.[field.key]) }}</dd>
                </div>
              </dl>
            </div>

            <footer class="flex shrink-0 justify-end border-t border-gray-100 px-5 py-3 sm:px-6">
              <DialogClose as-child>
                <button type="button" class="rounded-lg border border-gray-300 px-4 py-2 text-sm font-medium text-gray-700 hover:bg-gray-50">關閉</button>
              </DialogClose>
            </footer>
          </DialogContent>
            </DialogPortal>
          </DialogRoot>
        </div>
      </div>
    </div>
  </section>
</template>
