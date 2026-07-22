<script setup lang="ts">
import 'quill/dist/quill.snow.css'

import type Quill from 'quill'

const props = withDefaults(defineProps<{
  modelValue: string
  disabled?: boolean
  placeholder?: string
}>(), {
  disabled: false,
  placeholder: '請輸入違規事由',
})

const emit = defineEmits<{
  'update:modelValue': [value: string]
}>()

const editorElement = ref<HTMLElement | null>(null)
let editor: Quill | null = null
let lastEmittedValue = ''

function currentHtml() {
  return editor?.getSemanticHTML().trim() ?? ''
}

function setEditorHtml(value: string) {
  if (!editor || value === currentHtml()) return

  editor.clipboard.dangerouslyPasteHTML(value || '')
}

onMounted(async () => {
  if (!editorElement.value) return

  const { default: QuillEditor } = await import('quill')
  editor = new QuillEditor(editorElement.value, {
    theme: 'snow',
    placeholder: props.placeholder,
    readOnly: props.disabled,
    formats: ['underline', 'bold', 'list'],
    modules: {
      toolbar: [
        ['underline', 'bold'],
        [
          { list: 'bullet' },
          { list: 'ordered' },
        ],
      ],
    },
  })

  setEditorHtml(props.modelValue)
  editor.on('text-change', (_delta, _oldDelta, source) => {
    if (!editor || source !== 'user') return

    const html = editor.getLength() <= 1 ? '' : currentHtml()
    lastEmittedValue = html
    emit('update:modelValue', html)
  })
})

watch(() => props.modelValue, (value) => {
  if (value === lastEmittedValue) return
  setEditorHtml(value)
})

watch(() => props.disabled, disabled => editor?.enable(!disabled))
</script>

<template>
  <div class="limited-quill-editor" :class="{ 'is-disabled': disabled }">
    <div ref="editorElement" />
  </div>
</template>

<style scoped>
.limited-quill-editor :deep(.ql-toolbar) {
  border-radius: 0.75rem 0.75rem 0 0;
  border-color: rgb(209 213 219);
  background: rgb(249 250 251);
}

.limited-quill-editor :deep(.ql-container) {
  border-radius: 0 0 0.75rem 0.75rem;
  border-color: rgb(209 213 219);
  font-family: inherit;
  font-size: 0.875rem;
}

.limited-quill-editor :deep(.ql-editor) {
  min-height: 200px;
  line-height: 1.75;
}

.limited-quill-editor:focus-within :deep(.ql-toolbar),
.limited-quill-editor:focus-within :deep(.ql-container) {
  border-color: rgb(20 184 166);
}

.limited-quill-editor.is-disabled {
  opacity: 0.65;
}
</style>
