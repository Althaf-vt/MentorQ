import { useEffect, useRef, useState } from 'react'
import { useForm, useWatch } from 'react-hook-form'
import { zodResolver } from '@hookform/resolvers/zod'
import { CheckCircle, CircleAlert, Pencil, Signal, UserRound, Wifi, WifiOff } from 'lucide-react'
import { Link } from 'react-router-dom'
import * as z from 'zod'
import { Button, Calendar, Input } from '@/design-system'
import { PillSwitch } from '@/components/ui/pill-switch'
import { useGetMyMentorProfileQuery, useUpdateMyMentorProfileMutation } from '@/store/api/mentorApi'
import type { MentorProfile } from '@/types/auth.types'

const timePattern = /^([01]\d|2[0-3]):([0-5]\d)$/

function minutesSinceMidnight(time: string) {
  const [hours, minutes] = time.split(':').map(Number)
  return hours * 60 + minutes
}

const mentorConfigSchema = z.object({
  isOnline: z.boolean(),
  dailyAvailableMinutes: z.number({ error: 'Enter the number of minutes.' })
    .int('Enter a whole number of minutes.')
    .min(15, 'Enter at least 15 minutes.')
    .max(1440, 'Enter no more than 1,440 minutes.'),
  operatingHours: z.object({
    start: z.string().regex(timePattern, 'Enter a start time.'),
    end: z.string().regex(timePattern, 'Enter an end time.'),
    timezone: z.string(),
  }).refine(
    ({ start, end }) => !timePattern.test(start) || !timePattern.test(end) || start < end,
    { message: 'Start time must be before end time.', path: ['start'] },
  ),
}).refine(({ operatingHours: { start, end }, dailyAvailableMinutes }) => {
  if (!timePattern.test(start) || !timePattern.test(end) || start >= end) return true
  return dailyAvailableMinutes <= minutesSinceMidnight(end) - minutesSinceMidnight(start)
}, { message: 'The daily limit must fit within your operating hours.', path: ['dailyAvailableMinutes'] })

type MentorConfigFormValues = z.infer<typeof mentorConfigSchema>

function formValues(profile: Partial<MentorProfile>): MentorConfigFormValues {
  const hours = profile.operatingHours
  return {
    isOnline: profile.isOnline ?? false,
    dailyAvailableMinutes: profile.dailyAvailableMinutes ?? 90,
    operatingHours: {
      start: hours?.start || '09:00',
      end: hours?.end || '18:00',
      timezone: hours?.timezone || 'Asia/Kolkata',
    },
  }
}

export function MentorConfigurationPage() {
  const { data, isFetching, isError, refetch } = useGetMyMentorProfileQuery()
  const [updateProfile, { isLoading: isSaving }] = useUpdateMyMentorProfileMutation()
  const [feedback, setFeedback] = useState<{ type: 'success' | 'error'; message: string } | null>(null)
  const [editing, setEditing] = useState(false)
  const [selectedCalendarDate, setSelectedCalendarDate] = useState(() => new Date())
  const editButton = useRef<HTMLButtonElement>(null)
  const returnToEditButton = useRef(false)
  const profile = data?.data

  const {
    register,
    handleSubmit,
    setValue,
    setFocus,
    control,
    reset,
    formState: { errors, dirtyFields, isDirty },
  } = useForm<MentorConfigFormValues>({
    resolver: zodResolver(mentorConfigSchema),
    defaultValues: formValues({}),
  })

  useEffect(() => {
    if (profile) reset(formValues(profile), { keepDirtyValues: true })
  }, [profile, reset])

  useEffect(() => {
    if (editing) setFocus('dailyAvailableMinutes')
    else if (returnToEditButton.current) {
      editButton.current?.focus()
      returnToEditButton.current = false
    }
  }, [editing, setFocus])

  const [isOnline, dailyMinutes, { start, end, timezone }] = useWatch({
    control,
    name: ['isOnline', 'dailyAvailableMinutes', 'operatingHours'],
  })

  function closeEditor() {
    returnToEditButton.current = editing
    setEditing(false)
  }

  function discardChanges() {
    reset()
    setFeedback(null)
    closeEditor()
  }

  async function saveConfiguration(values: MentorConfigFormValues) {
    if (!isDirty || !profile || isSaving) return
    setFeedback(null)

    try {
      const result = await updateProfile({
        isOnline: values.isOnline,
        dailyAvailability: values.dailyAvailableMinutes,
        operatingHours: {
          startTime: values.operatingHours.start,
          endTime: values.operatingHours.end,
          timezone: values.operatingHours.timezone,
        },
      }).unwrap()
      reset(formValues(result.data))
      closeEditor()
      setFeedback({ type: 'success', message: 'Configuration saved.' })
    } catch {
      setFeedback({ type: 'error', message: 'Couldn’t save your configuration. Try again.' })
    }
  }

  return (
    <main className="preview-main mentor-configuration-page font-body">
      <header className="user-settings-header">
        <h1 className="preview-page-title">Mentor <span>config</span></h1>
        <Link to="/mentor/settings" className="settings-mentor-link">
          <UserRound aria-hidden="true" />
          Profile settings
        </Link>
      </header>

      {profile ? (
        <form noValidate onSubmit={event => void handleSubmit(saveConfiguration)(event)}>
          <section className="settings-identity mentor-config-availability" aria-labelledby="mentor-availability-title">
            <div className="mentor-config-availability-copy">
              <Signal aria-hidden="true" />
              <div>
                <h2 id="mentor-availability-title">On-demand calls</h2>
                <p id="mentor-availability-description">
                  {dirtyFields.isOnline
                    ? 'Save changes to update your availability.'
                    : 'Accept live mentoring requests from students.'}
                </p>
              </div>
            </div>
            <button
              type="button"
              role="switch"
              aria-checked={isOnline}
              aria-labelledby="mentor-availability-title"
              aria-describedby="mentor-availability-description"
              className="settings-theme-switch mentor-config-switch"
              onClick={() => {
                setValue('isOnline', !isOnline, { shouldDirty: true })
                setFeedback(null)
              }}
              disabled={isSaving}
            >
              <span aria-hidden="true">{isOnline ? 'Online' : 'Offline'}</span>
              <PillSwitch
                rightActive={isOnline}
                trackClassName={
                  isOnline
                    ? "bg-zinc-950 border border-emerald-500/45 [[data-mqds='light']_&]:bg-white [[data-mqds='light']_&]:border-emerald-300"
                    : "bg-zinc-950 border border-zinc-800 [[data-mqds='light']_&]:bg-white [[data-mqds='light']_&]:border-zinc-200"
                }
                activeThumbClassName={
                  isOnline
                    ? "bg-emerald-500/20 [[data-mqds='light']_&]:bg-emerald-100"
                    : "bg-zinc-800 [[data-mqds='light']_&]:bg-gray-200"
                }
                activeIcon={
                  isOnline ? (
                    <Wifi className="w-4 h-4 text-emerald-300 [[data-mqds='light']_&]:text-emerald-700" strokeWidth={1.75} />
                  ) : (
                    <WifiOff className="w-4 h-4 text-zinc-300 [[data-mqds='light']_&]:text-gray-700" strokeWidth={1.75} />
                  )
                }
                inactiveIcon={
                  isOnline ? (
                    <WifiOff className="w-4 h-4 text-zinc-500 [[data-mqds='light']_&]:text-zinc-400" strokeWidth={1.5} />
                  ) : (
                    <Wifi className="w-4 h-4 text-zinc-500 [[data-mqds='light']_&]:text-zinc-400" strokeWidth={1.5} />
                  )
                }
              />
            </button>
          </section>

          <div className="settings-profile settings-profile-grid mentor-config-grid">
            <section aria-labelledby="mentor-schedule-title">
              <div className="settings-section-heading">
                <h2 id="mentor-schedule-title">Mentoring schedule</h2>
                {!editing && (
                  <button
                    type="button"
                    className="settings-edit-action"
                    ref={editButton}
                    disabled={isSaving}
                    onClick={() => {
                      setFeedback(null)
                      setEditing(true)
                    }}
                  >
                    <Pencil aria-hidden="true" />
                    Edit schedule
                  </button>
                )}
              </div>

              {editing ? (
                <div className="settings-fields">
                  <div className="mentor-config-daily-limit">
                    <Input
                      label="Daily limit in minutes"
                      type="number"
                      min={15}
                      max={1440}
                      step={15}
                      readOnly={isSaving}
                      {...register('dailyAvailableMinutes', { valueAsNumber: true })}
                      error={errors.dailyAvailableMinutes?.message}
                    />
                  </div>
                  <div className="mentor-config-times">
                    <Input
                      label="Start time"
                      type="time"
                      readOnly={isSaving}
                      {...register('operatingHours.start', { deps: 'dailyAvailableMinutes' })}
                      error={errors.operatingHours?.start?.message}
                    />
                    <Input
                      label="End time"
                      type="time"
                      readOnly={isSaving}
                      {...register('operatingHours.end', { deps: ['operatingHours.start', 'dailyAvailableMinutes'] })}
                      error={errors.operatingHours?.end?.message}
                    />
                  </div>
                  <p className="mentor-config-zone">Time zone <span>{timezone}</span></p>
                </div>
              ) : (
                <dl className="settings-detail-rows mentor-config-details">
                  <div>
                    <dt>Daily limit</dt>
                    <dd>{dailyMinutes} min</dd>
                  </div>
                  <div>
                    <dt>Operating hours</dt>
                    <dd><time>{start}</time> – <time>{end}</time></dd>
                  </div>
                  <div>
                    <dt>Time zone</dt>
                    <dd>{timezone}</dd>
                  </div>
                </dl>
              )}

              {(editing || isDirty) && (
                <div className="settings-profile-actions mentor-config-actions">
                  <Button type="button" variant="text" onClick={discardChanges} disabled={isSaving}>Cancel</Button>
                  <Button type="submit" disabled={!isDirty || isSaving}>
                    {isSaving ? 'Saving…' : 'Save changes'}
                  </Button>
                </div>
              )}
              <div role="status" className={feedback ? 'settings-notice' : 'sr-only'} data-error={feedback?.type === 'error'}>
                {feedback && (
                  <>
                    {feedback.type === 'success' ? <CheckCircle aria-hidden="true" /> : <CircleAlert aria-hidden="true" />}
                    <span>{feedback.message}</span>
                  </>
                )}
              </div>
            </section>

            <section aria-labelledby="mentor-preview-title">
              <div className="settings-section-heading">
                <h2 id="mentor-preview-title">Schedule preview</h2>
                {timePattern.test(start) && timePattern.test(end) && start < end && (
                  <p className="mentor-config-preview-hours"><time>{start}</time> – <time>{end}</time></p>
                )}
              </div>
              <Calendar
                className="mentor-config-calendar"
                selectedDate={selectedCalendarDate}
                onDateSelect={setSelectedCalendarDate}
              />
            </section>
          </div>
        </form>
      ) : (
        <div className="mentor-config-loading">
          <p role="status">{isFetching ? 'Loading configuration…' : 'Couldn’t load your configuration.'}</p>
          {isError && !isFetching && <Button variant="secondary" onClick={() => void refetch()}>Try again</Button>}
        </div>
      )}
    </main>
  )
}
