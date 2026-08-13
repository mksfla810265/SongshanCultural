export type NotificationType = 'success' | 'error' | 'warning' | 'info'

export interface Notification {
  id: string
  type: NotificationType
  title: string
  message: string
  duration: number
}

export const useNotificationStore = defineStore('notification', {
  state: () => ({
    notifications: [] as Notification[],
  }),

  actions: {
    add(type: NotificationType, title: string, message: string, duration = 5000) {
      const id = crypto.randomUUID()
      if (
        message.includes('案件已送交管理人員審核')
        || message.includes('退回承辦人員後才可再次調整')
      ) {
        useCaseClosureLockStore().show(message)
        return id
      }

      if (!message.trim()) return id

      const notification: Notification = { id, type, title, message, duration }
      this.notifications.push(notification)

      if (duration > 0) {
        setTimeout(() => {
          this.remove(id)
        }, duration)
      }

      return id
    },

    remove(id: string) {
      const index = this.notifications.findIndex((n) => n.id === id)
      if (index !== -1) {
        this.notifications.splice(index, 1)
      }
    },
  },
})
