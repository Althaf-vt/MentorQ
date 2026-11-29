import React, { useState } from 'react'
import { AlertCircle, Check } from 'lucide-react'
import { useCreateTicketMutation } from '@/store/api/ticketApi'
import { useToastStore } from '@/store/toastStore'
import { useForm } from 'react-hook-form'
import { zodResolver } from '@hookform/resolvers/zod'
import * as z from 'zod'
import {
  AnimatedTextField,
  Modal,
  Button,
  Select,
} from '@/design-system'

interface Props {
  isOpen: boolean
  onClose: () => void
  onSuccess?: () => void
}

const CATS = ['React', 'System Design', 'Database', 'API Design', 'DevOps', 'Frontend', 'Backend']
const DURATIONS = [5, 10, 15, 20, 30, 45, 60]

const ticketSchema = z.object({
  topic: z.string()
    .min(5, 'Topic must be at least 5 characters.')
    .max(100, 'Topic must be less than 100 characters.')
    .regex(/^[a-zA-Z].{2,}/, 'Topic must contain meaningful alphanumeric text.'),
  description: z.string()
    .min(15, 'Description must be at least 15 characters.')
    .max(1000, 'Description must be less than 1000 characters.')
    .regex(/[a-zA-Z]{3,}/, 'Description must be coherent prose.'),
  requested_minutes: z.number().min(5, 'Duration must be at least 5 minutes.'),
  tags: z.array(z.string().min(2).max(20).regex(/^[a-zA-Z0-9]+$/))
    .min(1, 'Please select at least 1 tag.')
    .max(5, 'You can select up to 5 tags.')
})

type TicketFormValues = z.infer<typeof ticketSchema>

export const TicketCreationModal: React.FC<Props> = ({ isOpen, onClose, onSuccess }) => {
  const showToast = useToastStore((state) => state.showToast)
  const [createTicket, { isLoading }] = useCreateTicketMutation()
  const [globalError, setGlobalError] = useState('')

  const { register, handleSubmit, formState: { errors }, watch, setValue, reset } = useForm<TicketFormValues>({
    resolver: zodResolver(ticketSchema),
    defaultValues: {
      topic: '',
      description: '',
      requested_minutes: 15,
      tags: ['React']
    }
  })

  const selectedTags = watch('tags')

  const toggleTag = (t: string) => {
    const current = selectedTags || []
    if (current.includes(t)) {
      setValue('tags', current.filter(x => x !== t), { shouldValidate: true })
    } else {
      if (current.length < 5) {
        setValue('tags', [...current, t], { shouldValidate: true })
      }
    }
  }

  const onSubmit = async (data: TicketFormValues) => {
    setGlobalError('')
    try {
      await createTicket(data).unwrap()
      showToast('Mentorship request submitted successfully!', 'success')
      reset()
      if (onSuccess) onSuccess()
      onClose()
    } catch (err: unknown) {
      const error = err as { data?: { message?: string | string[] } }
      const errMsg = error?.data?.message || 'Failed to submit ticket.'
      setGlobalError(Array.isArray(errMsg) ? errMsg.join(', ') : errMsg)
      showToast('Validation failed. Please check your inputs.', 'error')
    }
  }

  const handleModalClose = (open: boolean) => {
    if (!open) {
      onClose()
    }
  }

  return (
    <Modal
      open={isOpen}
      onOpenChange={handleModalClose}
      variant="ticket"
      glass
      className="session-request-dialog"
      ticketHeader={{
        leading: '→',
      }}
      title="Request a session"
      description="Describe your problem and enter the live mentorship queue."
    >
      {/* Global error banner uses valid design-system tokens */}
      {globalError && (
        <div
          className="flex items-center gap-2 p-3 mb-4 rounded-lg text-sm"
          style={{
            background: 'var(--mqds-warning-surface)',
            color: 'var(--mqds-danger)',
            border: '1px solid var(--mqds-danger-border)',
          }}
        >
          <AlertCircle className="w-4 h-4 shrink-0" />
          <span>{globalError}</span>
        </div>
      )}

      <form className="mqds-session-request-form" onSubmit={handleSubmit(onSubmit)}>
        <label className="mqds-request-row">
          <span>Topic</span>
          <AnimatedTextField>
            <input
              {...register('topic')}
              placeholder="What are you working on?"
              autoFocus
            />
          </AnimatedTextField>
          {errors.topic && (
            <span
              className="flex items-center gap-1 text-xs font-mono"
              style={{ color: 'var(--mqds-error)' }}
            >
              <AlertCircle className="w-3 h-3" /> {errors.topic.message}
            </span>
          )}
        </label>

        <label className="mqds-request-row">
          <span>Description</span>
          <AnimatedTextField>
            <textarea
              {...register('description')}
              className="mqds-overlay-composer"
              rows={3}
              placeholder="Describe your issue, what you've tried, and any relevant code snippets…"
            />
          </AnimatedTextField>
          {errors.description && (
            <span
              className="flex items-center gap-1 text-xs font-mono"
              style={{ color: 'var(--mqds-error)' }}
            >
              <AlertCircle className="w-3 h-3" /> {errors.description.message}
            </span>
          )}
        </label>

        <Select
          label="Duration"
          {...register('requested_minutes', { valueAsNumber: true })}
          error={errors.requested_minutes?.message}
        >
          {DURATIONS.map(m => (
            <option key={m} value={m}>{m} minutes</option>
          ))}
        </Select>

        <div className="mqds-request-row">
          <span className="mqds-request-tags-label">
            Tags{' '}
            <small>Select 1–5</small>
          </span>
          <div className="flex flex-wrap gap-2" role="group" aria-label="Tags">
            {CATS.map((c) => {
              const isSelected = selectedTags?.includes(c)
              return (
                <button
                  key={c}
                  type="button"
                  onClick={() => toggleTag(c)}
                  aria-pressed={isSelected}
                  className="mqds-request-tag"
                >
                  <span>{c}</span>
                  {isSelected && <Check className="w-3 h-3 stroke-[3]" />}
                </button>
              )
            })}
          </div>
          {errors.tags && (
            <span
              className="flex items-center gap-1 text-xs font-mono"
              style={{ color: 'var(--mqds-error)' }}
            >
              <AlertCircle className="w-3 h-3" /> {errors.tags.message}
            </span>
          )}
        </div>

        <div className="mqds-request-actions">
          <Button type="submit" disabled={isLoading}>
            {isLoading ? 'Submitting…' : 'Send request'}
          </Button>
        </div>
      </form>
    </Modal>
  )
}
