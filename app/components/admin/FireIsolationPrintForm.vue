<script setup lang="ts">
import type { FireIsolationPrintFormData } from '~/utils/fireIsolationPrint'

defineProps<{
  forms: FireIsolationPrintFormData[]
}>()
</script>

<template>
  <Teleport to="body">
    <section id="fire-isolation-print-area">
      <div data-print-pages />
      <div data-print-sources>
        <article v-for="form in forms" :key="form.applicationNumber" class="print-sheet">
          <div class="sheet-content">
            <div class="sheet-heading">
              <header class="form-header">
                <img src="/images/songshan-cultural-park-logo.jpg" alt="松山文創園區" />
                <span class="form-edition">1151210維運管理組製</span>
              </header>
              <h1>松山文創園區 消防設備隔離申請表</h1>
              <p class="form-number">申請單編號：{{ form.applicationNumber }}</p>
            </div>

            <table class="form-details">
              <colgroup>
                <col style="width: 13%" />
                <col style="width: 38.5%" />
                <col style="width: 12.5%" />
                <col style="width: 36%" />
              </colgroup>
              <tbody>
                <tr>
                  <th>活動名稱</th>
                  <td>{{ form.activityName }}</td>
                  <th>填表日期</th>
                  <td>{{ form.submittedDate }}</td>
                </tr>
                <tr>
                  <th>申請單位</th>
                  <td>{{ form.organizationName }}</td>
                  <th>使用場地</th>
                  <td>{{ form.venueName }}</td>
                </tr>
                <tr>
                  <th>現場<br />管理人</th>
                  <td>{{ form.contactName }}</td>
                  <th>聯絡電話</th>
                  <td class="contact-phone">
                    <div>市話：{{ form.landline }}</div>
                    <div>手機：{{ form.mobile }}</div>
                    <div v-if="form.unclassifiedPhone">原填電話：{{ form.unclassifiedPhone }}</div>
                  </td>
                </tr>
              </tbody>
            </table>

            <table class="isolation-details">
              <colgroup>
                <col style="width: 18.4%" />
                <col style="width: 5.2%" />
                <col style="width: 9.8%" />
                <col style="width: 16.6%" />
                <col style="width: 16.8%" />
                <col style="width: 1.6%" />
                <col style="width: 31.6%" />
              </colgroup>
              <tbody class="isolation-reasons">
                <tr>
                  <td colspan="7" class="effects">
                    <p>
                      申請期間可能產生：
                      <span class="effect-option"><span class="check-box">{{ form.reasons.dust ? '☑' : '□' }}</span>批土及施工粉塵</span>
                      <span class="effect-option"><span class="check-box">{{ form.reasons.flash ? '☑' : '□' }}</span>特效閃光</span>
                      <span class="effect-option"><span class="check-box">{{ form.reasons.smoke ? '☑' : '□' }}</span>特效煙霧</span>
                      <span class="effect-option"><span class="check-box">{{ form.reasons.other ? '☑' : '□' }}</span>其他</span>
                      <span v-if="form.reasons.other">{{ form.reasons.other }}</span>
                    </p>
                    <p>為避免觸動消防系統，需申請隔離警鈴、廣播設備及偵煙探測器等設備。</p>
                  </td>
                </tr>
              </tbody>
              <tbody class="schedule-heading">
                <tr>
                  <th colspan="3">申請隔離日期</th>
                  <th colspan="4">隔離時段</th>
                </tr>
              </tbody>
              <tbody class="schedule-body">
                <tr v-for="(row, rowIndex) in form.scheduleRows" :key="rowIndex" class="schedule-row">
                  <td colspan="3">{{ row.date }}</td>
                  <td colspan="4">{{ row.time }}</td>
                </tr>
              </tbody>

              <tbody class="review-area">
                <tr><th colspan="7">注意事項</th></tr>
                <tr>
                  <td colspan="7" class="instructions">
                    <ol>
                      <li>申請隔離時間應與場地使用申請時間相符，隔離期間由申請單位負責現場防火管理及安全維護，隔離作業區域內須準備適量滅火設備及警戒人員。</li>
                      <li>申請單位應須於作業前三日(09:00~18:00)送交申請單，國定例假日不接受申請。</li>
                      <li>如有變更時段需求（含臨時性），須先向防火管理人報備核准始可執行，後補相關文件。</li>
                      <li>本園區禁止任何形式之明火（含打火機、焊接、噴燈及酒精膏等）。</li>
                      <li>其他未盡事宜，請遵循「消防相關法規」及「松山文創園區 場地作業管理要點」等規範。</li>
                    </ol>
                  </td>
                </tr>
                <tr class="review-row">
                  <th colspan="2">審核意見</th>
                  <td colspan="5"></td>
                </tr>
              </tbody>
            </table>
          </div>

          <footer class="stamp-section">
            <table class="stamp-table">
              <thead>
                <tr>
                  <th scope="col">園區管理單位簽章</th>
                  <th scope="col">園區防火管理員簽章</th>
                  <th scope="col">園區主管單位簽章</th>
                </tr>
              </thead>
              <tbody>
                <tr class="stamps-row">
                  <td></td>
                  <td></td>
                  <td></td>
                </tr>
              </tbody>
            </table>
          </footer>
        </article>
      </div>
    </section>
  </Teleport>
</template>

<style scoped>
#fire-isolation-print-area {
  display: none;
  width: 184.6mm;
  color: #000;
  background: #fff;
  font-family: DFKai-SB, BiauKai, "標楷體", "Noto Serif TC", serif;
  font-size: 12pt;
  line-height: 1.35;
}

#fire-isolation-print-area[data-measuring-print] {
  position: fixed;
  top: 0;
  left: -10000px;
  display: block;
  visibility: hidden;
}

[data-print-pages]:not(:empty) + [data-print-sources] {
  display: none;
}

@media print {
  @page fire-isolation-form {
    size: A4 portrait;
    margin: 12.7mm;
  }

  :global(body:has(> #fire-isolation-print-area) > :not(#fire-isolation-print-area)) {
    display: none !important;
  }

  #fire-isolation-print-area {
    display: block !important;
  }

  .print-sheet {
    page: fire-isolation-form;
  }

  .print-sheet + .print-sheet {
    break-before: page;
  }
}

.print-sheet {
  display: flex;
  flex-direction: column;
  /* A4 minus 12.7 mm margins and a small allowance for print rounding. */
  min-height: 271mm;
}

.sheet-content,
.sheet-heading {
  display: flow-root;
}

.form-header {
  display: flex;
  align-items: flex-start;
  justify-content: space-between;
}

.form-edition {
  font-size: 9pt;
}

.form-header img {
  display: block;
  width: 20.4mm;
  height: 8.4mm;
  object-fit: contain;
}

h1 {
  margin: 1.5mm 0;
  font-size: 18pt;
  font-weight: bold;
  text-align: center;
}

.form-number {
  margin: 0 0 0.5mm;
  font-size: 9pt;
  text-align: right;
}

table {
  width: 100%;
  table-layout: fixed;
  border-collapse: collapse;
}

tr {
  break-inside: avoid;
}

th,
td {
  padding: 1.4mm 2mm;
  text-align: center;
  vertical-align: middle;
  overflow-wrap: anywhere;
}

th {
  font-weight: normal;
}

.form-details tr {
  height: 14mm;
}

.form-details th,
.form-details td {
  border-bottom: 0.25mm solid #000;
}

.contact-phone {
  text-align: left;
}

.isolation-details {
  margin-top: 3mm;
}

.isolation-details th,
.isolation-details td,
.stamp-table th,
.stamp-table td {
  border: 0.3mm solid #000;
}

.effects {
  height: 14.6mm;
  text-align: left;
}

.effect-option {
  display: inline-block;
  margin-right: 1mm;
}

.check-box {
  font-family: "Segoe UI Symbol", "Noto Sans Symbols 2", sans-serif;
}

.schedule-row {
  height: 7.5mm;
  font-size: 11pt;
}

.schedule-row td {
  padding-block: 1mm;
}

.review-area {
  break-inside: avoid;
}

.instructions {
  height: 35.6mm;
  font-size: 11pt;
  text-align: left;
}

.instructions ol {
  margin: 0;
  padding-left: 5mm;
  list-style: decimal;
}

.review-row {
  height: 15.5mm;
}

.stamps-row {
  height: 17mm;
}

.stamp-section {
  margin-top: auto;
  padding-top: 4mm;
  break-inside: avoid;
}
</style>
