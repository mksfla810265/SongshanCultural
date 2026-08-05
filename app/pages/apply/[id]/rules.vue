<script setup lang="ts">
import { z } from 'zod'

definePageMeta({ layout: 'applicant' })

const route = useRoute()
const applicationId = route.params.id as string
const notificationStore = useNotificationStore()
const {
  ruleAcknowledgementTitle,
  ruleAcknowledgementMessage,
  setRulesAcknowledgementComplete,
  setRulesAcknowledgementData,
} = useRulesNavigationGuard(applicationId)

const rulesSchema = z.object({
  constructionAcknowledged: z.boolean().refine(val => val === true, { message: ruleAcknowledgementMessage }),
  vehicleAcknowledged: z.boolean().refine(val => val === true, { message: ruleAcknowledgementMessage }),
  electricityAcknowledged: z.boolean().refine(val => val === true, { message: ruleAcknowledgementMessage }),
  wasteAndCleaningAcknowledged: z.boolean().refine(val => val === true, { message: ruleAcknowledgementMessage }),
  fireSafetyAcknowledged: z.boolean().refine(val => val === true, { message: ruleAcknowledgementMessage }),
  paidAdvertisingAcknowledged: z.boolean().refine(val => val === true, { message: ruleAcknowledgementMessage }),
  outdoorAndSpecialInstallationsAcknowledged: z.boolean().refine(val => val === true, { message: ruleAcknowledgementMessage }),
  otherRemindersAcknowledged: z.boolean().refine(val => val === true, { message: ruleAcknowledgementMessage }),
})

type RulesForm = z.infer<typeof rulesSchema>
type RuleField = keyof RulesForm
interface RuleSection {
  key: string
  title: string
  field: RuleField
  items: string[]
}

const defaultRulesValues: RulesForm = {
  constructionAcknowledged: false,
  vehicleAcknowledged: false,
  electricityAcknowledged: false,
  wasteAndCleaningAcknowledged: false,
  fireSafetyAcknowledged: false,
  paidAdvertisingAcknowledged: false,
  outdoorAndSpecialInstallationsAcknowledged: false,
  otherRemindersAcknowledged: false,
}

function getRulesPayload(input: unknown): Partial<RulesForm> {
  const source = (input as any)?.data ?? (input as any)?.rules ?? input

  if (typeof source === 'string') {
    try {
      return JSON.parse(source)
    } catch {
      return {}
    }
  }

  return source && typeof source === 'object' ? source as Partial<RulesForm> : {}
}

function normalizeRules(input: unknown): RulesForm {
  const source = getRulesPayload(input)
  const values = { ...defaultRulesValues }

  for (const key of Object.keys(values) as RuleField[]) {
    values[key] = source[key] === true
  }

  return values
}

const { data: existing } = await useFetch(`/api/applications/${applicationId}/rules`)

const rulesForm = reactive<RulesForm>(normalizeRules(existing.value))
const rulesData = computed<RulesForm>(() => ({ ...rulesForm }))

// Expandable sections
const expandedSections = ref<Record<string, boolean>>({})

function toggleSection(key: string) {
  expandedSections.value[key] = !expandedSections.value[key]
}

// Auto-save
async function saveFn(data: RulesForm) {
  await $fetch(`/api/applications/${applicationId}/auto-save`, {
    method: 'POST',
    body: {
      section: 'rules',
      data,
    },
  })
}

const { isDirty, isSaving, lastSavedAt, saveNow } = useAutoSave({
  data: rulesData,
  saveFn,
})

const { completionPercent } = useFormProgress(
  rulesSchema,
  computed(() => rulesForm as Record<string, unknown>),
)

// Rules content
const ruleSections: RuleSection[] = [
  {
    key: 'construction',
    title: '施工',
    field: 'constructionAcknowledged',
    items: [
      '全區室內外禁止任何形式之明火（含打火機、瓦斯、焊接、噴燈、線香、蠟燭等），禁止吸菸（含電子菸）。',
      '全區建築、設備、管線與結構體，禁止釘、敲、槌、漆、依附、吊掛形式之施工方式。',
      '施工期間工區範圍內，禁止嚼食檳榔、飲用及攜帶含酒精類飲料，且禁止有醉意之人員進行作業。',
      '全區禁止使用泡棉膠、雙面膠、透明膠帶、強力膠等會殘膠或損壞表面之接著方式進行施工作業。',
      '工區範圍人員應佩戴安全帽、穿著工作鞋、扣牢頤帶，且視不同作業類別配戴適當防護用具。',
      '工區範圍應設置警戒標示界線，對留置於現場之機器、工具及材料應有妥善之安全與管理措施。',
    ],
  },
  {
    key: 'vehicle',
    title: '車輛',
    field: 'vehicleAcknowledged',
    items: [
      '入園車輛限 5 噸（含）以下卸貨及工程車輛，依循管理人員（保全）指引，放慢車速並優先禮讓行人通行。',
      '入園車輛須於進場日前三日，提送【卸貨車輛申請表】至營運中心。申請日少於三日、臨時通報車輛須由現場負責人至車道入口哨所登記後方可入園。',
      '入園車輛於每日 06:00-10:00、20:00-24:00 期間可臨停於卸貨動線，停放應依循管理人員（保全）指引調整。',
      '日間臨停區（五號倉庫旁）臨停時間為 30 分鐘，車位額滿時請於菸廠路上排隊等候。',
      '車輛禁止停放於車道上阻礙動線，並應避免超時影響他人權益。若有長時間停放需求，請移至周邊停車場。',
      '入園車輛均須遵守園區規定，經勸導不聽者將列為不歡迎名單，該廠商車輛於三個月內禁止進入園區。',
    ],
  },
  {
    key: 'electricity',
    title: '用電',
    field: 'electricityAcknowledged',
    items: [
      '配電方式應符合職業安全衛生法和電工相關法規，並由具中華民國乙級室內配線技術士以上或甲種電匠之證照專業人員作業。',
      '非經本園區同意不得自行拆裝園區設備線路，違者除將全額扣除保證金外，如有毀損、滅失者，申請單位應負修繕或賠償責任。',
      '申請單位使用本園區場地電力系統，需增設獨立開關和漏電斷路器，如電力系統全天運轉須增設獨立迴路，前開裝置周邊及線路應自行妥善防護，如有毀損、滅失者，申請單位自負修繕或賠償責任。',
      '本園區不可使用發電機。各場地電力規格，請詳閱技術文件。',
    ],
  },
  {
    key: 'wasteAndCleaning',
    title: '垃圾及清潔',
    field: 'wasteAndCleaningAcknowledged',
    items: [
      '申請單位造成之垃圾、施工廢料及包裝材料，含塑膠製品、木製品、保麗龍類及珍珠板、膠帶類、花籃及花架、鐵製品、玻璃瓶、帆布及外燴使用之餐點廚餘等，應由申請單位負責清運，如因廢料逾時留置現場，影響後續申請單位進場作業，本園區得扣除全額保證金。',
      '若欲申請園區垃圾袋，可於技術會議時提出。',
      '垃圾禁止堆放於場地外，並展期間產生之垃圾，禁止丟棄於園區公共垃圾桶。',
      '清洗汙水、油漆顏料、施工產生之廢水禁止傾倒於廁所洗手台，請使用拖布清洗盆，使用完畢應清理攔渣槽。',
    ],
  },
  {
    key: 'fireSafety',
    title: '消防相關',
    field: 'fireSafetyAcknowledged',
    items: [
      '園區之消防栓、機電設備、機房、空調開關前不可遮蔽，對外逃生出口應保留與門相同寬度之逃生通道。',
      '有頂蓋之獨立隔間應自行增設偵煙住警器，並預留隔間面積 2% 的直通透氣孔。',
      '避難方向指示燈、緊急照明燈、滅火器等，應依消防法規於明顯處配置，不足數量應自行增設。',
      '室內空間使用窗簾、布幕、地毯、人工草皮，應依「防焰性能認證實施要點」處理，現場物件均須檢附防焰標章。',
      '如有消防隔離需求應於技術會提出申請，並填寫「消防隔離申請單」，園區同意始得進行，隔離期間應自負防火安全責任。',
    ],
  },
  {
    key: 'paidAdvertising',
    title: '付費廣告刊登',
    field: 'paidAdvertisingAcknowledged',
    items: [
      '付費版位租借需求，請詳閱付費廣告板位示意圖、洽詢業務處同檔期。',
      '除園區既有版位外，園區內禁止於公共區域自設指標，活動如需進行指引或發放宣傳物，可以人力手舉牌方式進行，並僅限與申請場地活動相關之內容。',
      '戶外 Truss、窗框帆布請務必使用透風帆布，可用彈力繩或束線帶捆綁固定，若材質不符現場將不同意進行上刊作業。',
      '木板牆透風帆布應依規範尺寸製作，保留水塔維修門可正常開啟，可用彈力繩或束線捆綁於木板縫隙，禁止於木板鑽孔。',
      '室內廊道掛旗應兩面輸出加上鋁棒橫桿，可用魚線或鐵絲吊掛，並頂住燈軌不垂擺搖晃。',
    ],
  },
  {
    key: 'outdoorAndSpecialInstallations',
    title: '戶外及特殊裝置規範',
    field: 'outdoorAndSpecialInstallationsAcknowledged',
    items: [
      '申請單位如於戶外搭設攤棚、舞台等臨時建物，應依「臺北市展演用臨時性建築物管理辦法」之規定向主管機關提出申請，並繳交相關證明文件予本園區管理單位存查。',
      '申請單位如搭設高度 150 公分以上觀眾席、高度 90 公分以上舞台、高度 200 公分之戶外意象等特殊結構物，需提供國家認可之相關技師簽證或證明文件。',
    ],
  },
  {
    key: 'otherReminders',
    title: '其他提醒事項',
    field: 'otherRemindersAcknowledged',
    items: [
      '申請單位每日使用場地之開關門禁需求以一次為限，權限僅供經本園區同意之「松山文創園區場地使用負責人員申請表」所列之人員。',
      '申請單位進行場地使用規劃，應以租借空間內為主，若有衍伸門口意象、入口主視覺等設計，應事前與園區討論確認可行性。',
      '進行動線規劃陳列，除不可妨礙無障礙通道外，應配置寬度 150 公分以上淨空通道，配線經過人行通道處，須裝設線槽或線板加以固定，如有設置階梯、動線較複雜或有易跌倒受傷之虞者，須進行警示及安全防護措施，實際情況應依照本園區指示進行調整。',
      '申請單位如有違規行為，每單一事件計收懲罰性違約金新臺幣 4,000 元整，並得按事件次數連續計收。',
    ],
  },
]

const allRulesChecked = computed(() =>
  ruleSections.every(section => rulesForm[section.field]),
)

watch(
  allRulesChecked,
  isComplete => setRulesAcknowledgementComplete(isComplete),
  { immediate: true },
)

watch(
  rulesData,
  value => setRulesAcknowledgementData(value),
  { immediate: true, deep: true },
)

// Navigation
async function onSubmit() {
  const formValues = { ...rulesForm }

  if (!allRulesChecked.value) {
    for (const section of ruleSections) {
      if (!rulesForm[section.field]) {
        expandedSections.value[section.key] = true
      }
    }

    await saveFn(formValues)
    notificationStore.add('warning', ruleAcknowledgementTitle, ruleAcknowledgementMessage, 7000)
    return
  }

  await saveFn(formValues)
  await navigateTo(`/apply/${applicationId}/basic-info`)
}
</script>

<template>
  <div class="space-y-6">
    <div class="flex items-center justify-between">
      <div>
        <h1 class="text-2xl font-bold text-gray-900">場地使用注意事項</h1>
        <p class="mt-1 text-sm text-gray-500">請詳閱以下注意事項並逐項確認</p>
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
        v-for="section in ruleSections"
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
              v-if="rulesForm[section.field]"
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
              <ul class="list-disc space-y-2 pl-5 marker:text-teal-500">
                <li
                  v-for="item in section.items"
                  :key="item"
                  class="pl-1 text-sm leading-6 text-neutral-600"
                >
                  <span>{{ item }}</span>
                </li>
              </ul>

              <label class="flex items-center gap-3 cursor-pointer rounded-lg border border-gray-200 bg-gray-50 px-4 py-3">
                <input
                  v-model="rulesForm[section.field]"
                  type="checkbox"
                  class="rounded border-gray-300 text-teal-600 focus:ring-teal-500"
                />
                <span class="text-sm font-medium text-gray-700">我已詳閱並了解上述注意事項</span>
              </label>
            </div>
          </div>
        </div>
      </div>

      <div class="divide-y divide-neutral-100 rounded-xl border border-neutral-200 bg-white px-5 shadow-sm">
        <div class="py-4">
          <p class="text-sm leading-6 text-neutral-700">
              <span class="font-medium text-neutral-800">完整場地規範請詳閱</span>
              <a
                href="https://www.songshanculturalpark.org/gallery/1754016585_b43295c8b2a416df451b.pdf"
                target="_blank"
                rel="noopener noreferrer"
                class="font-medium text-teal-700 underline decoration-teal-200 underline-offset-2 hover:text-teal-900"
              >
                〈松山文創園區場地管理作業要點〉
              </a>
              及
              <a
                href="https://www.songshanculturalpark.org/news/article/65d84620-e958-4d45-bf23-9aa71a2b7f90"
                target="_blank"
                rel="noopener noreferrer"
                class="font-medium text-teal-700 underline decoration-teal-200 underline-offset-2 hover:text-teal-900"
              >
                〈松山文創園區場地使用說明〉
              </a>
              。
          </p>
        </div>
        <div class="py-4">
          <p class="text-sm leading-6 text-neutral-700">
            <span class="font-medium text-neutral-800">各場地平配圖、技術資料請自行</span>
            <a
              href="https://www.songshanculturalpark.org/news/5aa23380-9b06-47ce-bf57-0c61564538c5"
              target="_blank"
              rel="noopener noreferrer"
              class="font-medium text-teal-700 underline decoration-teal-200 underline-offset-2 hover:text-teal-900"
            >
              下載
            </a>
            。
          </p>
        </div>
      </div>

      <!-- Navigation -->
      <div class="flex items-center justify-between border-t border-gray-200 pt-6">
        <NuxtLink
          :to="`/apply`"
          class="rounded-lg border border-gray-300 px-5 py-2.5 text-sm font-medium text-gray-700 hover:bg-gray-50 transition-colors"
        >
          返回主選單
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
