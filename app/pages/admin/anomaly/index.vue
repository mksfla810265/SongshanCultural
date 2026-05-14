<script setup lang="ts">
definePageMeta({ layout: 'admin' })

const { data: reports, status, refresh } = useFetch('/api/admin/anomaly')

const showForm = ref(false)
const submitting = ref(false)
const { uploadFiles, uploading } = useFileUpload()

const newReport = ref({
  date: new Date().toISOString().slice(0, 10),
  time: new Date().toTimeString().slice(0, 5),
  location: '',
  description: '',
  photos: [] as string[],
})

const fileInput = ref<HTMLInputElement | null>(null)

async function handlePhotoUpload(e: Event) {
  const input = e.target as HTMLInputElement
  if (!input.files?.length) return
  const urls = await uploadFiles(Array.from(input.files))
  newReport.value.photos.push(...urls)
}

function removePhoto(index: number) {
  newReport.value.photos.splice(index, 1)
}

async function submitReport() {
  submitting.value = true
  try {
    await $fetch('/api/admin/anomaly', {
      method: 'POST',
      body: newReport.value,
    })
    newReport.value = {
      date: new Date().toISOString().slice(0, 10),
      time: new Date().toTimeString().slice(0, 5),
      location: '',
      description: '',
      photos: [],
    }
    showForm.value = false
    refresh()
  } finally {
    submitting.value = false
  }
}
</script>

<template>
  <div>
    <div class="mb-6 flex items-center justify-between">
      <div>
        <h1 class="text-2xl font-bold text-gray-900">園區異常回報</h1>
        <p class="mt-1 text-sm text-gray-500">回報園區異常狀況</p>
      </div>
      <button
        type="button"
        class="inline-flex items-center gap-2 rounded-lg bg-teal-700 px-4 py-2 text-sm font-medium text-white hover:bg-teal-800 transition-colors"
        @click="showForm = !showForm"
      >
        <LucidePlus class="h-4 w-4" />
        新增回報
      </button>
    </div>

    <!-- Report Form -->
    <div v-if="showForm" class="mb-6 rounded-xl border border-gray-200 bg-white p-5 shadow-sm">
      <h3 class="mb-4 font-semibold text-gray-900">異常回報表單</h3>
      <div class="grid gap-4 sm:grid-cols-2">
        <div>
          <label class="block text-sm font-medium text-gray-700 mb-1">日期</label>
          <input
            v-model="newReport.date"
            type="date"
            class="w-full rounded-lg border border-gray-300 px-3 py-2 text-sm focus:border-teal-500 focus:outline-none focus:ring-1 focus:ring-teal-500"
          />
        </div>
        <div>
          <label class="block text-sm font-medium text-gray-700 mb-1">時間</label>
          <input
            v-model="newReport.time"
            type="time"
            class="w-full rounded-lg border border-gray-300 px-3 py-2 text-sm focus:border-teal-500 focus:outline-none focus:ring-1 focus:ring-teal-500"
          />
        </div>
        <div class="sm:col-span-2">
          <label class="block text-sm font-medium text-gray-700 mb-1">地點</label>
          <input
            v-model="newReport.location"
            type="text"
            placeholder="請輸入發生地點"
            class="w-full rounded-lg border border-gray-300 px-3 py-2 text-sm focus:border-teal-500 focus:outline-none focus:ring-1 focus:ring-teal-500"
          />
        </div>
        <div class="sm:col-span-2">
          <label class="block text-sm font-medium text-gray-700 mb-1">描述</label>
          <textarea
            v-model="newReport.description"
            rows="4"
            placeholder="請描述異常狀況..."
            class="w-full rounded-lg border border-gray-300 px-3 py-2 text-sm focus:border-teal-500 focus:outline-none focus:ring-1 focus:ring-teal-500"
          />
        </div>
        <div class="sm:col-span-2">
          <label class="block text-sm font-medium text-gray-700 mb-1">照片上傳</label>
          <input
            ref="fileInput"
            type="file"
            accept="image/*"
            multiple
            class="hidden"
            @change="handlePhotoUpload"
          />
          <button
            type="button"
            class="inline-flex items-center gap-2 rounded-lg border border-gray-300 px-4 py-2 text-sm text-gray-600 hover:bg-gray-50 transition-colors"
            :disabled="uploading"
            @click="fileInput?.click()"
          >
            <LucideLoader2 v-if="uploading" class="h-4 w-4 animate-spin" />
            <LucideCamera v-else class="h-4 w-4" />
            選擇照片
          </button>

          <!-- Photo Previews -->
          <div v-if="newReport.photos.length > 0" class="mt-3 flex flex-wrap gap-2">
            <div v-for="(photo, idx) in newReport.photos" :key="idx" class="relative">
              <img :src="photo" class="h-20 w-20 rounded-lg object-cover border border-gray-200" />
              <button
                type="button"
                class="absolute -top-1 -right-1 rounded-full bg-red-500 p-0.5 text-white hover:bg-red-600"
                @click="removePhoto(idx)"
              >
                <LucideX class="h-3 w-3" />
              </button>
            </div>
          </div>
        </div>
      </div>
      <div class="mt-4 flex gap-2">
        <button
          type="button"
          class="inline-flex items-center gap-2 rounded-lg bg-teal-700 px-4 py-2 text-sm font-medium text-white hover:bg-teal-800 transition-colors disabled:opacity-50"
          :disabled="submitting || !newReport.location || !newReport.description"
          @click="submitReport"
        >
          <LucideLoader2 v-if="submitting" class="h-4 w-4 animate-spin" />
          <LucideSend v-else class="h-4 w-4" />
          送出回報
        </button>
        <button
          type="button"
          class="rounded-lg border border-gray-300 px-4 py-2 text-sm text-gray-600 hover:bg-gray-50 transition-colors"
          @click="showForm = false"
        >
          取消
        </button>
      </div>
    </div>

    <!-- Loading -->
    <div v-if="status === 'pending'" class="flex justify-center py-12">
      <LucideLoader2 class="h-8 w-8 animate-spin text-teal-700" />
    </div>

    <!-- Reports List -->
    <div v-else-if="reports && (reports as any[]).length > 0" class="space-y-4">
      <div
        v-for="report in (reports as any[])"
        :key="report.id"
        class="rounded-xl border border-gray-200 bg-white shadow-sm"
      >
        <div class="p-5">
          <div class="flex items-start justify-between">
            <div>
              <div class="flex items-center gap-2">
                <LucideAlertTriangle class="h-5 w-5 text-amber-500" />
                <h3 class="font-semibold text-gray-900">{{ report.location }}</h3>
              </div>
              <p class="mt-1 text-xs text-gray-400">
                {{ report.date }} {{ report.time }} · 回報者：{{ report.reportedBy }}
              </p>
            </div>
            <span
              class="inline-flex rounded-full px-2 py-0.5 text-xs font-medium"
              :class="report.resolved ? 'bg-green-50 text-green-700' : 'bg-amber-50 text-amber-700'"
            >
              {{ report.resolved ? '已處理' : '待處理' }}
            </span>
          </div>
          <p class="mt-3 text-sm text-gray-700">{{ report.description }}</p>

          <!-- Photos -->
          <div v-if="report.photos?.length > 0" class="mt-3 flex flex-wrap gap-2">
            <img
              v-for="(photo, idx) in report.photos"
              :key="idx"
              :src="photo"
              class="h-24 w-24 rounded-lg object-cover border border-gray-200"
            />
          </div>
        </div>
      </div>
    </div>

    <!-- Empty State -->
    <div v-else class="rounded-xl border-2 border-dashed border-gray-200 p-12 text-center">
      <LucideShieldCheck class="mx-auto h-12 w-12 text-gray-300" />
      <p class="mt-4 text-gray-500">目前沒有異常回報</p>
    </div>
  </div>
</template>
