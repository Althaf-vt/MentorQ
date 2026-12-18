export type TicketStatus = 'PENDING' | 'APPROVED' | 'REJECTED' | 'ACTIVE' | 'COMPLETED' | 'CANCELLED'

export interface TicketStatusHistory {
  status: string
  timestamp: string
  feedbackNote?: string
}

export interface Ticket {
  id: string
  studentId: string
  mentorId: string | null
  topic: string
  description: string
  requestedMinutes: number
  status: TicketStatus
  scheduledTime: string | null
  actualTimeSpentMinutes: number
  tags: string[]
  guidanceMessage: string | null
  statusHistory: TicketStatusHistory[]
  createdAt?: string
  updatedAt?: string
}

export type SessionStatus = 'ACTIVE' | 'COMPLETED' | 'TERMINATED'

export interface Session {
  _id: string
  ticket_id: string | Ticket
  mentor_id: string | { _id: string; fullName: string; email: string }
  student_id: string | { _id: string; fullName: string; email: string }
  started_at: string
  allocated_minutes: number
  extended_minutes: number
  ended_at?: string
  actual_duration_minutes?: number
  session_status: SessionStatus
  resolution_notes?: string
  createdAt: string
  updatedAt: string
}

export interface Message {
  _id: string
  session_id: string
  sender_id: string
  message_text: string
  sent_at: string
  read_status: boolean
  createdAt: string
  updatedAt: string
}

export type NotificationType = 'SYSTEM' | 'TICKET' | 'SESSION' | 'REVIEW'

export interface Notification {
  _id: string
  recipientId?: string
  role: string
  title: string
  message: string
  type: NotificationType
  isRead: boolean
  createdAt: string
  updatedAt: string
}

export interface Review {
  _id: string
  sessionId: string
  rating: number
  feedbackText: string
  studentId: string
  mentorId: string
  createdAt: string
  updatedAt: string
}
