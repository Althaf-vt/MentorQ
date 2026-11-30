import { useEffect, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { useGetTicketByIdQuery, useGetQueuePositionQuery, useUpdateTicketStatusMutation } from '@/store/api/ticketApi'
import { socketService } from '@/services/socket.service'
import type { Ticket } from '@/types/operational.types'
import { Badge, Button, Card, EmptyState, Modal, Skeleton, TicketAction } from '@/design-system'

interface RequestDetailsModalProps {
  ticketId: string
  open: boolean
  onClose: () => void
  onAfterClose: () => void
}

export function RequestDetailsModal({ ticketId, open, onClose, onAfterClose }: RequestDetailsModalProps) {
  const { data: ticket, isLoading, refetch } = useGetTicketByIdQuery(ticketId)
  const { data: position, isUninitialized: positionSkipped, refetch: refetchPosition } = useGetQueuePositionQuery(ticketId, {
    skip: ticket?.status !== 'PENDING',
  })

  useEffect(() => {
    if (!open) return
    socketService.emit('joinTicket', ticketId)
    return () => { socketService.emit('leaveTicket', ticketId) }
  }, [open, ticketId])

  useEffect(() => {
    if (!open) return
    const refresh = () => {
      void refetch()
      if (!positionSkipped) void refetchPosition()
    }
    socketService.on('focus_mode_started', refresh)
    socketService.on('queueUpdate', refresh)
    socketService.on('sessionUpdate', refresh)
    return () => {
      socketService.off('focus_mode_started', refresh)
      socketService.off('queueUpdate', refresh)
      socketService.off('sessionUpdate', refresh)
    }
  }, [open, positionSkipped, refetch, refetchPosition])

  return (
    <Modal
      open={open}
      onOpenChange={(nextOpen) => { if (!nextOpen) onClose() }}
      onAfterClose={onAfterClose}
      title="Request details"
      className="request-details-dialog"
      glass
    >
      {ticket ? (
        <RequestDetails ticket={ticket} ticketId={ticketId} pos={position?.position ?? 1} onClose={onClose} />
      ) : isLoading ? (
        <Skeleton variant="ticket" label="Loading request details…" />
      ) : (
        <EmptyState
          title="Request Not Found"
          description="This request could not be found or has already expired."
          action={<Button onClick={onClose}>Done</Button>}
        />
      )}
    </Modal>
  )
}

function RequestDetails({ ticket, ticketId, pos, onClose }: {
  ticket: Ticket
  ticketId: string
  pos: number
  onClose: () => void
}) {
  const navigate = useNavigate()
  const [updateStatus, { isLoading: isCancelling, isError: cancellationFailed, reset: resetCancellation }] = useUpdateTicketStatusMutation()
  const [isCancelModalOpen, setIsCancelModalOpen] = useState(false)

  const currentTicketId = ticket._id || (ticket as { id?: string }).id || ticketId

  const waitMinutes = pos * 10

  const isQueued = ticket.status === 'PENDING'
  const isActive = ticket.status === 'ACTIVE' || ticket.status === 'APPROVED'
  const isCompleted = ticket.status === 'COMPLETED'
  const isCancelled = ticket.status === 'CANCELLED'
  const isClosed = isCancelled || isCompleted

  const ahead = isQueued ? Math.max(0, pos - 1) : 0

  const badgeTone: 'info' | 'warning' | 'success' | 'danger' | 'neutral' =
    isCancelled ? 'danger' : isActive ? 'success' : isCompleted ? 'info' : 'warning'

  const badgeLabel = isCancelled
    ? 'Cancelled'
    : isActive
    ? 'Session ready'
    : isCompleted
    ? 'Completed'
    : 'In queue'

  // Progress step states
  const stepMentorReview: 'complete' | 'current' | 'upcoming' =
    isQueued || isActive || isCompleted ? 'complete' : 'current'
  const stepInQueue: 'complete' | 'current' | 'upcoming' =
    isActive || isCompleted ? 'complete' : isQueued ? 'current' : 'upcoming'
  const stepSession: 'complete' | 'current' | 'upcoming' =
    isCompleted ? 'complete' : isActive ? 'current' : 'upcoming'

  return (
    <>

      {/* ── Dashboard-ticket stub Card (perforated ticket preview) ──── */}
      <Card
        className="lean-ticket-card"
        variant="ticket"
        interactive={isActive}
        actions={isActive && (
          <TicketAction onClick={() => navigate('/focus/' + currentTicketId)}>Join session</TicketAction>
        )}
        stub={
          <>
            <strong className="lean-stub-number">
              {isQueued ? `#${pos}` : isCancelled ? '—' : isCompleted ? '✓' : '→'}
            </strong>
            <span className="lean-stub-label">
              {isQueued
                ? 'in queue'
                : isCancelled
                ? 'cancelled'
                : isCompleted
                ? 'completed'
                : 'session ready'}
            </span>
            {isQueued && (
              <small className="lean-stub-meta">~{waitMinutes} min</small>
            )}
          </>
        }
      >
        {/* Body: horizontal layout (stamp left, content right) */}
        <div className="lean-ticket-body">
          <div className="lean-ticket-stamp" aria-hidden="true">{'</>'}</div>
          <div className="lean-ticket-details">
            <div className="lean-ticket-meta">
              <span>{ticket.requested_minutes || 15} min session</span>
            </div>
            <h3 className="lean-ticket-topic" title={ticket.topic}>{ticket.topic}</h3>
          </div>
        </div>
      </Card>

      {/* ── Detail card (request-detail-content laid out inline) ───── */}
      <Card
        variant="paper"
        className="request-detail"
      >
        {/* Header: title + badge + meta */}
        <div
          style={{
            display: 'flex',
            alignItems: 'flex-start',
            justifyContent: 'space-between',
            gap: 12,
            marginBottom: 16,
            paddingBottom: 16,
            borderBottom: '1px solid var(--request-detail-divider)',
          }}
        >
          <div>
            <p
              style={{
                margin: '0 0 4px',
                fontSize: '0.78rem',
                color: 'var(--mqds-muted)',
                fontFamily: 'var(--mqds-font-mono)',
                textTransform: 'uppercase',
                letterSpacing: '0.05em',
              }}
            >
              {ticket.requested_minutes || 15} min session
            </p>
            <h3
              style={{
                margin: 0,
                fontSize: 'clamp(1.1rem, 3vw, 1.4rem)',
                fontWeight: 700,
                color: 'var(--mqds-text)',
              }}
            >
              {ticket.topic}
            </h3>
          </div>
          <Badge tone={badgeTone}>{badgeLabel}</Badge>
        </div>

        {/* Detail content grid */}
        <div className="request-detail-content">

          {/* Queue facts — only when PENDING */}
          {isQueued && (
            <dl className="request-queue-facts">
              <div>
                <dt>Queue position</dt>
                <dd>#{pos}</dd>
              </div>
              <div>
                <dt>Estimated wait</dt>
                <dd>{pos === 1 ? 'Next in line' : `~${waitMinutes} min`}</dd>
              </div>
            </dl>
          )}

          {/* Summary paragraph */}
          <p className="request-detail-summary">
            {isCancelled
              ? 'You cancelled this request. It is no longer active.'
              : isCompleted
              ? 'Your session has been completed. Thank you for learning with MentorQ.'
              : isActive
              ? 'Your mentor is ready. Join your focus session now to get started.'
              : isQueued
              ? ahead === 0
                ? "You're next in line. Your mentor will claim your request shortly."
                : `${ahead} ${ahead === 1 ? 'session is' : 'sessions are'} ahead of you in the queue.`
              : 'Your request is awaiting mentor review.'}
          </p>

          {/* ACTIVE: session join banner */}
          {isActive && (
            <div
              style={{
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'space-between',
                gap: 12,
                padding: '12px 16px',
                borderRadius: 8,
                background: 'var(--mqds-primary)',
                color: '#fff9ef',
              }}
            >
              <span style={{ fontWeight: 600, fontSize: '0.9rem' }}>
                Your mentor is waiting in the focus room
              </span>
              <Button
                variant="primary"
                onClick={() => navigate(`/focus/${currentTicketId}`)}
                style={{ background: '#fff9ef', color: 'var(--mqds-primary)', fontWeight: 700 }}
              >
                Join session →
              </Button>
            </div>
          )}

          {/* COMPLETED: mentor guidance callout */}
          {isCompleted && ticket.guidance_message && (
            <div
              style={{
                padding: '14px 16px',
                border: '1px solid var(--request-detail-divider)',
                borderRadius: 8,
                background: 'var(--mqds-hover)',
              }}
            >
              <p
                style={{
                  margin: '0 0 6px',
                  fontSize: '0.78rem',
                  fontWeight: 650,
                  color: 'var(--mqds-muted)',
                  textTransform: 'uppercase',
                  letterSpacing: '0.05em',
                }}
              >
                Mentor guidance
              </p>
              <p
                style={{
                  margin: 0,
                  fontSize: '0.9rem',
                  lineHeight: 1.5,
                  color: 'var(--mqds-text)',
                  whiteSpace: 'pre-wrap',
                }}
              >
                {ticket.guidance_message}
              </p>
            </div>
          )}

          {/* Progress steps — not shown for cancelled */}
          {!isCancelled && (
            <ol className="request-progress" aria-label="Request progress">
              <li data-step="complete">
                Request sent <span>Completed</span>
              </li>
              <li
                data-step={stepMentorReview}
                aria-current={stepMentorReview === 'current' ? 'step' : undefined}
              >
                Mentor review{' '}
                <span>
                  {stepMentorReview === 'complete'
                    ? 'Approved'
                    : stepMentorReview === 'current'
                    ? 'Awaiting response'
                    : 'After acceptance'}
                </span>
              </li>
              <li
                data-step={stepInQueue}
                aria-current={stepInQueue === 'current' ? 'step' : undefined}
              >
                In queue{' '}
                <span>
                  {stepInQueue === 'complete'
                    ? 'Session started'
                    : stepInQueue === 'current'
                    ? 'Waiting for session'
                    : 'After approval'}
                </span>
              </li>
              <li
                data-step={stepSession}
                aria-current={stepSession === 'current' ? 'step' : undefined}
              >
                Focus session{' '}
                <span>
                  {stepSession === 'complete'
                    ? 'Completed'
                    : stepSession === 'current'
                    ? 'Live now'
                    : 'After queue'}
                </span>
              </li>
            </ol>
          )}

          {/* Cancelled meta */}
          {isCancelled && (
            <p className="request-detail-meta">Request cancelled</p>
          )}
        </div>

        {/* Footer actions */}
        <div
          style={{
            display: 'flex',
            gap: 12,
            marginTop: 20,
            paddingTop: 16,
            borderTop: '1px solid var(--request-detail-divider)',
            flexWrap: 'wrap',
          }}
        >
          {!isClosed && (
            <Button
              variant="danger-subtle"
              onClick={() => {
                resetCancellation()
                setIsCancelModalOpen(true)
              }}
              disabled={isCancelling}
            >
              Cancel request
            </Button>
          )}
          <Button onClick={onClose}>Done</Button>
        </div>
      </Card>

      {/* ── Cancel Confirmation Modal ────────────────────────────────── */}
      <Modal
        open={isCancelModalOpen}
        onOpenChange={setIsCancelModalOpen}
        variant="danger"
        title="Cancel this request?"
        description={
          isQueued
            ? "You'll lose your place in the queue. You can send a new request later."
            : 'Your mentor will no longer be able to review this request. You can send a new one later.'
        }
        actions={
          <div className="grid grid-cols-2 gap-3 w-full">
            <Button variant="secondary" onClick={() => setIsCancelModalOpen(false)}>
              Keep request
            </Button>
            <Button
              variant="danger"
              disabled={isCancelling}
              onClick={async () => {
                const result = await updateStatus({ id: currentTicketId, status: 'CANCELLED' })
                if ('error' in result) return
                setIsCancelModalOpen(false)
                onClose()
              }}
            >
              {isCancelling ? 'Cancelling…' : 'Cancel request'}
            </Button>
          </div>
        }
      >
        {cancellationFailed && <p role="alert" className="request-cancellation-error">Couldn’t cancel this request. Try again.</p>}
      </Modal>
    </>
  )
}
