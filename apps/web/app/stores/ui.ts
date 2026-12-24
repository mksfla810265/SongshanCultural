export const useUiStore = defineStore('ui', {
  state: () => ({
    sidebarCollapsed: false,
    locale: 'zh-TW',
  }),

  persist: {
    storage: piniaPluginPersistedstate.localStorage(),
  },
})
