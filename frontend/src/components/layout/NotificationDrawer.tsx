import React from 'react'
import {
  NotificationsDrawer,
  type NotificationItem,
} from '@/design-system'
import {
  useGetUserNotificationsQuery,
  useMarkNotificationAsReadMutation,
  useMarkAllNotificationsAsReadMutation,
} from '@/store/api/notificationApi'
import { useThemeStore } from '@/store/themeStore'
import type { Notification } from '@/types/operational.types'

interface NotificationDrawerProps {
  onClose: () => void
}

export const NotificationDrawer: React.FC<NotificationDrawerProps> = ({ onClose }) => {
  const theme = useThemeStore((state) => state.theme)
  const { data: notifications = [] } = useGetUserNotificationsQuery()
  const [markRead] = useMarkNotificationAsReadMutation()
  const [markAllRead] = useMarkAllNotificationsAsReadMutation()

  const items: NotificationItem[] = notifications.map((n: Notification) => ({
    id: n.id,
    title: n.title,
    description: n.message,
    at: n.createdAt ? new Date(n.createdAt).getTime() : 0,
    read: n.isRead,
  }))

  return (
    <div data-mqds={theme}>
      <NotificationsDrawer
        items={items}
        onClose={onClose}
        onRead={(id) => markRead(id)}
        onReadAll={() => markAllRead()}
      />
    </div>
  )
}
