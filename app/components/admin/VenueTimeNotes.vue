<script setup lang="ts">
import { getVenueById, normalizeVenueId } from '~~/shared/constants/venues'

const props = defineProps<{
  dates?: Array<{ venueId?: string, venueName?: string, other?: string | null }> | null
  legacyNote?: string | null
}>()

const venueNotes = computed(() => {
  const groups = new Map<string, { name: string, notes: string[] }>()
  for (const row of props.dates ?? []) {
    const note = row.other
    if (!note?.trim()) continue
    const id = normalizeVenueId(row.venueId ?? '') || row.venueName || 'unknown'
    const group = groups.get(id) ?? { name: getVenueById(id)?.name || row.venueName || '未指定場地', notes: [] }
    if (!group.notes.includes(note)) group.notes.push(note)
    groups.set(id, group)
  }
  return [...groups.entries()].map(([id, group]) => ({ id, ...group }))
})
</script>

<template>
  <div v-if="venueNotes.length || legacyNote?.trim()" class="mt-5 border-t border-gray-100 pt-5">
    <h3 class="mb-3 text-sm font-semibold text-gray-900">各場地其他說明</h3>
    <div v-if="venueNotes.length" class="grid min-w-0 gap-3 lg:grid-cols-2">
      <section v-for="venue in venueNotes" :key="venue.id" class="min-w-0 overflow-hidden rounded-lg border border-teal-100">
        <h4 class="border-b border-teal-100 bg-teal-50 px-4 py-3 text-sm font-semibold text-teal-900">{{ venue.name }}</h4>
        <div class="space-y-3 p-4">
          <p v-for="(note, index) in venue.notes" :key="index" class="whitespace-pre-wrap break-words text-sm leading-6 text-gray-700 [overflow-wrap:anywhere]">{{ note }}</p>
        </div>
      </section>
    </div>
    <div v-else class="rounded-lg border border-gray-200 bg-gray-50 p-4">
      <p class="mb-2 text-xs text-gray-500">既有時間說明</p>
      <p class="whitespace-pre-wrap break-words text-sm leading-6 text-gray-700 [overflow-wrap:anywhere]">{{ legacyNote }}</p>
    </div>
  </div>
</template>
