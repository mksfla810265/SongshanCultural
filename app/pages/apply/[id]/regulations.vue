<script setup lang="ts">
import { useForm, useField } from 'vee-validate'
import { toTypedSchema } from '@vee-validate/zod'
import { z } from 'zod'

definePageMeta({ layout: 'applicant' })

const route = useRoute()
const applicationId = route.params.id as string
const notificationStore = useNotificationStore()
const {
  regulationsAcknowledgementTitle,
  regulationsAcknowledgementMessage,
  setRegulationsAcknowledgementComplete,
  setRegulationsAcknowledgementData,
} = useRegulationsNavigationGuard(applicationId)

const regulationsSchema = z.object({
  venueDrawingsAcknowledged: z.boolean().refine(val => val === true, { message: regulationsAcknowledgementMessage }),
  venueItemsAcknowledged: z.boolean().refine(val => val === true, { message: regulationsAcknowledgementMessage }),
  venueSafetyAcknowledged: z.boolean().refine(val => val === true, { message: regulationsAcknowledgementMessage }),
  outdoorRegulationsAcknowledged: z.boolean().refine(val => val === true, { message: regulationsAcknowledgementMessage }),
  venueManagementAcknowledged: z.boolean().refine(val => val === true, { message: regulationsAcknowledgementMessage }),
  adSlotsAcknowledged: z.boolean().refine(val => val === true, { message: regulationsAcknowledgementMessage }),
})

type RegulationsForm = z.infer<typeof regulationsSchema>

const { data: existing } = await useFetch(`/api/applications/${applicationId}/regulations`)

const validationSchema = toTypedSchema(regulationsSchema)

const { handleSubmit, values } = useForm<RegulationsForm>({
  validationSchema,
  initialValues: (existing.value as RegulationsForm) ?? {
    venueDrawingsAcknowledged: false,
    venueItemsAcknowledged: false,
    venueSafetyAcknowledged: false,
    outdoorRegulationsAcknowledged: false,
    venueManagementAcknowledged: false,
    adSlotsAcknowledged: false,
  },
})

const venueDrawingsAcknowledged = useField<boolean>('venueDrawingsAcknowledged')
const venueItemsAcknowledged = useField<boolean>('venueItemsAcknowledged')
const venueSafetyAcknowledged = useField<boolean>('venueSafetyAcknowledged')
const outdoorRegulationsAcknowledged = useField<boolean>('outdoorRegulationsAcknowledged')
const venueManagementAcknowledged = useField<boolean>('venueManagementAcknowledged')
const adSlotsAcknowledged = useField<boolean>('adSlotsAcknowledged')
const regulationsData = computed<RegulationsForm>(() => ({
  venueDrawingsAcknowledged: venueDrawingsAcknowledged.value.value === true,
  venueItemsAcknowledged: venueItemsAcknowledged.value.value === true,
  venueSafetyAcknowledged: venueSafetyAcknowledged.value.value === true,
  outdoorRegulationsAcknowledged: outdoorRegulationsAcknowledged.value.value === true,
  venueManagementAcknowledged: venueManagementAcknowledged.value.value === true,
  adSlotsAcknowledged: adSlotsAcknowledged.value.value === true,
}))

const expandedSections = ref<Record<string, boolean>>({})

function toggleSection(key: string) {
  expandedSections.value[key] = !expandedSections.value[key]
}

// Auto-save
async function saveFn(data: RegulationsForm) {
  await $fetch(`/api/applications/${applicationId}/regulations`, {
    method: 'PUT',
    body: data,
  })
}

const { isDirty, isSaving, lastSavedAt, saveNow } = useAutoSave({
  data: computed(() => values as RegulationsForm),
  saveFn,
})

const { completionPercent } = useFormProgress(
  regulationsSchema,
  computed(() => values as Record<string, unknown>),
)

const regulationSections = [
  {
    key: 'venueDrawings',
    title: '場地圖說',
    field: venueDrawingsAcknowledged,
    items: [
      '各場地平面圖、機電配置圖、消防設備圖等可於園區官網下載',
      '場地實際狀況以現場為準，圖說僅供參考',
      '如需場地尺寸丈量服務，請洽場務人員',
      '場地內柱體、消防設備等不可遮蔽或移動',
    ],
  },
  {
    key: 'venueItems',
    title: '場地內物品',
    field: venueItemsAcknowledged,
    items: [
      '場地內固定設施（如軌道燈、空調出風口等）不得拆除或遮蔽',
      '場地內消防設備（滅火器、偵煙器、廣播喇叭等）不得遮蔽',
      '場地牆面不得使用釘子、螺絲等破壞性固定方式',
      '地板不得使用膠帶、油漆等會造成殘膠或損壞之材料',
      '如造成場地設施損壞，需照價賠償',
    ],
  },
  {
    key: 'venueSafety',
    title: '場地安全規範',
    field: venueSafetyAcknowledged,
    items: [
      '場地容留人數不得超過核定上限',
      '逃生通道及安全門前不得堆放物品',
      '消防設備前方 1.5 公尺內不得放置物品',
      '場地內禁止使用明火（含蠟燭、線香等）',
      '場地內禁止烹飪、使用瓦斯爐具',
      '場地內禁止吸菸',
      '電力使用不得超過申請量，不得私拉電線',
      '活動期間需有專人負責場地安全',
    ],
  },
  {
    key: 'outdoorRegulations',
    title: '戶外裝置規範',
    field: outdoorRegulationsAcknowledged,
    items: [
      '戶外裝置不得影響園區動線及景觀',
      '裝置物需有足夠的固定措施，防止傾倒',
      '帆布材質需為透風帆布',
      '裝置高度超過 2 公尺需提供結構安全證明',
      '颱風警報發布時需配合加固或撤除',
      '不得於草地上使用重型機具或放置重物',
      '戶外用電需使用防水插座及電纜',
    ],
  },
  {
    key: 'venueManagement',
    title: '場地管理規範',
    field: venueManagementAcknowledged,
    items: [
      '進場及撤場時間需嚴格遵守',
      '場地使用期間需維持環境整潔',
      '噪音管制時段（22:00-08:00）不得產生噪音',
      '園區有權於活動期間進行場地巡檢',
      '如有違規事項，園區得要求限期改善',
      '撤場時需恢復場地原狀',
      '場地點回如有異常，需於現場處理完畢',
    ],
  },
  {
    key: 'adSlots',
    title: '付費宣傳版位',
    field: adSlotsAcknowledged,
    items: [
      '付費宣傳版位依園區公告之位置及費用辦理',
      '宣傳素材需經園區審核通過後方可上刊',
      '上刊及下刊時間依合約規定辦理',
      '宣傳素材不得含有違法或不當內容',
      '活動結束後需於約定時間完成下刊',
    ],
  },
]

const allRegulationsChecked = computed(() =>
  regulationSections.every(section => section.field.value.value),
)

watch(
  allRegulationsChecked,
  isComplete => setRegulationsAcknowledgementComplete(isComplete),
  { immediate: true },
)

watch(
  regulationsData,
  value => setRegulationsAcknowledgementData(value),
  { immediate: true, deep: true },
)

function expandIncompleteRegulations() {
  for (const section of regulationSections) {
    if (!section.field.value.value) {
      expandedSections.value[section.key] = true
    }
  }
}

// Navigation
const onSubmit = handleSubmit(async (formValues) => {
  if (!allRegulationsChecked.value) {
    expandIncompleteRegulations()
    await saveFn(regulationsData.value)
    notificationStore.add('warning', regulationsAcknowledgementTitle, regulationsAcknowledgementMessage, 7000)
    return
  }

  await saveFn(formValues)
  navigateTo(`/apply/${applicationId}/basic-info`)
}, async () => {
  expandIncompleteRegulations()
  await saveFn(regulationsData.value)
  notificationStore.add('warning', regulationsAcknowledgementTitle, regulationsAcknowledgementMessage, 7000)
})
</script>

<template>
  <div class="space-y-6">
    <div class="flex items-center justify-between">
      <div>
        <h1 class="text-2xl font-bold text-gray-900">場地相關法規</h1>
        <p class="mt-1 text-sm text-gray-500">請詳閱場地使用相關規則並確認</p>
      </div>
      <div class="flex items-center gap-3">
        <span v-if="isSaving" class="text-xs text-gray-400">儲存中...</span>
        <span v-else-if="lastSavedAt" class="text-xs text-gray-400">已自動儲存</span>
        <button
          type="button"
          class="rounded-lg border border-gray-300 px-4 py-2 text-sm font-medium text-gray-700 hover:bg-gray-50 transition-colors"
          :disabled="isSaving"
          @click="saveNow"
        >
          儲存
        </button>
      </div>
    </div>

    <form @submit.prevent="onSubmit" class="space-y-4">
      <div
        v-for="section in regulationSections"
        :key="section.key"
        class="rounded-xl border border-neutral-200 bg-white shadow-sm"
      >
        <!-- Section header -->
        <button
          type="button"
          class="flex w-full items-center justify-between px-5 py-4 text-left transition-colors hover:bg-neutral-50"
          @click="toggleSection(section.key)"
        >
          <div class="flex items-center gap-3">
            <h3 class="text-base font-semibold text-neutral-800">{{ section.title }}</h3>
            <LucideCheck
              v-if="section.field.value.value"
              class="h-4 w-4 text-green-600"
            />
          </div>
          <LucideChevronDown
            class="size-5 text-neutral-400 transition-transform duration-200"
            :class="{ 'rotate-180': expandedSections[section.key] }"
          />
        </button>

        <!-- Section content -->
        <div
          class="grid transition-all duration-300 ease-in-out"
          :class="expandedSections[section.key] ? 'grid-rows-[1fr] opacity-100' : 'grid-rows-[0fr] opacity-0'"
        >
          <div class="overflow-hidden">
            <div class="space-y-4 border-t border-neutral-100 px-5 pb-5 pt-4">
              <ul class="space-y-2">
                <li
                  v-for="(item, idx) in section.items"
                  :key="idx"
                  class="flex items-start gap-2 text-sm text-gray-600"
                >
                  <LucideCircle class="mt-1.5 h-2 w-2 shrink-0 text-gray-400" />
                  <span>{{ item }}</span>
                </li>
              </ul>

              <label class="flex items-center gap-3 cursor-pointer rounded-lg border border-gray-200 bg-gray-50 px-4 py-3">
                <input
                  v-model="section.field.value.value"
                  type="checkbox"
                  class="rounded border-gray-300 text-teal-600 focus:ring-teal-500"
                />
                <span class="text-sm font-medium text-gray-700">我已詳閱並了解上述規則</span>
              </label>
            </div>
          </div>
        </div>
      </div>

      <!-- Navigation -->
      <div class="flex items-center justify-between border-t border-gray-200 pt-6">
        <NuxtLink
          :to="`/apply/${applicationId}/rules`"
          class="rounded-lg border border-gray-300 px-5 py-2.5 text-sm font-medium text-gray-700 hover:bg-gray-50 transition-colors"
        >
          上一步
        </NuxtLink>
        <button
          type="submit"
          class="rounded-lg bg-teal-700 px-5 py-2.5 text-sm font-medium text-white hover:bg-teal-800 transition-colors"
        >
          下一步
        </button>
      </div>
    </form>
  </div>
</template>
