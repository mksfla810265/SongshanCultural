<script setup lang="ts">
import ActivityTimeSummary from '~/components/admin/ActivityTimeSummary.vue'
import CaseClosureDoorAccessTable from '~/components/admin/CaseClosureDoorAccessTable.vue'
import ChargeTotalsCards from '~/components/admin/ChargeTotalsCards.vue'
import { caseClosureContactLines, caseClosurePersonnel, closureStatusLabels } from '~/utils/caseClosure'
import {
  actorText,
  displayFieldValue,
  formatCaseClosurePrintNumber,
  formatCaseClosurePrintDateTime,
  historyDescription,
  prepareCaseClosureIntro,
  summaryPhotoUrl,
  type PrintableClosureRecord,
} from '~/utils/caseClosurePrint'
import { preparePrintAssets } from '~/utils/printAssets'
import { formatTwd } from '~~/shared/utils/currency'
import { formatPowerSignedAt } from '~~/shared/utils/power-signatures'

const props = defineProps<{ record: PrintableClosureRecord }>()
const printArea = useTemplateRef<HTMLElement>('printArea')

const printSummary = computed(() => props.record.caseSummary ?? [])
const printableSections = computed(() => printSummary.value.filter(section =>
  section.hasData ?? (section.count > 0 || section.items.length > 0),
))
const printCharges = computed(() => printSummary.value.find(section => section.key === 'charges'))
const hasGarbageBagRecords = computed(() => {
  const bags = props.record.garbageBags
  return Boolean(printCharges.value?.count || bags?.purchased || bags?.returned || bags?.used)
})
const printGarbageBagAmount = computed(() => {
  const totals = printCharges.value?.chargeTotals
  return totals ? totals.purchaseAmount - totals.returnAmount : null
})
async function prepare(): Promise<HTMLElement> {
  await nextTick()
  const area = printArea.value
  if (!area) throw new Error('Missing case closure print document')

  await preparePrintAssets(area)
  prepareCaseClosureIntro(area)
  return area
}

defineExpose({ prepare })
</script>

<template>
  <article ref="printArea" id="case-closure-print-area" aria-hidden="true">
    <div data-print-intro-pages />
    <div data-print-intro-source>
      <div data-print-intro-details>
        <header>
          <img
            class="print-header-logo"
            src="/images/songshan-cultural-park-logo.jpg"
            alt="松山文創園區"
            width="600"
            height="247"
            loading="eager"
          >
          <div>
            <h1>活動結案紀錄</h1>
            <p>案件編號：{{ formatCaseClosurePrintNumber(record.activity.id) }}</p>
          </div>
        </header>

        <section class="print-activity-section">
          <h2>活動資訊</h2>
          <dl class="print-grid">
            <div><dt>活動名稱</dt><dd>{{ record.activity.name || '—' }}</dd></div>
            <div><dt>活動單位</dt><dd>{{ record.activity.organizationName || '—' }}</dd></div>
            <div class="print-contact">
              <dt>聯絡人</dt>
              <dd class="min-w-0 break-words">
                <span v-for="contact in caseClosureContactLines(record.activity)" :key="contact" class="block">{{ contact }}</span>
              </dd>
            </div>
            <div v-for="person in caseClosurePersonnel(record)" :key="person.label">
              <dt>{{ person.label }}</dt>
              <dd>{{ person.value }}</dd>
            </div>
            <div><dt>結案狀態</dt><dd>{{ closureStatusLabels[record.closure.status] || record.closure.status }}</dd></div>
          </dl>
        </section>
      </div>
      <div class="print-schedule">
        <ActivityTimeSummary :basic-info="record.activity" inline stack-stages />
      </div>
      <table class="print-table print-signoff-table" aria-label="結案簽核表">
        <thead>
          <tr>
            <th scope="col">維運管理單位</th>
            <th scope="col">業務承辦單位</th>
            <th scope="col">會計</th>
            <th scope="col">決行</th>
          </tr>
        </thead>
        <tbody><tr><td /><td /><td /><td /></tr></tbody>
      </table>
    </div>

    <template v-for="section in printableSections" :key="section.key">
      <section class="print-start-page print-summary-section">
        <h2>{{ section.label }}</h2>
        <ChargeTotalsCards v-if="section.chargeTotals" v-bind="section.chargeTotals" class="print-summary-charges" />

        <dl v-if="section.fields?.length" class="print-summary-fields">
          <div v-for="field in section.fields" :key="field.label">
            <dt>{{ field.label }}</dt>
            <dd>{{ displayFieldValue(field.value) }}</dd>
          </div>
        </dl>

        <CaseClosureDoorAccessTable
          v-if="section.key === 'doorAccess' && section.items[0]?.doorAccess"
          :items="section.items"
          :application-periods="record.activity.venueApplicationDates"
          print
        />
        <table v-else-if="section.key === 'meetings' && section.items.length" class="print-table print-meeting-table">
          <thead>
            <tr><th>場次</th><th>會議時間</th><th>建立人員</th><th>簽署狀態</th><th>會議紀錄</th></tr>
          </thead>
          <tbody>
            <tr v-for="item in section.items" :key="item.id">
              <td>{{ item.title }}</td>
              <td>{{ formatCaseClosurePrintDateTime(item.occurredAt) }}</td>
              <td>{{ item.fields.find(field => field.label === '建立人員')?.value || '—' }}</td>
              <td>{{ item.status }}</td>
              <td>{{ item.fields.find(field => field.label === '已簽署技術會議紀錄')?.value || '—' }}</td>
            </tr>
          </tbody>
        </table>

        <template v-else>
          <article
            v-for="item in section.items"
            :key="item.id"
            class="print-summary-item"
            :class="{ 'print-summary-item-with-photos': item.photoFileIds?.length }"
          >
            <h3>{{ item.title }} <span>{{ item.status }}</span></h3>
            <p v-if="section.key !== 'handover' && item.occurredAt" class="print-summary-meta">
              <time :datetime="item.occurredAt">{{ formatCaseClosurePrintDateTime(item.occurredAt) }}</time>
            </p>
            <dl v-if="item.fields.length" class="print-summary-fields">
              <div v-for="field in item.fields" :key="field.label">
                <dt>{{ field.label }}</dt>
                <dd>{{ displayFieldValue(field.value) }}</dd>
              </div>
            </dl>

            <div
              v-if="item.signature || item.signatures?.length"
              class="print-summary-signatures"
              :class="{
                'print-summary-power-signature': section.key === 'power',
                'print-summary-power-signature-group': section.key === 'power' && item.signatures?.length,
              }"
            >
              <div
                v-for="signature in item.signatures ?? [{ label: '', signature: item.signature, savedAt: item.signatureSavedAt ?? null }]"
                :key="signature.label"
              >
                <p v-if="signature.label" class="print-summary-meta">{{ signature.label }}</p>
                <template v-if="signature.signature">
                  <div class="print-summary-signature-image">
                    <img
                      :src="signature.signature"
                      :alt="`${item.title}的${signature.label}簽名`"
                      data-print-signature
                      :data-print-rotate-portrait="section.key === 'power' ? '' : null"
                      class="block h-full w-full object-contain"
                    >
                  </div>
                  <p v-if="signature.savedAt !== undefined" class="print-summary-meta">
                    簽名儲存時間
                    <time v-if="signature.savedAt" :datetime="signature.savedAt">{{ section.key === 'power' ? formatPowerSignedAt(signature.savedAt) : formatCaseClosurePrintDateTime(signature.savedAt) }}</time>
                    <span v-else>未記錄</span>
                  </p>
                </template>
                <p v-else class="print-summary-meta">尚未簽名</p>
              </div>
            </div>

            <div v-if="item.photoFileIds?.length" class="print-summary-photos">
              <h4>{{ section.key === 'safety' ? '檢查照片' : '異常照片' }}</h4>
              <div class="print-summary-photo-grid">
                <template v-for="(fileId, index) in item.photoFileIds" :key="fileId">
                  <p v-if="item.missingPhotoFileIds?.includes(fileId)" class="print-summary-meta">照片 {{ index + 1 }} 已清除</p>
                  <img v-else :src="summaryPhotoUrl(fileId)" :alt="`${item.title}照片 ${index + 1}`" loading="eager">
                </template>
              </div>
            </div>
          </article>
        </template>

      </section>
    </template>

    <section v-if="hasGarbageBagRecords" class="print-start-page print-garbage-section">
      <h2>垃圾袋使用數量</h2>
      <table class="print-table print-garbage-table">
        <thead>
          <tr>
            <th>購買</th><th>退回</th><th>實際使用</th>
            <th>{{ printGarbageBagAmount !== null && printGarbageBagAmount < 0 ? '應退金額' : '應付金額' }}</th>
          </tr>
        </thead>
        <tbody>
          <tr>
            <td>{{ record.garbageBags.purchased }}</td>
            <td>{{ record.garbageBags.returned }}</td>
            <td>{{ record.garbageBags.used }}</td>
            <td>{{ printGarbageBagAmount === null ? '—' : formatTwd(Math.abs(printGarbageBagAmount)) }}</td>
          </tr>
        </tbody>
      </table>
    </section>

    <section
      v-if="record.closure.history.length || record.closure.evaluationNotes?.trim()"
      class="print-start-page print-history-section"
    >
      <h2>結案紀錄</h2>
      <p v-if="record.closure.evaluationNotes" class="print-notes">
        <strong>結案說明：</strong>{{ record.closure.evaluationNotes }}
      </p>
      <table v-if="record.closure.history.length" class="print-table print-history-table">
        <thead><tr><th>時間</th><th>紀錄</th><th>處理人員</th><th>說明</th></tr></thead>
        <tbody>
          <tr v-for="history in record.closure.history" :key="history.id">
            <td>{{ formatCaseClosurePrintDateTime(history.occurredAt) }}</td>
            <td>{{ history.label }}</td>
            <td>{{ actorText(history) }}</td>
            <td>{{ history.note || historyDescription(history) }}</td>
          </tr>
        </tbody>
      </table>
    </section>
  </article>
</template>

<style>
#case-closure-print-area {
  display: none;
  box-sizing: border-box;
  margin: 0;
  padding: 0;
  background: #fff;
  color: #111;
  font-family: Arial, "Noto Sans TC", sans-serif;
  font-size: 10pt;
  print-color-adjust: exact;
}

#case-closure-print-area[data-measuring-intro] {
  position: fixed;
  top: 0;
  left: -10000px;
  display: block;
  width: 186mm;
  visibility: hidden;
}

#case-closure-print-area[data-exporting-pdf] {
  position: fixed;
  top: 0;
  left: -10000px;
  display: block;
  width: 186mm;
  pointer-events: none;
}

#case-closure-print-area [data-print-intro-pages]:not(:empty) + [data-print-intro-source] {
  display: none;
}

#case-closure-print-area .print-intro-page,
#case-closure-print-area .print-intro-page-content {
  display: flow-root;
}

#case-closure-print-area .print-intro-page {
  position: relative;
  /* A4 less the two 12 mm margins, with room for print-engine rounding. */
  min-height: 272.5mm;
}

#case-closure-print-area .print-intro-page > .print-signoff-table {
  position: absolute;
  inset-inline-start: 0;
  bottom: 0;
}

@media print {
  @page {
    size: A4 portrait;
    margin: 12mm;
  }

  body:has(> #case-closure-print-area) > :not(#case-closure-print-area) {
    display: none !important;
  }

  body > #case-closure-print-area {
    position: static;
    display: block !important;
    width: 100%;
    max-width: 100%;
  }

  #case-closure-print-area .print-intro-page + .print-intro-page {
    page-break-before: always;
    break-before: page;
  }
}

#case-closure-print-area header {
  display: grid;
  grid-template-columns: 30mm minmax(0, 1fr) 30mm;
  align-items: start;
  column-gap: 4mm;
  margin-bottom: 8mm;
  border-bottom: 2px solid #0f766e;
  padding-bottom: 4mm;
  text-align: center;
}

#case-closure-print-area .print-header-logo {
  display: block;
  width: 100%;
  height: auto;
}

#case-closure-print-area h1 {
  margin: 0 0 2mm;
  font-size: 20pt;
}

#case-closure-print-area h2 {
  margin: 0 0 3mm;
  font-size: 13pt;
}

#case-closure-print-area section:not(.print-activity-section) {
  margin-bottom: 7mm;
}

#case-closure-print-area .print-start-page {
  page-break-before: always;
  break-before: page;
}

#case-closure-print-area .print-garbage-section {
  break-inside: avoid;
  page-break-inside: avoid;
}

#case-closure-print-area section h2 {
  break-after: avoid;
  page-break-after: avoid;
}

#case-closure-print-area .print-summary-section h2 {
  border-bottom: 0.25mm solid #0f766e;
  padding-bottom: 1mm;
}

#case-closure-print-area .print-summary-item {
  margin: 2mm 0;
  border: 0.25mm solid #d1d5db;
  padding: 2.5mm;
  break-inside: avoid;
  page-break-inside: avoid;
}

#case-closure-print-area .print-summary-item-with-photos {
  page-break-inside: auto;
  break-inside: auto;
}

#case-closure-print-area .print-summary-item h3 {
  margin: 0;
  font-weight: 700;
}

#case-closure-print-area .print-summary-item h3 span {
  margin-left: 2mm;
  font-weight: 400;
}

#case-closure-print-area .print-summary-fields {
  display: grid;
  gap: 1mm;
  margin: 1mm 0 0;
}

#case-closure-print-area .print-summary-fields div {
  display: grid;
  grid-template-columns: 31mm minmax(0, 1fr);
  gap: 2mm;
}

#case-closure-print-area .print-summary-fields dd {
  white-space: pre-wrap;
  overflow-wrap: anywhere;
}

#case-closure-print-area .print-summary-signatures {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 3mm;
  max-width: 124mm;
  margin-top: 2mm;
}

#case-closure-print-area .print-summary-item-with-photos .print-summary-signatures {
  page-break-inside: avoid;
  break-inside: avoid;
}

#case-closure-print-area .print-summary-photos {
  margin-top: 3mm;
}

#case-closure-print-area .print-summary-photos h4 {
  margin: 0 0 1mm;
  font-weight: 700;
  page-break-after: avoid;
  break-after: avoid;
}

#case-closure-print-area .print-summary-photo-grid {
  display: grid;
  grid-template-columns: repeat(3, minmax(0, 1fr));
  gap: 2mm;
}

#case-closure-print-area .print-summary-photo-grid img {
  width: 100%;
  height: 45mm;
  border: 0.25mm solid #d1d5db;
  object-fit: contain;
  page-break-inside: avoid;
  break-inside: avoid;
}

#case-closure-print-area .print-summary-signature-image {
  height: 17mm;
  overflow: hidden;
  border: 0.25mm solid #d1d5db;
}

#case-closure-print-area .print-summary-power-signature {
  display: block;
  max-width: 84mm;
}

#case-closure-print-area .print-summary-power-signature-group {
  display: grid;
  grid-template-columns: repeat(3, minmax(0, 1fr));
  max-width: none;
}

#case-closure-print-area .print-summary-power-signature .print-summary-signature-image {
  height: 21mm;
}

#case-closure-print-area .print-summary-meta {
  margin: 0.5mm 0;
  color: #374151;
  font-size: 9pt;
}

#case-closure-print-area .print-summary-charges {
  grid-template-columns: repeat(4, minmax(0, 1fr));
  gap: 2mm;
  break-inside: avoid;
}

#case-closure-print-area .print-summary-charges > div {
  padding: 2mm;
  box-shadow: none;
}

#case-closure-print-area .print-grid {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 3mm 8mm;
  margin: 0;
}

#case-closure-print-area .print-grid div {
  display: grid;
  grid-template-columns: 24mm 1fr;
}

#case-closure-print-area .print-contact {
  grid-column: 1 / -1;
}

#case-closure-print-area .print-schedule {
  margin-top: 4mm;
}

#case-closure-print-area .print-schedule > div {
  overflow: visible;
}

#case-closure-print-area .print-schedule .print-table {
  min-width: 0;
}

#case-closure-print-area .print-schedule tbody {
  break-inside: avoid;
}

#case-closure-print-area .print-schedule tbody td:first-child {
  border-left: 0;
}

#case-closure-print-area dt,
#case-closure-print-area th {
  font-weight: 700;
}

#case-closure-print-area dd {
  margin: 0;
}

#case-closure-print-area .print-table {
  box-sizing: border-box;
  width: calc(100% - 0.8mm);
  max-width: calc(100% - 0.8mm);
  margin-right: 0.4mm;
  margin-left: 0.4mm;
  border-collapse: separate;
  border-spacing: 0;
  table-layout: fixed;
}

#case-closure-print-area .print-table thead {
  display: table-header-group;
}

#case-closure-print-area .print-table tr {
  break-inside: avoid;
  page-break-inside: avoid;
}

#case-closure-print-area .print-table th,
#case-closure-print-area .print-table td {
  box-sizing: border-box;
  border: 0;
  border-right: 0.25mm solid #666;
  border-bottom: 0.25mm solid #666;
  padding: 2.5mm;
  overflow-wrap: anywhere;
  text-align: left;
  vertical-align: top;
  word-break: break-word;
}

#case-closure-print-area .print-table thead th {
  border-top: 0.25mm solid #666;
}

#case-closure-print-area .print-table tr > :first-child {
  border-left: 0.25mm solid #666;
}

#case-closure-print-area .print-signoff-table th {
  background: #f0f0f0;
  text-align: center;
}

#case-closure-print-area .print-signoff-table td {
  height: 24mm;
}

#case-closure-print-area .print-garbage-table th,
#case-closure-print-area .print-garbage-table td {
  width: 25%;
}

#case-closure-print-area .print-meeting-table th:nth-child(2) {
  width: 28%;
}

#case-closure-print-area .print-door-access-venue + .print-door-access-venue {
  margin-top: 3mm;
}

#case-closure-print-area .print-door-access-caption {
  padding-bottom: 1mm;
  text-align: left;
  font-weight: 700;
  break-after: avoid;
}

#case-closure-print-area .print-door-access-table th,
#case-closure-print-area .print-door-access-table td {
  padding: 1.2mm;
}

#case-closure-print-area .print-door-access-table th:nth-child(3) {
  width: 25%;
}

#case-closure-print-area .print-door-access-signature {
  width: 100%;
  height: 10mm;
  object-fit: contain;
}

#case-closure-print-area .print-history-table th:nth-child(1),
#case-closure-print-area .print-history-table td:nth-child(1) {
  width: 22%;
}

#case-closure-print-area .print-history-table th:nth-child(2),
#case-closure-print-area .print-history-table td:nth-child(2) {
  width: 17%;
}

#case-closure-print-area .print-history-table th:nth-child(3),
#case-closure-print-area .print-history-table td:nth-child(3) {
  width: 23%;
}

#case-closure-print-area .print-history-table th:nth-child(4),
#case-closure-print-area .print-history-table td:nth-child(4) {
  width: 38%;
}

#case-closure-print-area .print-notes {
  margin: 0 0 3mm;
  white-space: pre-wrap;
}
</style>
