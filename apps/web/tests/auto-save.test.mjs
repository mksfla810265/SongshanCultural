import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import test from 'node:test'
import ts from 'typescript'
import { computed, effectScope, isRef, nextTick, onScopeDispose, readonly, ref, watch } from 'vue'

const source = await readFile(new URL('../app/composables/useAutoSave.ts', import.meta.url), 'utf8')
const { outputText } = ts.transpileModule(source, {
  compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 },
})
const { useAutoSave } = new Function('vue', `
  const { computed, isRef, onScopeDispose, readonly, ref, watch } = vue
  const useRoute = () => ({ params: { id: '1' }, path: '/apply/1/basic-info' })
  const useApplicationEditState = () => ({ status: ref('success'), isSectionLocked: () => false })
  const useNotificationStore = () => ({ add: () => {} })
  const exports = {}
  ${outputText}
  return exports
`)({ computed, isRef, onScopeDispose, readonly, ref, watch })

function setupAutoSave(t) {
  t.mock.timers.enable({ apis: ['setTimeout', 'setInterval'] })
  const scope = effectScope()
  t.after(() => scope.stop())

  const data = ref({ title: 'Original' })
  const titles = []
  const pending = []
  const autoSave = scope.run(() => useAutoSave({
    data,
    saveFn: value => {
      titles.push(value.title)
      return new Promise(resolve => pending.push(resolve))
    },
    debounceMs: 20,
    intervalMs: 60_000,
  }))

  return { autoSave, data, scope, titles, pending }
}

test('an edit whose timer elapsed during a save is saved in a follow-up request', async (t) => {
  const { autoSave, data, titles, pending } = setupAutoSave(t)
  const firstSave = autoSave.saveNow()

  data.value.title = 'Edited during save'
  await nextTick()
  t.mock.timers.tick(20)
  assert.deepEqual(titles, ['Original'])

  pending.shift()()
  await firstSave
  assert.equal(autoSave.isDirty.value, true)

  t.mock.timers.tick(20)
  assert.deepEqual(titles, ['Original', 'Edited during save'])
  pending.shift()()
  await nextTick()
  assert.equal(autoSave.isDirty.value, false)
})

test('disposing an application form prevents a pending save from scheduling another', async (t) => {
  const { autoSave, data, scope, titles, pending } = setupAutoSave(t)
  const firstSave = autoSave.saveNow()

  data.value.title = 'Edited before leaving'
  await nextTick()
  t.mock.timers.tick(20)
  scope.stop()
  pending.shift()()
  await firstSave

  t.mock.timers.tick(60_000)
  assert.deepEqual(titles, ['Original'])
})
