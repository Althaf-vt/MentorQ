import React, { useState } from 'react'
import {
  Badge,
  Button,
  EmptyState,
  Modal,
  cardTiltHandlers,
} from '@/design-system'

export interface SessionMessageItem {
  author: 'student' | 'mentor' | string
  text: string
  at?: string | number
}

export interface SessionFeedbackData {
  rating: number
  comment?: string
}

export interface SessionNoteItem {
  id?: string
  title: string
  description?: string
  format?: string
  price?: number
  mentor?: string
}

export interface SessionDetailData {
  id: string
  title: string
  mentor?: string
  student?: string
  endedAt?: string | number | Date
  outcome?: string
  guidance?: string
  notes?: SessionNoteItem[]
  messages?: SessionMessageItem[]
  feedback?: SessionFeedbackData
}

export interface SessionDetailModalProps {
  isOpen: boolean
  onClose: () => void
  session: SessionDetailData | null
  isFeedbackLoading?: boolean
  isSessionError?: boolean
  isFeedbackError?: boolean
  showFeedback?: boolean
  onRetrySession?: () => void
  onRetryFeedback?: () => void
}

const detailTime = new Intl.DateTimeFormat('en-IN', {
  dateStyle: 'medium',
  timeStyle: 'short',
})

interface DetailContentProps {
  session: SessionDetailData
  onClose: () => void
  isFeedbackLoading?: boolean
  isSessionError?: boolean
  isFeedbackError?: boolean
  showFeedback?: boolean
  onRetrySession?: () => void
  onRetryFeedback?: () => void
}

const SessionDetailContent: React.FC<DetailContentProps> = ({
  session,
  onClose,
  isFeedbackLoading = false,
  isSessionError = false,
  isFeedbackError = false,
  showFeedback = true,
  onRetrySession,
  onRetryFeedback,
}) => {
  const [expandedNote, setExpandedNote] = useState(false)

  const endedDate = (() => {
    if (!session.endedAt) return new Date()
    const d = new Date(session.endedAt)
    return isNaN(d.getTime()) ? new Date() : d
  })()

  return (
    <>
      <Modal
        variant="ticket"
        glass
        className="session-detail"
        open={true}
        onOpenChange={(open) => {
          if (!open) onClose()
        }}
        title={session.title}
        ticketHeader={{
          label: <Badge tone="success">Completed</Badge>,
        }}
        description={
          <>
            {session.mentor || 'Mentor'} <span aria-hidden="true">&middot;</span>{' '}
            <time dateTime={endedDate.toISOString()}>
              {detailTime.format(endedDate)}
            </time>
          </>
        }
        actions={<Button onClick={onClose}>Done</Button>}
      >
        {/* Session load failure banner */}
        {isSessionError && (
          <div className="session-error-banner" role="alert">
            <h3>Couldn’t load session details</h3>
            <p>Showing ticket information only. Try again to load the archived session.</p>
            {onRetrySession && (
              <Button variant="secondary" onClick={onRetrySession}>
                Try again
              </Button>
            )}
          </div>
        )}

        {/* Outcome banner */}
        {session.outcome && (
          <div className="session-outcome">
            <h3>Outcome</h3>
            <p>{session.outcome}</p>
          </div>
        )}

        {/* Archived guidance note card */}
        {(session.guidance || (session.notes && session.notes.length > 0)) && (
          <div className="note-tilt-area" {...cardTiltHandlers}>
            <div className="mqds-tilt-surface note-tilt-surface">
              <article className="mentor-note" data-paid="false">
                <div className="note-art" aria-hidden="true">
                  <span className="note-art-circle" />
                  <span className="note-art-ellipse" />
                </div>
                <div className="note-copy">
                  <div className="note-meta">
                    <span>Guidance Note</span>
                    <strong>Archived</strong>
                  </div>
                  <h3>{session.notes?.[0]?.title || 'Mentor Guidance'}</h3>
                  <p>
                    {session.guidance ||
                      session.notes?.[0]?.description ||
                      'Session notes archived by mentor.'}
                  </p>
                  <small>{session.mentor || 'Mentor'}</small>
                  {expandedNote && (
                    <div
                      style={{
                        marginTop: 12,
                        padding: '10px 12px',
                        borderRadius: 8,
                        background: 'rgba(255, 255, 255, 0.45)',
                        color: 'var(--note-ink)',
                        fontSize: '0.85rem',
                        lineHeight: 1.5,
                        whiteSpace: 'pre-wrap',
                      }}
                    >
                      {session.guidance || session.notes?.[0]?.description}
                    </div>
                  )}
                </div>
                <button
                  type="button"
                  className="note-action"
                  aria-expanded={expandedNote}
                  onClick={() => setExpandedNote(!expandedNote)}
                >
                  <span>{expandedNote ? 'Collapse note' : 'Read full note'}</span>
                  <span aria-hidden="true">&rarr;</span>
                </button>
              </article>
            </div>
          </div>
        )}

        {/* Archived dark chat transcript */}
        <section className="session-archive" aria-labelledby="archive-title">
          <div className="live-chat-header">
            <h3 id="archive-title">Archived chat</h3>
            <span>Read only</span>
          </div>
          {session.messages && session.messages.length > 0 ? (
            <div
              className="live-thread"
              role="region"
              aria-label="Archived session messages"
              tabIndex={0}
            >
              {session.messages.map((msg, index) => {
                const msgTime = msg.at
                  ? typeof msg.at === 'number'
                    ? new Date(msg.at)
                    : new Date(String(msg.at))
                  : null
                const isValidTime = msgTime && !isNaN(msgTime.getTime())

                return (
                  <article
                    key={index}
                    className="live-message"
                    data-author={msg.author}
                  >
                    <div>
                      <strong>
                        {msg.author === 'mentor'
                          ? session.mentor || 'Mentor'
                          : 'You'}
                      </strong>
                      {isValidTime && (
                        <time dateTime={msgTime.toISOString()}>
                          {msgTime.toLocaleTimeString([], {
                            hour: '2-digit',
                            minute: '2-digit',
                          })}
                        </time>
                      )}
                    </div>
                    <p>{msg.text}</p>
                  </article>
                )
              })}
            </div>
          ) : (
            <div className="live-thread">
              <EmptyState compact title="No messages in this session." />
            </div>
          )}
        </section>

        {/* Feedback section (read-only history) */}
        {showFeedback && (
          <section className="session-feedback" aria-labelledby="feedback-title">
            <h3 id="feedback-title">Feedback</h3>
            {isFeedbackLoading ? (
              <p className="session-feedback-empty" role="status">
                Loading feedback…
              </p>
            ) : isFeedbackError ? (
              <div className="session-error-banner" role="alert">
                <p>Couldn’t load feedback.</p>
                {onRetryFeedback && (
                  <Button variant="secondary" onClick={onRetryFeedback}>
                    Try again
                  </Button>
                )}
              </div>
            ) : session.feedback ? (
              <div className="session-saved-feedback">
                <strong>{session.feedback.rating} / 5</strong>
                {session.feedback.comment && <p>{session.feedback.comment}</p>}
              </div>
            ) : isSessionError ? (
              <p className="session-feedback-empty">
                Feedback unavailable until the session details load.
              </p>
            ) : (
              <p className="session-feedback-empty">
                No feedback submitted for this session.
              </p>
            )}
          </section>
        )}
      </Modal>
    </>
  )
}

export const SessionDetailModal: React.FC<SessionDetailModalProps> = ({
  isOpen,
  onClose,
  session,
  isFeedbackLoading = false,
  isSessionError = false,
  isFeedbackError = false,
  showFeedback = true,
  onRetrySession,
  onRetryFeedback,
}) => {
  if (!isOpen || !session) return null

  return (
    <SessionDetailContent
      key={session.id}
      session={session}
      onClose={onClose}
      isFeedbackLoading={isFeedbackLoading}
      isSessionError={isSessionError}
      isFeedbackError={isFeedbackError}
      showFeedback={showFeedback}
      onRetrySession={onRetrySession}
      onRetryFeedback={onRetryFeedback}
    />
  )
}
