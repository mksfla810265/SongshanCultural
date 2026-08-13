const DEFAULT_MESSAGE = '案件已送交管理人員審核，內容已鎖定；退回承辦人員後才可再次調整。'

export const useCaseClosureLockStore = defineStore('case-closure-lock', {
  state: () => ({
    visible: false,
    message: DEFAULT_MESSAGE,
  }),

  actions: {
    show(message?: string) {
      this.message = message?.trim() || DEFAULT_MESSAGE
      this.visible = true
    },

    close() {
      this.visible = false
    },
  },
})
