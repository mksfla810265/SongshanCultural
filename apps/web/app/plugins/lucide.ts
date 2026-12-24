import * as lucide from 'lucide-vue-next'

export default defineNuxtPlugin((nuxtApp) => {
  for (const [key, value] of Object.entries(lucide)) {
    if (key.startsWith('Lucide') && value && (typeof value === 'object' || typeof value === 'function')) {
      nuxtApp.vueApp.component(key, value as never)
    }
  }
})
