import React, { useRef, useState } from 'react'
import {
  Badge,
  Button,
  EmptyState,
  Modal,
  darkTheme,
  lightTheme,
} from '@/design-system'

export interface TriageTicketItem {
  id: string
  title?: string
  topic?: string
  description?: string
  student?: string | { id?: string; fullName?: string; email?: string }
  studentId?: string | { id?: string; fullName?: string; email?: string }
  minutes?: number
  requestedMinutes?: number
  status?: string
  tags?: string[]
  createdAt?: string | number | Date
}

export interface MentorTriageWorkspaceProps {
  tickets: TriageTicketItem[]
  onClaim?: (ticketId: string) => Promise<void> | void
  onDecline?: (ticketId: string) => Promise<void> | void
  isClaiming?: boolean
  className?: string
}

export const MentorTriageWorkspace: React.FC<MentorTriageWorkspaceProps> = ({
  tickets = [],
  onClaim,
  onDecline,
  isClaiming = false,
  className = '',
}) => {
  const inboxHeading = useRef<HTMLHeadingElement>(null)
  const [selectedId, setSelectedId] = useState<string | null>(null)
  const [declineTarget, setDeclineTarget] = useState<TriageTicketItem | null>(null)
  const [statusMessage, setStatusMessage] = useState('')

  // Safe property helpers
  const getTicketId = (t: TriageTicketItem): string => {
    return t.id
  }

  const getTicketTopic = (t: TriageTicketItem): string => {
    return t.topic || t.title || 'Untitled request'
  }

  const getTicketDuration = (t: TriageTicketItem): number => {
    return t.requestedMinutes || t.minutes || 15
  }

  const getStudentName = (t: TriageTicketItem): string => {
    if (typeof t.student === 'string') return t.student
    if (t.student && typeof t.student === 'object' && 'fullName' in t.student && t.student.fullName) {
      return t.student.fullName
    }
    if (t.studentId && typeof t.studentId === 'object' && 'fullName' in t.studentId && t.studentId.fullName) {
      return t.studentId.fullName
    }
    return 'Student'
  }

  // Find selected ticket (or fallback to first)
  const selected = tickets.find((t) => getTicketId(t) === selectedId) ?? tickets[0] ?? null

  const handleClaim = async (ticket: TriageTicketItem) => {
    const id = getTicketId(ticket)
    if (!id) return
    try {
      await onClaim?.(id)
      setStatusMessage(`"${getTicketTopic(ticket)}" claimed and ready for focus session.`)
      requestAnimationFrame(() => inboxHeading.current?.focus())
    } catch {
      setStatusMessage('Failed to claim ticket. Please try again.')
    }
  }

  const handleDeclineConfirmed = async () => {
    if (!declineTarget) return
    const id = getTicketId(declineTarget)
    const topic = getTicketTopic(declineTarget)
    setDeclineTarget(null)
    try {
      await onDecline?.(id)
      setStatusMessage(`"${topic}" declined and removed from incoming queue.`)
      requestAnimationFrame(() => inboxHeading.current?.focus())
    } catch {
      setStatusMessage('Failed to decline ticket. Please try again.')
    }
  }

  return (
    <div className={`mentor-triage-workspace ${className}`}>
      {/* Status banner */}
      {statusMessage && (
        <p className="triage-status" role="status">
          {statusMessage}
        </p>
      )}

      {/* Split Triage Layout */}
      <div className="triage-layout">
        {/* Left: Dark Navy Inbox */}
        <section
          aria-label="Incoming requests"
          className="triage-inbox"
          data-mqds={darkTheme}
        >
          <h3 ref={inboxHeading} tabIndex={-1}>
            <span>Incoming requests</span>
            <span className="triage-count">{tickets.length}</span>
          </h3>

          {tickets.length > 0 ? (
            tickets.map((t) => {
              const tid = getTicketId(t)
              const topic = getTicketTopic(t)
              const duration = getTicketDuration(t)
              const isSelected = selected ? getTicketId(selected) === tid : false

              return (
                <button
                  key={tid}
                  type="button"
                  aria-pressed={isSelected}
                  onClick={() => {
                    setSelectedId(tid)
                  }}
                >
                  <strong>{topic}</strong>
                  <span>{duration} min</span>
                </button>
              )
            })
          ) : (
            <EmptyState
              title="No requests awaiting review"
              description="New student requests entering the queue will appear here."
            />
          )}
        </section>

        {/* Right: Warm Paper Detail Card */}
        {selected ? (
          <section
            className="triage-detail"
            aria-label="Selected request"
            data-mqds={lightTheme}
          >
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
              <Badge tone={selected.status === 'ACTIVE' ? 'info' : 'warning'}>
                {selected.status === 'ACTIVE' ? 'Active' : 'Awaiting review'}
              </Badge>
              {selected.tags && selected.tags.length > 0 && (
                <div className="flex gap-1 flex-wrap">
                  {selected.tags.map((tag) => (
                    <Badge key={tag} tone="neutral" style={{ fontSize: 11, fontFamily: 'var(--mqds-font-mono)' }}>
                      #{tag}
                    </Badge>
                  ))}
                </div>
              )}
            </div>

            <h3>{getTicketTopic(selected)}</h3>
            <p>
              {getStudentName(selected)}{' '}
              <span aria-hidden="true">&middot;</span>{' '}
              {getTicketDuration(selected)} min requested
            </p>

            {/* Description */}
            {selected.description && (
              <p
                style={{
                  marginTop: 12,
                  padding: '10px 12px',
                  borderRadius: 7,
                  background: 'rgba(218, 203, 231, 0.3)',
                  color: 'var(--mqds-ink)',
                  fontSize: '0.86rem',
                  lineHeight: 1.45,
                  whiteSpace: 'pre-wrap',
                }}
              >
                {selected.description}
              </p>
            )}

            {/* Triage Actions */}
            <div className="triage-actions">
              <Button
                variant="primary"
                onClick={() => handleClaim(selected)}
                disabled={isClaiming}
              >
                {isClaiming ? 'Claiming…' : 'Claim ticket'}{' '}
                <span aria-hidden="true">&rarr;</span>
              </Button>

              <Button
                variant="danger-subtle"
                className="triage-decline"
                onClick={() => setDeclineTarget(selected)}
              >
                Decline
              </Button>
            </div>
          </section>
        ) : (
          <section aria-label="No request selected">
            <EmptyState
              title="No request selected"
              description="Select a ticket from the inbox to review details and claim or decline it."
            />
          </section>
        )}
      </div>

      {/* Decline Confirmation Modal */}
      {declineTarget && (
        <Modal
          open={Boolean(declineTarget)}
          onOpenChange={(open) => {
            if (!open) setDeclineTarget(null)
          }}
          variant="danger"
          title="Decline this request?"
          description={`"${getTicketTopic(
            declineTarget
          )}" will be declined and the student will be notified.`}
          actions={
            <div className="grid grid-cols-2 gap-3 w-full">
              <Button
                variant="secondary"
                onClick={() => setDeclineTarget(null)}
              >
                Keep reviewing
              </Button>
              <Button
                variant="danger"
                onClick={handleDeclineConfirmed}
              >
                Decline request
              </Button>
            </div>
          }
        />
      )}
    </div>
  )
}
