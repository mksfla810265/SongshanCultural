<script setup lang="ts">
import dayjs from 'dayjs'
import FormDateInput from '~/components/form/FormDateInput.vue'

interface AnomalyUser {
  id: string | null
  name: string
  roles: string[]
}

interface AnomalyComment {
  id: string
  message: string | null
  photoFileIds: string[]
  creator: AnomalyUser
  canEdit: boolean
  createdAt: string | null
  updatedAt: string | null
}

interface AnomalyRecord {
  id: string
  occurredOn: string
  occurredTime: string
  subject: string
  location: string
  description: string
  photoFileIds: string[]
  creator: AnomalyUser
  comments: AnomalyComment[]
  canEdit: boolean
  createdAt: string | null
  updatedAt: string | null
}

interface AnomalyFeedPayload {
  activity: {
    id: string
    name: string | null
    organizationName: string | null
    venues: Array<{
      id: string
      name: string
    }>
  }
  records: AnomalyRecord[]
}

interface PendingPhoto {
  file: File
  previewUrl: string
}

interface CommentDraft {
  message: string
  photos: PendingPhoto[]
  error: string
  submitting: boolean
}

interface CommentEditDraft extends CommentDraft {
  retainedPhotoFileIds: string[]
}

const props = defineProps<{
  activityId: string
  basePath: '/admin/operations' | '/admin/venue-ops'
  date?: string
}>()

const authStore = useAuthStore()
const { can } = usePermission()
const canContribute = computed(() => can('write', 'anomaly'))
const endpoint = computed(() => `/api/admin/activities/${props.activityId}/anomalies`)
const backRoute = computed(() => ({
  path: `${props.basePath}/${props.activityId}`,
  query: props.date ? { date: props.date } : undefined,
}))

const { data, status, error, refresh } = useFetch<AnomalyFeedPayload>(endpoint)
const activityVenues = computed(() => data.value?.activity.venues ?? [])
const locationOptions = computed(() => [
  ...activityVenues.value,
  { id: 'other', name: '其他' },
])

const isCreateOpen = ref(false)
const editingRecordId = ref<string | null>(null)
const expandedRecordId = ref<string | null>(null)
const createSubmitting = ref(false)
const createError = ref('')
const createForm = reactive({
  occurredOn: props.date || dayjs().format('YYYY-MM-DD'),
  occurredTime: dayjs().format('HH:mm'),
  subject: '',
  location: '',
  description: '',
  retainedPhotoFileIds: [] as string[],
  photos: [] as PendingPhoto[],
})

const commentDrafts = reactive<Record<string, CommentDraft>>({})
const commentEditDrafts = reactive<Record<string, CommentEditDraft>>({})
const editingCommentId = ref<string | null>(null)
const photoPreview = ref<{ src: string, alt: string } | null>(null)
const photoPreviewDialog = ref<HTMLElement | null>(null)

watch(photoPreview, async (preview) => {
  if (!preview) return
  await nextTick()
  photoPreviewDialog.value?.focus()
})

function getCommentDraft(recordId: string): CommentDraft {
  if (!commentDrafts[recordId]) {
    commentDrafts[recordId] = {
      message: '',
      photos: [],
      error: '',
      submitting: false,
    }
  }

  return commentDrafts[recordId]
}

function isOwnComment(comment: AnomalyComment) {
  return Boolean(comment.creator.id && authStore.userId && comment.creator.id === authStore.userId)
}

function toggleRecord(recordId: string) {
  expandedRecordId.value = expandedRecordId.value === recordId ? null : recordId
}

function openPhotoPreview(src: string, alt: string) {
  photoPreview.value = { src, alt }
}

function closePhotoPreview() {
  photoPreview.value = null
}

function resetCreateForm() {
  createForm.occurredOn = props.date || dayjs().format('YYYY-MM-DD')
  createForm.occurredTime = dayjs().format('HH:mm')
  createForm.subject = ''
  createForm.location = ''
  createForm.description = ''
  createForm.retainedPhotoFileIds = []
  createForm.photos = []
  createError.value = ''
}

function releasePhotos(photos: PendingPhoto[]) {
  photos.forEach(photo => URL.revokeObjectURL(photo.previewUrl))
}

function openCreateModal() {
  editingRecordId.value = null
  resetCreateForm()
  isCreateOpen.value = true
}

function openEditModal(record: AnomalyRecord) {
  editingRecordId.value = record.id
  resetCreateForm()
  createForm.occurredOn = record.occurredOn
  createForm.occurredTime = record.occurredTime
  createForm.subject = record.subject
  createForm.location = record.location
  createForm.description = record.description
  createForm.retainedPhotoFileIds = [...record.photoFileIds]
  isCreateOpen.value = true
}

function closeCreateModal() {
  if (createSubmitting.value) return

  releasePhotos(createForm.photos)
  resetCreateForm()
  editingRecordId.value = null
  isCreateOpen.value = false
}

function selectedImageFiles(event: Event) {
  const input = event.target as HTMLInputElement
  const files = Array.from(input.files ?? [])
  input.value = ''

  return files
}

function validateImages(files: File[], remaining: number): { accepted: File[]; error: string } {
  const nonImages = files.filter(file => !file.type.startsWith('image/'))
  if (nonImages.length > 0) {
    return { accepted: [], error: '僅允許上傳 JPG、PNG、GIF 或 WebP 圖片' }
  }

  const oversized = files.filter(file => file.size > 25 * 1024 * 1024)
  if (oversized.length > 0) {
    return { accepted: [], error: '每張照片大小不可超過 25MB' }
  }

  if (remaining <= 0) {
    return { accepted: [], error: '已達照片數量上限' }
  }

  const accepted = files.slice(0, remaining)
  return {
    accepted,
    error: accepted.length < files.length ? `最多只能再選擇 ${remaining} 張照片` : '',
  }
}

function appendPendingPhotos(target: PendingPhoto[], files: File[]) {
  target.push(...files.map(file => ({
    file,
    previewUrl: URL.createObjectURL(file),
  })))
}

function handleCreatePhotos(event: Event) {
  const result = validateImages(
    selectedImageFiles(event),
    6 - createForm.retainedPhotoFileIds.length - createForm.photos.length,
  )
  createError.value = result.error
  appendPendingPhotos(createForm.photos, result.accepted)
}

function getCommentEditDraft(commentId: string): CommentEditDraft {
  if (!commentEditDrafts[commentId]) {
    commentEditDrafts[commentId] = {
      message: '',
      retainedPhotoFileIds: [],
      photos: [],
      error: '',
      submitting: false,
    }
  }

  return commentEditDrafts[commentId]
}

function startCommentEdit(comment: AnomalyComment) {
  if (editingCommentId.value && editingCommentId.value !== comment.id) {
    cancelCommentEdit(editingCommentId.value)
  }

  const draft = getCommentEditDraft(comment.id)
  releasePhotos(draft.photos)
  draft.message = comment.message ?? ''
  draft.retainedPhotoFileIds = [...comment.photoFileIds]
  draft.photos = []
  draft.error = ''
  draft.submitting = false
  editingCommentId.value = comment.id
}

function cancelCommentEdit(commentId: string) {
  const draft = getCommentEditDraft(commentId)
  if (draft.submitting) return

  releasePhotos(draft.photos)
  draft.photos = []
  draft.retainedPhotoFileIds = []
  draft.error = ''
  if (editingCommentId.value === commentId) editingCommentId.value = null
}

function handleCommentEditPhotos(commentId: string, event: Event) {
  const draft = getCommentEditDraft(commentId)
  const result = validateImages(
    selectedImageFiles(event),
    4 - draft.retainedPhotoFileIds.length - draft.photos.length,
  )
  draft.error = result.error
  appendPendingPhotos(draft.photos, result.accepted)
}

function handleCommentPhotos(recordId: string, event: Event) {
  const draft = getCommentDraft(recordId)
  const result = validateImages(selectedImageFiles(event), 4 - draft.photos.length)
  draft.error = result.error
  appendPendingPhotos(draft.photos, result.accepted)
}

function removePhoto(photos: PendingPhoto[], index: number) {
  const [photo] = photos.splice(index, 1)
  if (photo) URL.revokeObjectURL(photo.previewUrl)
}

function removeRetainedPhoto(fileIds: string[], index: number) {
  fileIds.splice(index, 1)
}

async function uploadPhotos(photos: PendingPhoto[]): Promise<string[]> {
  const uploads = await Promise.all(photos.map(async ({ file }) => {
    const formData = new FormData()
    formData.append('file', file)

    const uploaded = await $fetch<{ id?: string; fileId?: string }>('/api/upload', {
      method: 'POST',
      body: formData,
    })
    const fileId = uploaded.id ?? uploaded.fileId

    if (!fileId) throw new Error('照片上傳完成，但未取得檔案編號')
    return fileId
  }))

  return uploads
}

function responseMessage(cause: unknown, fallback: string) {
  const failure = cause as any
  return failure?.data?.message || failure?.message || fallback
}

async function submitRecord() {
  if (!createForm.subject.trim() || !createForm.location.trim() || !createForm.description.trim()) {
    createError.value = '請填寫主旨、選擇發生場地並填寫異常內容'
    return
  }

  createSubmitting.value = true
  createError.value = ''

  try {
    const uploadedPhotoFileIds = await uploadPhotos(createForm.photos)
    const photoFileIds = [...createForm.retainedPhotoFileIds, ...uploadedPhotoFileIds]

    await $fetch(editingRecordId.value ? `${endpoint.value}/${editingRecordId.value}` : endpoint.value, {
      method: editingRecordId.value ? 'PUT' : 'POST',
      body: {
        occurredOn: createForm.occurredOn,
        occurredTime: createForm.occurredTime,
        subject: createForm.subject.trim(),
        location: createForm.location.trim(),
        description: createForm.description.trim(),
        photoFileIds,
      },
    })

    releasePhotos(createForm.photos)
    resetCreateForm()
    editingRecordId.value = null
    isCreateOpen.value = false
    await refresh()
  }
  catch (cause) {
    createError.value = responseMessage(cause, editingRecordId.value ? '編輯活動異常紀錄失敗' : '新增活動異常紀錄失敗')
  }
  finally {
    createSubmitting.value = false
  }
}

async function submitCommentEdit(recordId: string, commentId: string) {
  const draft = getCommentEditDraft(commentId)
  if (!draft.message.trim() && draft.retainedPhotoFileIds.length === 0 && draft.photos.length === 0) {
    draft.error = '請輸入歷程內容或選擇照片'
    return
  }

  draft.submitting = true
  draft.error = ''

  try {
    const uploadedPhotoFileIds = await uploadPhotos(draft.photos)
    const updatedComment = await $fetch<AnomalyComment>(`${endpoint.value}/${recordId}/comments/${commentId}`, {
      method: 'PUT',
      body: {
        message: draft.message.trim() || null,
        photoFileIds: [...draft.retainedPhotoFileIds, ...uploadedPhotoFileIds],
      },
    })

    const record = data.value?.records.find(item => item.id === recordId)
    const commentIndex = record?.comments.findIndex(comment => comment.id === commentId) ?? -1
    if (record && commentIndex >= 0) {
      record.comments.splice(commentIndex, 1, updatedComment)
    }

    releasePhotos(draft.photos)
    draft.photos = []
    editingCommentId.value = null
  }
  catch (cause) {
    draft.error = responseMessage(cause, '編輯歷程記錄失敗')
  }
  finally {
    draft.submitting = false
  }
}

async function submitComment(recordId: string) {
  const draft = getCommentDraft(recordId)
  if (!draft.message.trim() && draft.photos.length === 0) {
    draft.error = '請輸入歷程內容或選擇照片'
    return
  }

  draft.submitting = true
  draft.error = ''

  try {
    const photoFileIds = await uploadPhotos(draft.photos)

    const createdComment = await $fetch<AnomalyComment>(`${endpoint.value}/${recordId}/comments`, {
      method: 'POST',
      body: {
        message: draft.message.trim() || null,
        photoFileIds,
      },
    })

    const record = data.value?.records.find(item => item.id === recordId)
    record?.comments.push(createdComment)

    releasePhotos(draft.photos)
    draft.message = ''
    draft.photos = []
  }
  catch (cause) {
    draft.error = responseMessage(cause, '新增歷程記錄失敗')
  }
  finally {
    draft.submitting = false
  }
}

function photoUrl(fileId: string) {
  return `/api/files/${encodeURIComponent(fileId)}/download`
}

function formatCreatedAt(value: string | null) {
  if (!value) return ''

  const date = new Date(value)
  if (Number.isNaN(date.getTime())) return value

  return new Intl.DateTimeFormat('zh-TW', {
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
  }).format(date)
}

onBeforeUnmount(() => {
  releasePhotos(createForm.photos)
  Object.values(commentDrafts).forEach(draft => releasePhotos(draft.photos))
  Object.values(commentEditDrafts).forEach(draft => releasePhotos(draft.photos))
})
</script>

<template>
  <div>
    <div class="mb-6 flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between">
      <div>
        <NuxtLink
          :to="backRoute"
          class="mb-2 inline-flex items-center gap-1 text-sm text-gray-500 hover:text-gray-700"
        >
          <LucideArrowLeft class="h-4 w-4" />
          返回活動詳情
        </NuxtLink>
        <h1 class="text-2xl font-bold text-gray-900">活動異常紀錄</h1>
        <p class="mt-1 text-sm text-gray-500">
          {{ data?.activity.name || '未命名活動' }}
          <template v-if="data?.activity.organizationName"> · {{ data.activity.organizationName }}</template>
        </p>
      </div>

      <button
        v-if="canContribute"
        type="button"
        class="inline-flex items-center justify-center gap-2 rounded-lg bg-teal-700 px-4 py-2 text-sm font-medium text-white shadow-sm hover:bg-teal-800"
        @click="openCreateModal"
      >
        <LucidePlus class="h-4 w-4" />
        新增異常紀錄
      </button>
    </div>

    <div v-if="status === 'pending'" class="flex justify-center py-16">
      <LucideLoader2 class="h-8 w-8 animate-spin text-teal-700" />
    </div>

    <div v-else-if="error" class="rounded-xl border border-red-200 bg-red-50 p-6 text-sm text-red-700">
      活動異常紀錄載入失敗，請稍後再試。
    </div>

    <div v-else-if="!data?.records.length" class="rounded-xl border-2 border-dashed border-gray-200 bg-white p-12 text-center">
      <LucideMessageSquareWarning class="mx-auto h-12 w-12 text-gray-300" />
      <p class="mt-4 font-medium text-gray-700">目前沒有活動異常紀錄</p>
      <p class="mt-1 text-sm text-gray-500">若現場發生異常，可透過右上方按鈕建立第一筆紀錄。</p>
    </div>

    <div v-else class="space-y-3">
      <article
        v-for="record in data.records"
        :key="record.id"
        class="overflow-hidden rounded-xl border border-gray-200 bg-white shadow-sm"
      >
        <button
          type="button"
          :aria-expanded="expandedRecordId === record.id"
          :aria-controls="`anomaly-record-${record.id}`"
          class="flex w-full cursor-pointer items-start justify-between gap-4 p-5 text-left"
          @click="toggleRecord(record.id)"
        >
          <div class="flex min-w-0 items-start gap-3">
            <div class="rounded-full bg-amber-50 p-2 text-amber-600">
              <LucideTriangleAlert class="h-5 w-5" />
            </div>
            <div class="min-w-0">
              <div class="flex flex-wrap items-center gap-x-2 gap-y-1">
                <h2 class="truncate font-semibold text-gray-900">{{ record.subject }}</h2>
                <span class="rounded-full bg-teal-50 px-2 py-0.5 text-xs text-teal-700">
                  {{ record.location }}
                </span>
                <span class="rounded-full bg-gray-100 px-2 py-0.5 text-xs text-gray-600">
                  {{ record.comments.length }} 筆歷程
                </span>
                <span v-if="record.photoFileIds.length" class="inline-flex items-center gap-1 text-xs text-gray-500">
                  <LucideImage class="h-3.5 w-3.5" />
                  {{ record.photoFileIds.length }} 張照片
                </span>
              </div>
              <p class="mt-1 text-xs text-gray-500">
                {{ record.occurredOn }} {{ record.occurredTime }} · {{ record.creator.name }} 建立
              </p>
              <p class="mt-2 line-clamp-1 text-sm text-gray-600">{{ record.description }}</p>
            </div>
          </div>
          <LucideChevronDown
            class="mt-1 h-5 w-5 shrink-0 text-gray-400 transition-transform duration-300 motion-reduce:transition-none"
            :class="{ 'rotate-180': expandedRecordId === record.id }"
          />
        </button>

        <div
          :id="`anomaly-record-${record.id}`"
          class="grid transition-[grid-template-rows] duration-300 ease-in-out motion-reduce:transition-none"
          :class="expandedRecordId === record.id ? 'grid-rows-[1fr]' : 'grid-rows-[0fr]'"
        >
          <div class="min-h-0 overflow-hidden">
            <div class="border-t border-gray-100">
          <article class="p-5">
            <div class="flex items-start justify-between gap-4">
              <div class="flex items-center gap-3">
                <div class="flex h-10 w-10 items-center justify-center rounded-full bg-teal-100 font-semibold text-teal-700">
                  {{ record.creator.name.slice(0, 1) }}
                </div>
                <div>
                  <p class="text-sm font-semibold text-gray-900">{{ record.creator.name }}</p>
                  <p class="text-xs text-gray-500">{{ formatCreatedAt(record.createdAt) }}</p>
                </div>
              </div>
              <button
                v-if="record.canEdit"
                type="button"
                class="inline-flex items-center gap-1 rounded-lg px-3 py-2 text-sm font-medium text-gray-500 hover:bg-gray-100 hover:text-gray-700"
                @click="openEditModal(record)"
              >
                <LucidePencil class="h-4 w-4" />
                編輯
              </button>
            </div>

            <h3 class="mt-4 font-semibold text-gray-900">{{ record.subject }}</h3>
            <p class="mt-4 whitespace-pre-wrap text-sm leading-6 text-gray-700">{{ record.description }}</p>

            <div v-if="record.photoFileIds.length" class="mt-4 grid grid-cols-2 gap-2 sm:grid-cols-3 lg:grid-cols-4">
              <button
                v-for="fileId in record.photoFileIds"
                :key="fileId"
                type="button"
                class="group/photo relative overflow-hidden rounded-lg border border-gray-200 bg-gray-50 focus:outline-none focus:ring-2 focus:ring-teal-500 focus:ring-offset-2"
                aria-label="放大檢視活動異常照片"
                @click="openPhotoPreview(photoUrl(fileId), '活動異常照片')"
              >
                <img
                  :src="photoUrl(fileId)"
                  alt="活動異常照片"
                  class="aspect-square h-full w-full object-cover transition-transform group-hover/photo:scale-105"
                />
                <span class="absolute bottom-2 right-2 flex h-8 w-8 items-center justify-center rounded-full bg-gray-950/70 text-white opacity-90 shadow-sm transition group-hover/photo:bg-gray-950">
                  <LucideMaximize2 class="h-4 w-4" />
                </span>
              </button>
            </div>
          </article>

          <section class="border-t border-gray-100 bg-gray-50/70 p-5">
            <h3 class="text-sm font-semibold text-gray-900">歷程記錄（{{ record.comments.length }}）</h3>

            <div v-if="record.comments.length" class="mt-4 space-y-4">
              <article
                v-for="comment in record.comments"
                :key="comment.id"
                class="flex items-start gap-3"
                :class="{ 'flex-row-reverse': isOwnComment(comment) }"
              >
                <div
                  class="flex h-9 w-9 shrink-0 items-center justify-center rounded-full text-sm font-semibold"
                  :class="isOwnComment(comment) ? 'bg-teal-600 text-white' : 'bg-gray-200 text-gray-600'"
                >
                  {{ comment.creator.name.slice(0, 1) }}
                </div>
                <div
                  class="min-w-0 max-w-[85%] rounded-2xl px-4 py-3 shadow-sm ring-1 sm:max-w-[75%]"
                  :class="isOwnComment(comment)
                    ? 'rounded-tr-md bg-teal-100 ring-teal-200'
                    : 'rounded-tl-md bg-white ring-gray-100'"
                >
                  <div
                    class="flex flex-wrap items-start justify-between gap-2"
                    :class="{ 'flex-row-reverse': isOwnComment(comment) }"
                  >
                    <p class="text-sm font-semibold" :class="isOwnComment(comment) ? 'text-teal-900' : 'text-gray-900'">
                      {{ comment.creator.name }}<span v-if="isOwnComment(comment)" class="ml-1 text-xs font-medium text-teal-700">（你）</span>
                    </p>
                    <div class="flex items-center gap-2">
                      <p class="text-xs" :class="isOwnComment(comment) ? 'text-teal-700/70' : 'text-gray-400'">{{ formatCreatedAt(comment.createdAt) }}</p>
                      <button
                        v-if="comment.canEdit && editingCommentId !== comment.id"
                        type="button"
                        class="inline-flex items-center gap-1 rounded-md px-2 py-1 text-xs font-medium"
                        :class="isOwnComment(comment)
                          ? 'text-teal-700 hover:bg-teal-200 hover:text-teal-900'
                          : 'text-gray-500 hover:bg-gray-100 hover:text-gray-700'"
                        @click="startCommentEdit(comment)"
                      >
                        <LucidePencil class="h-3.5 w-3.5" />
                        編輯
                      </button>
                    </div>
                  </div>

                  <form
                    v-if="editingCommentId === comment.id"
                    class="mt-3"
                    @submit.prevent="submitCommentEdit(record.id, comment.id)"
                  >
                    <textarea
                      v-model="getCommentEditDraft(comment.id).message"
                      rows="3"
                      maxlength="2000"
                      class="w-full resize-y rounded-lg border border-gray-300 px-3 py-2 text-sm focus:border-teal-500 focus:outline-none focus:ring-1 focus:ring-teal-500"
                    />

                    <div
                      v-if="getCommentEditDraft(comment.id).retainedPhotoFileIds.length || getCommentEditDraft(comment.id).photos.length"
                      class="mt-3 flex flex-wrap gap-2"
                    >
                      <div
                        v-for="(fileId, photoIndex) in getCommentEditDraft(comment.id).retainedPhotoFileIds"
                        :key="fileId"
                        class="relative"
                      >
                        <img :src="photoUrl(fileId)" alt="歷程照片" class="h-20 w-20 rounded-lg border border-gray-200 object-cover" />
                        <button
                          type="button"
                          class="absolute -right-1 -top-1 rounded-full bg-gray-900 p-1 text-white shadow"
                          aria-label="移除照片"
                          @click="removeRetainedPhoto(getCommentEditDraft(comment.id).retainedPhotoFileIds, photoIndex)"
                        >
                          <LucideX class="h-3 w-3" />
                        </button>
                      </div>
                      <div
                        v-for="(photo, photoIndex) in getCommentEditDraft(comment.id).photos"
                        :key="photo.previewUrl"
                        class="relative"
                      >
                        <img :src="photo.previewUrl" alt="待上傳歷程照片" class="h-20 w-20 rounded-lg border border-gray-200 object-cover" />
                        <button
                          type="button"
                          class="absolute -right-1 -top-1 rounded-full bg-gray-900 p-1 text-white shadow"
                          aria-label="移除照片"
                          @click="removePhoto(getCommentEditDraft(comment.id).photos, photoIndex)"
                        >
                          <LucideX class="h-3 w-3" />
                        </button>
                      </div>
                    </div>

                    <p v-if="getCommentEditDraft(comment.id).error" class="mt-2 text-sm text-red-600">
                      {{ getCommentEditDraft(comment.id).error }}
                    </p>

                    <div class="mt-3 flex flex-wrap items-center justify-between gap-2">
                      <div>
                        <label
                          :for="`edit-comment-photos-${comment.id}`"
                          class="inline-flex cursor-pointer items-center gap-1 rounded-md px-2 py-1.5 text-xs font-medium text-gray-600 hover:bg-gray-100"
                        >
                          <LucideImagePlus class="h-3.5 w-3.5" />
                          加入照片
                        </label>
                        <input
                          :id="`edit-comment-photos-${comment.id}`"
                          type="file"
                          accept="image/jpeg,image/png,image/gif,image/webp"
                          multiple
                          class="hidden"
                          @change="handleCommentEditPhotos(comment.id, $event)"
                        />
                      </div>
                      <div class="flex items-center gap-2">
                        <button
                          type="button"
                          class="rounded-md border border-gray-300 px-3 py-1.5 text-xs font-medium text-gray-600 hover:bg-gray-50"
                          @click="cancelCommentEdit(comment.id)"
                        >
                          取消
                        </button>
                        <button
                          type="submit"
                          :disabled="getCommentEditDraft(comment.id).submitting"
                          class="inline-flex items-center gap-1 rounded-md bg-teal-700 px-3 py-1.5 text-xs font-medium text-white hover:bg-teal-800 disabled:opacity-50"
                        >
                          <LucideLoader2 v-if="getCommentEditDraft(comment.id).submitting" class="h-3.5 w-3.5 animate-spin" />
                          儲存修改
                        </button>
                      </div>
                    </div>
                  </form>

                  <template v-else>
                    <p
                      v-if="comment.message"
                      class="mt-1 whitespace-pre-wrap text-sm leading-6"
                      :class="isOwnComment(comment) ? 'text-teal-950' : 'text-gray-700'"
                    >
                      {{ comment.message }}
                    </p>
                    <div v-if="comment.photoFileIds.length" class="mt-3 grid grid-cols-2 gap-2 sm:grid-cols-4">
                      <button
                        v-for="fileId in comment.photoFileIds"
                        :key="fileId"
                        type="button"
                        class="group/photo relative overflow-hidden rounded-lg border border-gray-200 focus:outline-none focus:ring-2 focus:ring-teal-500 focus:ring-offset-2"
                        aria-label="放大檢視歷程照片"
                        @click="openPhotoPreview(photoUrl(fileId), '歷程記錄照片')"
                      >
                        <img :src="photoUrl(fileId)" alt="歷程照片" class="aspect-square h-full w-full object-cover transition-transform group-hover/photo:scale-105" />
                        <span class="absolute bottom-2 right-2 flex h-7 w-7 items-center justify-center rounded-full bg-gray-950/70 text-white shadow-sm">
                          <LucideMaximize2 class="h-3.5 w-3.5" />
                        </span>
                      </button>
                    </div>
                  </template>
                  </div>
              </article>
            </div>

            <form v-if="canContribute" class="mt-5 border-t border-gray-200 pt-4" @submit.prevent="submitComment(record.id)">
              <textarea
                v-model="getCommentDraft(record.id).message"
                rows="2"
                maxlength="2000"
                placeholder="新增這筆活動異常的處理歷程⋯⋯"
                class="w-full resize-y rounded-xl border border-gray-300 bg-white px-3 py-2 text-sm focus:border-teal-500 focus:outline-none focus:ring-1 focus:ring-teal-500"
              />

              <div v-if="getCommentDraft(record.id).photos.length" class="mt-3 flex flex-wrap gap-2">
                <div
                  v-for="(photo, photoIndex) in getCommentDraft(record.id).photos"
                  :key="photo.previewUrl"
                  class="relative"
                >
                  <img :src="photo.previewUrl" alt="待上傳歷程照片" class="h-20 w-20 rounded-lg border border-gray-200 object-cover" />
                  <button
                    type="button"
                    class="absolute -right-1 -top-1 rounded-full bg-gray-900 p-1 text-white shadow"
                    aria-label="移除照片"
                    @click="removePhoto(getCommentDraft(record.id).photos, photoIndex)"
                  >
                    <LucideX class="h-3 w-3" />
                  </button>
                </div>
              </div>

              <p v-if="getCommentDraft(record.id).error" class="mt-2 text-sm text-red-600">
                {{ getCommentDraft(record.id).error }}
              </p>

              <div class="mt-3 flex flex-wrap items-center justify-between gap-3">
                <label
                  :for="`comment-photos-${record.id}`"
                  class="inline-flex cursor-pointer items-center gap-2 rounded-lg px-3 py-2 text-sm font-medium text-gray-600 hover:bg-gray-100"
                >
                  <LucideImagePlus class="h-4 w-4" />
                  加入照片
                </label>
                <input
                  :id="`comment-photos-${record.id}`"
                  type="file"
                  accept="image/jpeg,image/png,image/gif,image/webp"
                  multiple
                  class="hidden"
                  @change="handleCommentPhotos(record.id, $event)"
                />

                <button
                  type="submit"
                  :disabled="getCommentDraft(record.id).submitting"
                  class="inline-flex items-center gap-2 rounded-lg bg-teal-700 px-4 py-2 text-sm font-medium text-white hover:bg-teal-800 disabled:cursor-not-allowed disabled:opacity-50"
                >
                  <LucideLoader2 v-if="getCommentDraft(record.id).submitting" class="h-4 w-4 animate-spin" />
                  <LucideSend v-else class="h-4 w-4" />
                  新增歷程
                </button>
              </div>
            </form>
              </section>
            </div>
          </div>
        </div>
      </article>
    </div>

    <Teleport to="body">
      <Transition name="modal-fade">
        <div
          v-if="isCreateOpen"
          class="fixed inset-0 z-50 flex items-center justify-center bg-gray-950/55 p-4"
          role="dialog"
          aria-modal="true"
          aria-labelledby="create-anomaly-title"
          tabindex="-1"
          @click.self="closeCreateModal"
          @keydown.esc="closeCreateModal"
        >
          <form class="max-h-[90vh] w-full max-w-2xl overflow-y-auto rounded-xl bg-white shadow-2xl" @submit.prevent="submitRecord">
            <div class="sticky top-0 z-10 flex items-start justify-between border-b border-gray-100 bg-white px-5 py-4">
              <div>
                <h2 id="create-anomaly-title" class="text-lg font-semibold text-gray-900">
                  {{ editingRecordId ? '編輯活動異常紀錄' : '新增活動異常紀錄' }}
                </h2>
                <p class="mt-1 text-sm text-gray-500">填寫主旨、發生時間、地點、現況及照片。</p>
              </div>
              <button
                type="button"
                class="rounded-md p-2 text-gray-400 hover:bg-gray-100 hover:text-gray-600"
                aria-label="關閉"
                @click="closeCreateModal"
              >
                <LucideX class="h-5 w-5" />
              </button>
            </div>

            <div class="space-y-5 p-5">
              <label class="block">
                <span class="mb-1 block text-sm font-medium text-gray-700">主旨</span>
                <input
                  v-model="createForm.subject"
                  type="text"
                  maxlength="255"
                  required
                  placeholder="例如：一號倉庫空調設備異常"
                  class="w-full rounded-lg border border-gray-300 px-3 py-2 text-sm focus:border-teal-500 focus:outline-none focus:ring-1 focus:ring-teal-500"
                />
              </label>

              <div class="grid gap-4 sm:grid-cols-2">
                <label class="block">
                  <span class="mb-1 block text-sm font-medium text-gray-700">發生日期</span>
                  <FormDateInput
                    v-model="createForm.occurredOn"
                    required
                    class="w-full"
                  />
                </label>
                <label class="block">
                  <span class="mb-1 block text-sm font-medium text-gray-700">發生時間</span>
                  <input
                    v-model="createForm.occurredTime"
                    type="time"
                    required
                    class="w-full rounded-lg border border-gray-300 px-3 py-2 text-sm focus:border-teal-500 focus:outline-none focus:ring-1 focus:ring-teal-500"
                  />
                </label>
              </div>

              <fieldset>
                <legend class="text-sm font-medium text-gray-700">發生場地</legend>
                <p class="mt-1 text-xs text-gray-500">請從本活動已申請的場地中選擇。</p>

                <div class="mt-3 grid gap-3 sm:grid-cols-2">
                  <label
                    v-for="venue in locationOptions"
                    :key="venue.id"
                    class="flex cursor-pointer items-center gap-3 rounded-lg border px-4 py-3 transition-colors"
                    :class="createForm.location === venue.name
                      ? 'border-teal-500 bg-teal-50 text-teal-900'
                      : 'border-gray-200 bg-white text-gray-700 hover:border-teal-200'"
                  >
                    <input
                      v-model="createForm.location"
                      type="radio"
                      name="create-anomaly-location"
                      :value="venue.name"
                      required
                      class="h-4 w-4 border-gray-300 text-teal-700 focus:ring-teal-500"
                    />
                    <span class="text-sm font-medium">{{ venue.name }}</span>
                  </label>
                </div>

                <p v-if="!activityVenues.length" class="mt-3 rounded-lg bg-amber-50 px-3 py-2 text-sm text-amber-700">
                  本活動尚未設定申請場地，目前僅能選擇「其他」。
                </p>
              </fieldset>

              <label class="block">
                <span class="mb-1 block text-sm font-medium text-gray-700">異常內容</span>
                <textarea
                  v-model="createForm.description"
                  rows="5"
                  maxlength="5000"
                  required
                  placeholder="請描述現場狀況、已採取的處理方式或需要協助的事項⋯⋯"
                  class="w-full resize-y rounded-lg border border-gray-300 px-3 py-2 text-sm focus:border-teal-500 focus:outline-none focus:ring-1 focus:ring-teal-500"
                />
              </label>

              <div>
                <div class="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <p class="text-sm font-medium text-gray-700">照片</p>
                    <p class="text-xs text-gray-500">最多 6 張，每張上限 25MB。</p>
                  </div>
                  <label
                    for="create-anomaly-photos"
                    class="inline-flex cursor-pointer items-center gap-2 rounded-lg border border-gray-300 px-3 py-2 text-sm font-medium text-gray-600 hover:bg-gray-50"
                  >
                    <LucideImagePlus class="h-4 w-4" />
                    選擇照片
                  </label>
                  <input
                    id="create-anomaly-photos"
                    type="file"
                    accept="image/jpeg,image/png,image/gif,image/webp"
                    multiple
                    class="hidden"
                    @change="handleCreatePhotos"
                  />
                </div>

                <div
                  v-if="createForm.retainedPhotoFileIds.length || createForm.photos.length"
                  class="mt-3 grid grid-cols-2 gap-3 sm:grid-cols-3"
                >
                  <div
                    v-for="(fileId, photoIndex) in createForm.retainedPhotoFileIds"
                    :key="fileId"
                    class="group relative"
                  >
                    <img :src="photoUrl(fileId)" alt="異常照片" class="aspect-square w-full rounded-lg border border-gray-200 object-cover" />
                    <button
                      type="button"
                      class="absolute right-2 top-2 rounded-full bg-gray-900/80 p-1.5 text-white opacity-90 hover:opacity-100"
                      aria-label="移除照片"
                      @click="removeRetainedPhoto(createForm.retainedPhotoFileIds, photoIndex)"
                    >
                      <LucideX class="h-3.5 w-3.5" />
                    </button>
                  </div>
                  <div v-for="(photo, photoIndex) in createForm.photos" :key="photo.previewUrl" class="group relative">
                    <img :src="photo.previewUrl" alt="待上傳異常照片" class="aspect-square w-full rounded-lg border border-gray-200 object-cover" />
                    <button
                      type="button"
                      class="absolute right-2 top-2 rounded-full bg-gray-900/80 p-1.5 text-white opacity-90 hover:opacity-100"
                      aria-label="移除照片"
                      @click="removePhoto(createForm.photos, photoIndex)"
                    >
                      <LucideX class="h-3.5 w-3.5" />
                    </button>
                  </div>
                </div>
              </div>

              <p v-if="createError" class="rounded-lg bg-red-50 px-3 py-2 text-sm text-red-700">{{ createError }}</p>
            </div>

            <div class="sticky bottom-0 flex justify-end gap-2 border-t border-gray-100 bg-white px-5 py-4">
              <button
                type="button"
                class="rounded-lg border border-gray-300 px-4 py-2 text-sm font-medium text-gray-700 hover:bg-gray-50"
                @click="closeCreateModal"
              >
                取消
              </button>
              <button
                type="submit"
                :disabled="createSubmitting"
                class="inline-flex items-center gap-2 rounded-lg bg-teal-700 px-4 py-2 text-sm font-medium text-white hover:bg-teal-800 disabled:cursor-not-allowed disabled:opacity-50"
              >
                <LucideLoader2 v-if="createSubmitting" class="h-4 w-4 animate-spin" />
                <LucideSend v-else class="h-4 w-4" />
                {{ editingRecordId ? '儲存修改' : '發布紀錄' }}
              </button>
            </div>
          </form>
        </div>
      </Transition>

      <Transition name="modal-fade">
        <div
          v-if="photoPreview"
          ref="photoPreviewDialog"
          class="fixed inset-0 z-[80] flex items-center justify-center bg-gray-950/95 p-0 sm:p-8"
          role="dialog"
          aria-modal="true"
          aria-label="照片放大檢視"
          tabindex="-1"
          @click.self="closePhotoPreview"
          @keydown.esc="closePhotoPreview"
        >
          <div class="flex h-full w-full items-center justify-center sm:max-h-[90vh] sm:max-w-6xl" @click.self="closePhotoPreview">
            <img
              :src="photoPreview.src"
              :alt="photoPreview.alt"
              class="max-h-full max-w-full object-contain sm:rounded-xl sm:shadow-2xl"
            />
          </div>
          <button
            type="button"
            class="fixed right-3 top-3 flex h-11 w-11 items-center justify-center rounded-full bg-black/65 text-white shadow-lg backdrop-blur transition hover:bg-black/85 focus:outline-none focus:ring-2 focus:ring-white sm:right-6 sm:top-6"
            aria-label="關閉照片檢視"
            @click="closePhotoPreview"
          >
            <LucideX class="h-6 w-6" />
          </button>
        </div>
      </Transition>
    </Teleport>
  </div>
</template>
