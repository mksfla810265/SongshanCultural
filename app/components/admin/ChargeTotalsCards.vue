<script setup lang="ts">
const props = defineProps<{
  purchaseQuantity: number
  returnQuantity: number
  purchaseAmount: number
  returnAmount: number
}>()

const netQuantity = computed(() => props.purchaseQuantity - props.returnQuantity)
const netAmount = computed(() => props.purchaseAmount - props.returnAmount)
const currency = new Intl.NumberFormat('zh-TW', {
  style: 'currency',
  currency: 'TWD',
  maximumFractionDigits: 0,
})
</script>

<template>
  <dl class="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
    <div class="rounded-lg border border-gray-200 bg-white p-5 shadow-sm">
      <dt class="text-sm text-gray-500">購買數量</dt>
      <dd class="mt-2 text-2xl font-bold text-gray-900">{{ purchaseQuantity }} <span class="text-sm font-medium text-gray-500">份</span></dd>
      <dd class="mt-1 text-sm text-gray-500">{{ currency.format(purchaseAmount) }}</dd>
    </div>
    <div class="rounded-lg border border-gray-200 bg-white p-5 shadow-sm">
      <dt class="text-sm text-gray-500">退回數量</dt>
      <dd class="mt-2 text-2xl font-bold text-gray-900">{{ returnQuantity }} <span class="text-sm font-medium text-gray-500">份</span></dd>
      <dd class="mt-1 text-sm text-gray-500">{{ currency.format(returnAmount) }}</dd>
    </div>
    <div class="rounded-lg border border-gray-200 bg-white p-5 shadow-sm">
      <dt class="text-sm text-gray-500">淨數量</dt>
      <dd class="mt-2 text-2xl font-bold" :class="netQuantity < 0 ? 'text-red-700' : 'text-gray-900'">
        {{ netQuantity }} <span class="text-sm font-medium text-gray-500">份</span>
      </dd>
      <dd class="mt-1 text-sm text-gray-500">購買數量扣除退回數量</dd>
    </div>
    <div class="rounded-lg border border-gray-200 bg-white p-5 shadow-sm">
      <dt class="text-sm text-gray-500">總金額</dt>
      <dd class="mt-2 text-2xl font-bold" :class="netAmount < 0 ? 'text-red-700' : 'text-teal-700'">
        {{ currency.format(netAmount) }}
      </dd>
      <dd class="mt-1 text-sm text-gray-500">{{ netAmount < 0 ? '應退金額' : '應收金額' }}</dd>
    </div>
  </dl>
</template>
