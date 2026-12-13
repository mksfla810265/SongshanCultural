<script setup lang="ts">
import dayjs from 'dayjs'
import { handleCaseClosureLockedError } from '~/utils/apiError'

interface HandoverUser {
  id: string | null
  name: string
  roles: string[]
}

interface HandoverMessage {
  id: string
  message: string | null
  photoFileIds: string[]
  missingPhotoFileIds?: string[]
  creator: HandoverUser
  canEdit: boolean
  createdAt: string | null
  updatedAt: string | null
}

interface HandoverGroup {
  id: string
  handoverDate: string
  photosExpired?: boolean
  title: string
  creator: HandoverUser
  messages: HandoverMessage[]
  createdAt: string | null
  updatedAt: string | null
}

interface PendingPhoto {
  file: File
  previewUrl: string
}

interface DateRange {
  startDate: string
  endDate: string
}

interface PhotoPreview {
  src: string
  alt: string
}

definePageMeta({ layout: 'admin' })

const route = useRoute()
const router = useRouter()
const authStore = useAuthStore()
const today = dayjs().format('YYYY-MM-DD')
const selectedDate = ref(validDate(String(route.query.date || '')) || today)
const initialWeekStart = mondayOf(dayjs(selectedDate.value))
const visibleRange = ref<DateRange>({
  startDate: initialWeekStart.format('YYYY-MM-DD'),
  endDate: initialWeekStart.add(6, 'day').format('YYYY-MM-DD'),
})
const groups = ref<HandoverGroup[]>([])
const isLoading = ref(false)
const loadError = ref('')
const expandedGroupId = ref<string | null>(null)
const isCreateOpen = ref(false)
const isCreating = ref(false)
const createError = ref('')
const createForm = reactive({
  title: '',
  message: '',
  photos: [] as PendingPhoto[],
})
const messageDrafts = reactive<Record<string, string>>({})
const messagePhotos = reactive<Record<string, PendingPhoto[]>>({})
const messageErrors = reactive<Record<string, string>>({})
const messageSubmitting = reactive<Record<string, boolean>>({})
const photoPreview = ref<PhotoPreview | null>(null)
const photoPreviewDialog = ref<HTMLElement | null>(null)
let loadSequence = 0

const selectedGroups = computed(() => groups.value
  .filter(group => group.handoverDate === selectedDate.value)
  .sort((a, b) => String(b.createdAt).localeCompare(String(a.createdAt))))

const groupCounts = computed(() => groups.value.reduce<Record<string, number>>((counts, group) => {
  counts[group.handoverDate] = (counts[group.handoverDate] || 0) + 1
  return counts
}, {}))

const selectedDateLabel = computed(() => {
  const date = dayjs(selectedDate.value)
  return `${date.format('YYYY/MM/DD')}（星期${weekdayLabel(date.day())}）`
})

watch(selectedDate, (date) => {
  if (String(route.query.date || '') === date) return
  router.replace({ query: { ...route.query, date } })
})

watch(() => route.query.date, (value) => {
  const date = validDate(String(value || ''))
  if (date && date !== selectedDate.value) selectedDate.value = date
})

onBeforeUnmount(() => {
  releasePhotos(createForm.photos)
  Object.values(messagePhotos).forEach(releasePhotos)
})

function validDate(value: string) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return null
  const date = dayjs(value)
  return date.isValid() && date.format('YYYY-MM-DD') === value ? value : null
}

function mondayOf(date: dayjs.Dayjs) {
  return date.subtract((date.day() + 6) % 7, 'day').startOf('day')
}

function weekdayLabel(day: number) {
  return ['日', '一', '二', '三', '四', '五', '六'][day]
}

function formatDateTime(value: string | null) {
  return value ? dayjs(value).format('YYYY/MM/DD HH:mm') : ''
}

function isOwnMessage(message: HandoverMessage) {
  return Boolean(message.creator.id && authStore.userId && message.creator.id === authStore.userId)
}

function photoUrl(fileId: string) {
  return `/api/files/${encodeURIComponent(fileId)}/download`
}

function totalPhotoCount(group: HandoverGroup) {
  return group.messages.reduce((total, message) => total + message.photoFileIds.length, 0)
}

async function handleRangeChange(range: DateRange) {
  visibleRange.value = range
  await loadGroups()
}

async function loadGroups() {
  const sequence = ++loadSequence
  isLoading.value = true
  loadError.value = ''

  try {
    const response = await $fetch<{ groups: HandoverGroup[] }>('/api/admin/venue-ops/handover-items', {
      query: visibleRange.value,
    })
    if (sequence !== loadSequence) return
    groups.value = response.groups
    if (expandedGroupId.value && !groups.value.some(group => group.id === expandedGroupId.value)) {
      expandedGroupId.value = null
    }
  } catch (cause) {
    if (sequence !== loadSequence) return
    loadError.value = responseMessage(cause, '無法載入交接事項，請稍後再試。')
  } finally {
    if (sequence === loadSequence) isLoading.value = false
  }
}

function toggleGroup(groupId: string) {
  expandedGroupId.value = expandedGroupId.value === groupId ? null : groupId
}

function openCreateModal() {
  createError.value = ''
  isCreateOpen.value = true
}

function closeCreateModal() {
  if (isCreating.value) return
  releasePhotos(createForm.photos)
  createForm.title = ''
  createForm.message = ''
  createForm.photos = []
  createError.value = ''
  isCreateOpen.value = false
}

function selectedImageFiles(event: Event) {
  const input = event.target as HTMLInputElement
  const files = Array.from(input.files ?? [])
  input.value = ''
  return files
}

function validateImages(files: File[], remaining: number) {
  if (files.some(file => !file.type.startsWith('image/'))) {
    return { accepted: [] as File[], error: '只能上傳 JPG、PNG、GIF 或 WebP 圖片。' }
  }
  if (files.some(file => file.size > 25 * 1024 * 1024)) {
    return { accepted: [] as File[], error: '每張照片不可超過 25MB。' }
  }
  if (remaining <= 0) {
    return { accepted: [] as File[], error: '最多只能上傳 6 張照片。' }
  }

  const accepted = files.slice(0, remaining)
  return {
    accepted,
    error: accepted.length < files.length ? `本次只能再加入 ${remaining} 張照片。` : '',
  }
}

function appendPhotos(target: PendingPhoto[], files: File[]) {
  target.push(...files.map(file => ({
    file,
    previewUrl: URL.createObjectURL(file),
  })))
}

function handleCreatePhotos(event: Event) {
  const result = validateImages(selectedImageFiles(event), 6 - createForm.photos.length)
  createError.value = result.error
  appendPhotos(createForm.photos, result.accepted)
}

function groupPhotoDrafts(groupId: string) {
  if (!messagePhotos[groupId]) messagePhotos[groupId] = []
  return messagePhotos[groupId]
}

function handleMessagePhotos(groupId: string, event: Event) {
  const target = groupPhotoDrafts(groupId)
  const result = validateImages(selectedImageFiles(event), 6 - target.length)
  messageErrors[groupId] = result.error
  appendPhotos(target, result.accepted)
}

function removePhoto(target: PendingPhoto[], index: number) {
  const [photo] = target.splice(index, 1)
  if (photo) URL.revokeObjectURL(photo.previewUrl)
}

function releasePhotos(photos: PendingPhoto[]) {
  photos.forEach(photo => URL.revokeObjectURL(photo.previewUrl))
}

async function uploadPhotos(photos: PendingPhoto[]) {
  return Promise.all(photos.map(async ({ file }) => {
    const formData = new FormData()
    formData.append('file', file)
    const uploaded = await $fetch<{ id?: string, fileId?: string }>('/api/upload', {
      method: 'POST',
      body: formData,
    })
    const fileId = uploaded.id ?? uploaded.fileId
    if (!fileId) throw new Error('照片上傳完成，但未取得檔案編號。')
    return fileId
  }))
}

async function createGroup() {
  if (!createForm.title.trim()) {
    createError.value = '請輸入群組主題。'
    return
  }
  if (!createForm.message.trim() && createForm.photos.length === 0) {
    createError.value = '請輸入交接內容或上傳至少一張照片。'
    return
  }

  isCreating.value = true
  createError.value = ''
  try {
    const photoFileIds = await uploadPhotos(createForm.photos)
    const created = await $fetch<HandoverGroup>('/api/admin/venue-ops/handover-items', {
      method: 'POST',
      body: {
        handoverDate: selectedDate.value,
        title: createForm.title.trim(),
        message: createForm.message.trim() || null,
        photoFileIds,
      },
    })
    groups.value.push(created)
    expandedGroupId.value = created.id
    closeCreateModalAfterSubmit()
  } catch (cause) {
    createError.value = responseMessage(cause, '新增交接群組失敗，請稍後再試。')
  } finally {
    isCreating.value = false
  }
}

function closeCreateModalAfterSubmit() {
  releasePhotos(createForm.photos)
  createForm.title = ''
  createForm.message = ''
  createForm.photos = []
  createError.value = ''
  isCreateOpen.value = false
}

async function submitMessage(group: HandoverGroup) {
  const message = (messageDrafts[group.id] || '').trim()
  const photos = groupPhotoDrafts(group.id)
  if (!message && photos.length === 0) {
    messageErrors[group.id] = '請輸入交接內容或上傳至少一張照片。'
    return
  }

  messageSubmitting[group.id] = true
  messageErrors[group.id] = ''
  try {
    const photoFileIds = await uploadPhotos(photos)
    const created = await $fetch<HandoverMessage>(
      `/api/admin/venue-ops/handover-items/${encodeURIComponent(group.id)}/messages`,
      {
        method: 'POST',
        body: { message: message || null, photoFileIds },
      },
    )
    group.messages.push(created)
    messageDrafts[group.id] = ''
    releasePhotos(photos)
    messagePhotos[group.id] = []
  } catch (cause) {
    messageErrors[group.id] = responseMessage(cause, '送出交接內容失敗，請稍後再試。')
  } finally {
    messageSubmitting[group.id] = false
  }
}

function responseMessage(cause: unknown, fallback: string) {
  if (handleCaseClosureLockedError(cause)) return ''
  const failure = cause as any
  const errors = failure?.data?.errors
  const firstError = errors && Object.values(errors).flat()[0]
  return String(firstError || failure?.data?.message || failure?.message || fallback)
}

async function openPhotoPreview(src: string, alt: string) {
  photoPreview.value = { src, alt }
  await nextTick()
  photoPreviewDialog.value?.focus()
}

function closePhotoPreview() {
  photoPreview.value = null
}
</script>

<template>
  <div class="space-y-5">
    <section class="rounded-xl border border-gray-200 bg-white p-4 shadow-sm sm:p-5">
      <div class="mb-5 flex flex-wrap items-start justify-between gap-3">
        <div>
          <h1 class="text-xl font-bold text-gray-900">交接事項</h1>
          <p class="mt-1 text-sm text-gray-500">以日期建立溝通群組，集中記錄每日交接內容與現場照片。</p>
        </div>
        <div class="rounded-lg bg-teal-50 px-3 py-2 text-sm font-semibold text-teal-800">
          本週共 {{ groups.length }} 個群組
        </div>
      </div>

      <ActivityDateNavigator
        v-model="selectedDate"
        :counts="groupCounts"
        week-only
        @range-change="handleRangeChange"
      />
    </section>

    <section class="overflow-hidden rounded-xl border border-gray-200 bg-white shadow-sm">
      <header class="flex flex-wrap items-center justify-between gap-3 border-b border-gray-200 px-4 py-4 sm:px-5">
        <div>
          <p class="text-xs font-semibold tracking-wide text-teal-700">當日交接</p>
          <h2 class="mt-0.5 text-lg font-bold text-gray-900">{{ selectedDateLabel }}</h2>
          <p class="mt-0.5 text-sm text-gray-500">共 {{ selectedGroups.length }} 個溝通群組</p>
        </div>
        <button
          type="button"
          class="inline-flex items-center gap-2 rounded-lg bg-teal-700 px-4 py-2.5 text-sm font-semibold text-white shadow-sm transition-colors hover:bg-teal-800"
          @click="openCreateModal"
        >
          <LucideMessageSquarePlus class="h-4 w-4" />
          新增交接群組
        </button>
      </header>

      <div v-if="loadError" class="m-4 flex items-start gap-3 rounded-lg border border-red-200 bg-red-50 p-4 text-sm text-red-700">
        <LucideCircleAlert class="mt-0.5 h-5 w-5 shrink-0" />
        <span>{{ loadError }}</span>
        <button type="button" class="ml-auto font-semibold underline" @click="loadGroups">重試</button>
      </div>

      <div v-else-if="isLoading" class="flex min-h-48 items-center justify-center gap-2 text-sm text-gray-500">
        <LucideLoaderCircle class="h-5 w-5 animate-spin text-teal-700" />
        載入交接事項中
      </div>

      <div v-else-if="selectedGroups.length === 0" class="flex min-h-52 flex-col items-center justify-center px-5 py-10 text-center">
        <span class="mb-3 inline-flex h-12 w-12 items-center justify-center rounded-full bg-teal-50 text-teal-700">
          <LucideMessagesSquare class="h-6 w-6" />
        </span>
        <p class="font-semibold text-gray-800">這一天尚無交接事項</p>
        <p class="mt-1 text-sm text-gray-500">新增一個溝通群組，開始記錄需要交接的事情。</p>
      </div>

      <div v-else class="divide-y divide-gray-200">
        <article v-for="group in selectedGroups" :key="group.id">
          <button
            type="button"
            class="flex w-full items-center gap-3 px-4 py-4 text-left transition-colors hover:bg-gray-50 sm:px-5"
            :aria-expanded="expandedGroupId === group.id"
            @click="toggleGroup(group.id)"
          >
            <span class="inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-teal-50 text-teal-700">
              <LucideMessagesSquare class="h-5 w-5" />
            </span>
            <span class="min-w-0 flex-1">
              <span class="block truncate font-bold text-gray-900">{{ group.title }}</span>
              <span class="mt-1 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-gray-500">
                <span>{{ group.creator.name }} 建立</span>
                <span>{{ formatDateTime(group.createdAt) }}</span>
                <span class="inline-flex items-center gap-1">
                  <LucideMessageCircle class="h-3.5 w-3.5" />
                  {{ group.messages.length }}
                </span>
                <span v-if="totalPhotoCount(group)" class="inline-flex items-center gap-1">
                  <LucideImage class="h-3.5 w-3.5" />
                  {{ totalPhotoCount(group) }}
                </span>
              </span>
            </span>
            <LucideChevronDown
              class="h-5 w-5 shrink-0 text-gray-400 transition-transform"
              :class="expandedGroupId === group.id ? 'rotate-180' : ''"
            />
          </button>

          <section
            v-if="expandedGroupId === group.id"
            class="border-t border-gray-100 bg-gray-50/70 p-5"
          >
            <h3 class="text-sm font-semibold text-gray-900">
              歷程記錄（{{ group.messages.length }}）
            </h3>

            <div v-if="group.messages.length" class="mt-4 space-y-4">
              <article
                v-for="message in group.messages"
                :key="message.id"
                class="flex items-start gap-3"
                :class="{ 'flex-row-reverse': isOwnMessage(message) }"
              >
                <div
                  class="flex h-9 w-9 shrink-0 items-center justify-center rounded-full text-sm font-semibold"
                  :class="isOwnMessage(message) ? 'bg-teal-600 text-white' : 'bg-gray-200 text-gray-600'"
                >
                  {{ message.creator.name.slice(0, 1) }}
                </div>
                <div
                  class="min-w-0 max-w-[85%] rounded-2xl px-4 py-3 shadow-sm ring-1 sm:max-w-[75%]"
                  :class="isOwnMessage(message)
                    ? 'rounded-tr-md bg-teal-100 ring-teal-200'
                    : 'rounded-tl-md bg-white ring-gray-100'"
                >
                  <div
                    class="flex flex-wrap items-start justify-between gap-2"
                    :class="{ 'flex-row-reverse': isOwnMessage(message) }"
                  >
                    <p
                      class="text-sm font-semibold"
                      :class="isOwnMessage(message) ? 'text-teal-900' : 'text-gray-900'"
                    >
                      {{ message.creator.name }}<span v-if="isOwnMessage(message)" class="ml-1 text-xs font-medium text-teal-700">（你）</span>
                    </p>
                    <p
                      class="text-xs"
                      :class="isOwnMessage(message) ? 'text-teal-700/70' : 'text-gray-400'"
                    >
                      {{ formatDateTime(message.createdAt) }}
                    </p>
                  </div>

                  <p
                    v-if="message.message"
                    class="mt-1 whitespace-pre-wrap text-sm leading-6"
                    :class="isOwnMessage(message) ? 'text-teal-950' : 'text-gray-700'"
                  >
                    {{ message.message }}
                  </p>
                   <p v-if="message.photoFileIds.length && group.photosExpired" class="mt-3 text-sm text-amber-700">照片已超過保留期限</p>
                   <div v-else-if="message.photoFileIds.length" class="mt-3 grid grid-cols-2 gap-2 sm:grid-cols-4">
                    <template v-for="fileId in message.photoFileIds" :key="fileId">
                      <span v-if="message.missingPhotoFileIds?.includes(fileId)" class="rounded-lg border border-gray-200 px-3 py-2 text-sm text-amber-700">照片已清除</span>
                      <button
                        v-else
                        type="button"
                        class="group/photo relative overflow-hidden rounded-lg border border-gray-200 focus:outline-none focus:ring-2 focus:ring-teal-500 focus:ring-offset-2"
                        aria-label="放大檢視交接歷程照片"
                        @click="openPhotoPreview(photoUrl(fileId), '交接歷程照片')"
                      >
                        <img
                          :src="photoUrl(fileId)"
                          alt="交接歷程照片"
                          class="aspect-square h-full w-full object-cover transition-transform group-hover/photo:scale-105"
                        >
                        <span class="absolute bottom-2 right-2 flex h-7 w-7 items-center justify-center rounded-full bg-gray-950/70 text-white shadow-sm">
                          <LucideMaximize2 class="h-3.5 w-3.5" />
                        </span>
                      </button>
                    </template>
                  </div>
                </div>
              </article>
            </div>

            <form class="mt-5 border-t border-gray-200 pt-4" @submit.prevent="submitMessage(group)">
              <textarea
                v-model="messageDrafts[group.id]"
                rows="2"
                maxlength="2000"
                placeholder="新增這個交接群組的處理歷程⋯⋯"
                class="w-full resize-y rounded-xl border border-gray-300 bg-white px-3 py-2 text-sm focus:border-teal-500 focus:outline-none focus:ring-1 focus:ring-teal-500"
                @keydown.ctrl.enter.prevent="submitMessage(group)"
              />

              <div v-if="groupPhotoDrafts(group.id).length" class="mt-3 flex flex-wrap gap-2">
                <div
                  v-for="(photo, index) in groupPhotoDrafts(group.id)"
                  :key="photo.previewUrl"
                  class="relative"
                >
                  <img :src="photo.previewUrl" alt="待上傳交接歷程照片" class="h-20 w-20 rounded-lg border border-gray-200 object-cover">
                  <button
                    type="button"
                    class="absolute -right-1 -top-1 rounded-full bg-gray-900 p-1 text-white shadow"
                    aria-label="移除照片"
                    @click="removePhoto(groupPhotoDrafts(group.id), index)"
                  >
                    <LucideX class="h-3 w-3" />
                  </button>
                </div>
              </div>

              <p v-if="messageErrors[group.id]" class="mt-2 text-sm text-red-600">
                {{ messageErrors[group.id] }}
              </p>

              <div class="mt-3 flex flex-wrap items-center justify-between gap-3">
                <label
                  :for="`handover-message-photos-${group.id}`"
                  class="inline-flex cursor-pointer items-center gap-2 rounded-lg px-3 py-2 text-sm font-medium text-gray-600 hover:bg-gray-100"
                >
                  <LucideImagePlus class="h-4 w-4" />
                  加入照片
                </label>
                <input
                  :id="`handover-message-photos-${group.id}`"
                  type="file"
                  accept="image/jpeg,image/png,image/gif,image/webp"
                  multiple
                  class="hidden"
                  @change="handleMessagePhotos(group.id, $event)"
                >

                <button
                  type="submit"
                  :disabled="messageSubmitting[group.id]"
                  class="inline-flex items-center gap-2 rounded-lg bg-teal-700 px-4 py-2 text-sm font-medium text-white hover:bg-teal-800 disabled:cursor-not-allowed disabled:opacity-50"
                >
                  <LucideLoader2 v-if="messageSubmitting[group.id]" class="h-4 w-4 animate-spin" />
                  <LucideSend v-else class="h-4 w-4" />
                  新增歷程
                </button>
              </div>
            </form>
          </section>
        </article>
      </div>
    </section>

    <Teleport to="body">
      <Transition name="modal-fade">
        <div
          v-if="isCreateOpen"
          class="fixed inset-0 z-[70] flex items-center justify-center bg-gray-950/55 p-4"
          role="dialog"
          aria-modal="true"
          aria-labelledby="create-handover-title"
          @click.self="closeCreateModal"
        >
          <div class="w-full max-w-xl overflow-hidden rounded-2xl bg-white shadow-2xl">
            <header class="flex items-start justify-between border-b border-gray-200 px-5 py-4 sm:px-6">
              <div>
                <h2 id="create-handover-title" class="text-lg font-bold text-gray-900">新增交接群組</h2>
                <p class="mt-1 text-sm text-gray-500">{{ selectedDateLabel }}</p>
              </div>
              <button
                type="button"
                class="inline-flex h-9 w-9 items-center justify-center rounded-full text-gray-400 hover:bg-gray-100 hover:text-gray-700"
                title="關閉"
                @click="closeCreateModal"
              >
                <LucideX class="h-5 w-5" />
              </button>
            </header>

            <div class="max-h-[70vh] space-y-5 overflow-y-auto px-5 py-5 sm:px-6">
              <label class="block">
                <span class="mb-1.5 block text-sm font-semibold text-gray-800">群組主題</span>
                <input
                  v-model="createForm.title"
                  type="text"
                  maxlength="255"
                  class="w-full rounded-lg border border-gray-300 px-3.5 py-2.5 text-sm outline-none transition focus:border-teal-500 focus:ring-2 focus:ring-teal-100"
                  placeholder="例如：展場設備交接"
                >
              </label>

              <label class="block">
                <span class="mb-1.5 block text-sm font-semibold text-gray-800">第一則交接內容</span>
                <textarea
                  v-model="createForm.message"
                  rows="4"
                  maxlength="2000"
                  class="w-full resize-y rounded-lg border border-gray-300 px-3.5 py-2.5 text-sm leading-6 outline-none transition focus:border-teal-500 focus:ring-2 focus:ring-teal-100"
                  placeholder="說明已完成事項、待處理內容或需要下一班留意的狀況..."
                />
              </label>

              <div>
                <div class="mb-2 flex items-center justify-between gap-3">
                  <span class="text-sm font-semibold text-gray-800">現場照片</span>
                  <span class="text-xs text-gray-400">{{ createForm.photos.length }}/6</span>
                </div>
                <div class="grid grid-cols-3 gap-2 sm:grid-cols-4">
                  <div
                    v-for="(photo, index) in createForm.photos"
                    :key="photo.previewUrl"
                    class="group/photo relative aspect-square overflow-hidden rounded-lg border border-gray-200 bg-gray-50"
                  >
                    <img :src="photo.previewUrl" :alt="`待上傳照片 ${index + 1}`" class="h-full w-full object-cover">
                    <button
                      type="button"
                      class="absolute right-1.5 top-1.5 inline-flex h-7 w-7 items-center justify-center rounded-full bg-gray-950/70 text-white hover:bg-red-600"
                      title="移除照片"
                      @click="removePhoto(createForm.photos, index)"
                    >
                      <LucideX class="h-4 w-4" />
                    </button>
                  </div>
                  <label
                    v-if="createForm.photos.length < 6"
                    class="flex aspect-square cursor-pointer flex-col items-center justify-center rounded-lg border border-dashed border-gray-300 bg-gray-50 text-gray-500 transition-colors hover:border-teal-400 hover:bg-teal-50 hover:text-teal-700"
                  >
                    <LucideImagePlus class="h-6 w-6" />
                    <span class="mt-1 text-xs font-medium">新增照片</span>
                    <input type="file" accept="image/jpeg,image/png,image/gif,image/webp" multiple class="sr-only" @change="handleCreatePhotos">
                  </label>
                </div>
                <p class="mt-2 text-xs text-gray-400">支援 JPG、PNG、GIF、WebP，每張最大 25MB。</p>
              </div>

              <p v-if="createError" class="flex items-start gap-2 rounded-lg bg-red-50 p-3 text-sm text-red-700">
                <LucideCircleAlert class="mt-0.5 h-4 w-4 shrink-0" />
                {{ createError }}
              </p>
            </div>

            <footer class="flex justify-end gap-3 border-t border-gray-200 bg-gray-50 px-5 py-4 sm:px-6">
              <button
                type="button"
                class="rounded-lg px-4 py-2.5 text-sm font-semibold text-gray-600 hover:bg-gray-200"
                :disabled="isCreating"
                @click="closeCreateModal"
              >
                取消
              </button>
              <button
                type="button"
                class="inline-flex items-center gap-2 rounded-lg bg-teal-700 px-4 py-2.5 text-sm font-semibold text-white hover:bg-teal-800 disabled:cursor-not-allowed disabled:opacity-50"
                :disabled="isCreating"
                @click="createGroup"
              >
                <LucideLoaderCircle v-if="isCreating" class="h-4 w-4 animate-spin" />
                <LucideMessageSquarePlus v-else class="h-4 w-4" />
                建立群組
              </button>
            </footer>
          </div>
        </div>
      </Transition>
    </Teleport>

    <Teleport to="body">
      <Transition name="modal-fade">
        <div
          v-if="photoPreview"
          ref="photoPreviewDialog"
          class="fixed inset-0 z-[90] flex items-center justify-center bg-gray-950/95 p-0 outline-none sm:p-8"
          role="dialog"
          aria-modal="true"
          tabindex="-1"
          @click.self="closePhotoPreview"
          @keydown.esc="closePhotoPreview"
        >
          <div class="flex h-full w-full items-center justify-center sm:max-h-[90vh] sm:max-w-6xl" @click.self="closePhotoPreview">
            <img
              :src="photoPreview.src"
              :alt="photoPreview.alt"
              class="max-h-full max-w-full object-contain sm:rounded-xl sm:shadow-2xl"
            >
          </div>
          <button
            type="button"
            class="fixed right-4 top-4 inline-flex h-11 w-11 items-center justify-center rounded-full bg-black/60 text-white shadow-lg backdrop-blur transition hover:bg-black/80 sm:right-6 sm:top-6"
            title="關閉照片"
            @click="closePhotoPreview"
          >
            <LucideX class="h-6 w-6" />
          </button>
        </div>
      </Transition>
    </Teleport>
  </div>
</template>

<style scoped>
.modal-fade-enter-active,
.modal-fade-leave-active {
  transition: opacity 160ms ease;
}

.modal-fade-enter-from,
.modal-fade-leave-to {
  opacity: 0;
}
</style>
