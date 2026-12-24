<script setup lang="ts">
export interface PersonnelRow {
  name: string
  phone: string
  responsibility: string
}

const props = withDefaults(
  defineProps<{
    modelValue?: PersonnelRow[]
    minRows?: number
  }>(),
  {
    modelValue: () => [{ name: '', phone: '', responsibility: '' }],
    minRows: 1,
  },
)

const emit = defineEmits<{
  'update:modelValue': [rows: PersonnelRow[]]
}>()

function updateField(index: number, field: keyof PersonnelRow, value: string) {
  const rows = props.modelValue.map((r) => ({ ...r }))
  rows[index][field] = value
  emit('update:modelValue', rows)
}

function addRow() {
  emit('update:modelValue', [
    ...props.modelValue,
    { name: '', phone: '', responsibility: '' },
  ])
}

function removeRow(index: number) {
  if (props.modelValue.length <= props.minRows) return
  emit('update:modelValue', props.modelValue.filter((_, i) => i !== index))
}

const canRemove = computed(() => props.modelValue.length > props.minRows)
</script>

<template>
  <div class="space-y-3">
    <div class="overflow-x-auto rounded-lg border border-neutral-200">
      <table class="w-full text-sm">
        <thead>
          <tr class="border-b border-neutral-200 bg-neutral-50">
            <th class="px-3 py-2 text-left font-medium text-neutral-600">姓名</th>
            <th class="px-3 py-2 text-left font-medium text-neutral-600">手機號碼</th>
            <th class="px-3 py-2 text-left font-medium text-neutral-600">負責事務</th>
            <th class="w-10 px-3 py-2" />
          </tr>
        </thead>
        <tbody>
          <tr
            v-for="(row, index) in modelValue"
            :key="index"
            class="border-b border-neutral-100 last:border-b-0"
          >
            <td class="px-2 py-1.5">
              <input
                :value="row.name"
                type="text"
                placeholder="姓名"
                class="w-full rounded border border-neutral-200 bg-white px-2 py-1.5 text-sm transition-colors focus:border-primary-500 focus:outline-none focus:ring-1 focus:ring-primary-500"
                @input="updateField(index, 'name', ($event.target as HTMLInputElement).value)"
              />
            </td>
            <td class="px-2 py-1.5">
              <input
                :value="row.phone"
                type="tel"
                placeholder="0912-345-678"
                class="w-full rounded border border-neutral-200 bg-white px-2 py-1.5 text-sm transition-colors focus:border-primary-500 focus:outline-none focus:ring-1 focus:ring-primary-500"
                @input="updateField(index, 'phone', ($event.target as HTMLInputElement).value)"
              />
            </td>
            <td class="px-2 py-1.5">
              <input
                :value="row.responsibility"
                type="text"
                placeholder="負責事務"
                class="w-full rounded border border-neutral-200 bg-white px-2 py-1.5 text-sm transition-colors focus:border-primary-500 focus:outline-none focus:ring-1 focus:ring-primary-500"
                @input="updateField(index, 'responsibility', ($event.target as HTMLInputElement).value)"
              />
            </td>
            <td class="px-2 py-1.5 text-center">
              <button
                v-if="canRemove"
                type="button"
                class="rounded p-1 text-neutral-400 transition-colors hover:bg-red-50 hover:text-error"
                @click="removeRow(index)"
              >
                <LucideTrash2 class="size-4" />
              </button>
            </td>
          </tr>
        </tbody>
      </table>
    </div>

    <button
      type="button"
      class="inline-flex items-center gap-1.5 rounded-md border border-dashed border-neutral-300 px-3 py-1.5 text-xs font-medium text-neutral-600 transition-colors hover:border-primary-400 hover:bg-primary-50 hover:text-primary-700"
      @click="addRow"
    >
      <LucidePlus class="size-3.5" />
      新增人員
    </button>
  </div>
</template>
