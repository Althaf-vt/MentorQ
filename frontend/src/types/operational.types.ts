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

export type SessionStatus = 'ACTIVE' | 'COMPLETED' | 'ABANDONED'

export interface Session {
  id: string
  ticketId: string
  mentorId: string
  studentId: string
  startedAt: string
  allocatedMinutes: number
  extendedMinutes: number
  endedAt: string | null
  actualDurationMinutes: number
  sessionStatus: SessionStatus
  resolutionNotes: string | null
  createdAt?: string
  updatedAt?: string
}

export interface Message {
  id: string
  sessionId: string
  senderId: string
  messageText: string
  sentAt: string
  readStatus: boolean
  clientMessageId?: string
  createdAt?: string
  updatedAt?: string
}

export interface WebRtcOfferSignal {
  type: 'offer'
  sdp: RTCSessionDescriptionInit
}

export interface WebRtcAnswerSignal {
  type: 'answer'
  sdp: RTCSessionDescriptionInit
}

export interface WebRtcCandidateSignal {
  type: 'candidate'
  candidate: RTCIceCandidateInit
}

export type WebRtcSignal =
  | WebRtcOfferSignal
  | WebRtcAnswerSignal
  | WebRtcCandidateSignal

export interface WebRtcSignalPayload {
  sessionId: string
  data: WebRtcSignal
}

export interface WebRtcSignalEvent {
  senderId: string
  data: WebRtcSignal
}

export interface SessionEndedEvent {
  sessionId?: string
  resolutionNotes?: string
  endedByRole?: string
  endedByUserId?: string
}

export type NotificationType = 'SYSTEM' | 'TICKET' | 'SESSION' | 'REVIEW'

export interface Notification {
  id: string
  recipientId: string | null
  role: string
  title: string
  message: string
  type: NotificationType
  isRead: boolean
  createdAt?: string
  updatedAt?: string
}

export interface Review {
  id: string
  sessionId: string
  studentId: string
  mentorId: string
  rating: number
  feedbackText?: string
  createdAt?: string
  updatedAt?: string
}

export interface CreateReviewRequest {
  sessionId: string
  rating: number
  feedbackText?: string
}
