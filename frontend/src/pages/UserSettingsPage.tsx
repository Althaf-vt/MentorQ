import { useEffect, useRef, useState, type ChangeEvent } from 'react'
import { CheckCircle, CircleAlert, Moon, Pencil, Sliders, Sun, Trash2 } from 'lucide-react'
import { useForm } from 'react-hook-form'
import { zodResolver } from '@hookform/resolvers/zod'
import { Link } from 'react-router-dom'
import * as z from 'zod'
import { Avatar, Button, Input, Textarea } from '@/design-system'
import { useAppDispatch } from '@/store/hooks'
import { useRoleAuth } from '@/store/hooks/useRoleAuth'
import {
  useGetMeQuery,
  useUpdateMeMutation,
  useUploadAvatarMutation,
  useDeleteAvatarMutation,
} from '@/store/api/authApi'
import { useGetStudentTicketsQuery, useGetMentorTicketsQuery } from '@/store/api/ticketApi'
import { updateUser } from '@/store/slices/authSlice'
import { useThemeStore } from '@/store/themeStore'

const API_BASE = (import.meta.env.VITE_API_BASE_URL as string)?.replace('/api/v1', '') || 'http://localhost:3133'
const photoTypes = ['image/jpeg', 'image/png', 'image/webp']
const socialProfiles = [
  { id: 'github', label: 'GitHub', placeholder: 'https://github.com/username' },
  { id: 'linkedin', label: 'LinkedIn', placeholder: 'https://linkedin.com/in/username' },
] as const

const settingsSchema = z.object({
  fullName: z.string().trim().min(1, 'Full name is required'),
  bio: z.string().trim().max(300, 'Keep your bio to 300 characters or fewer'),
  socialLinks: z.object({
    linkedin: z.string().trim()
      .regex(/^https:\/\/(www\.)?linkedin\.com\/.+/, 'Enter a valid LinkedIn profile URL')
      .or(z.literal('')),
    github: z.string().trim()
      .regex(/^https:\/\/(www\.)?github\.com\/.+/, 'Enter a valid GitHub profile URL')
      .or(z.literal('')),
  }),
})

type SettingsFormValues = z.infer<typeof settingsSchema>
type Notice = { text: string; error?: boolean }

export function UserSettingsPage() {
  const dispatch = useAppDispatch()
  const { user } = useRoleAuth()
  const { data: profile, isLoading: isProfileLoading } = useGetMeQuery()
  const [updateMe, { isLoading: isSaving }] = useUpdateMeMutation()
  const [uploadAvatar, { isLoading: isUploading }] = useUploadAvatarMutation()
  const [deleteAvatar, { isLoading: isDeleting }] = useDeleteAvatarMutation()
  const [editing, setEditing] = useState(false)
  const [notice, setNotice] = useState<Notice | null>(null)
  const fileInputRef = useRef<HTMLInputElement>(null)
  const photoButtonRef = useRef<HTMLButtonElement>(null)
  const restorePhotoFocus = useRef(false)
  const editButtonRef = useRef<HTMLButtonElement>(null)
  const restoreEditFocus = useRef(false)

  const { theme, toggleTheme } = useThemeStore()
  const dark = theme === 'dark'
  const isMentor = user?.role === 'MENTOR'
  const { data: studentTickets } = useGetStudentTicketsQuery(undefined, { skip: isMentor })
  const { data: mentorTickets } = useGetMentorTicketsQuery(undefined, { skip: !isMentor })
  const completedTickets = (isMentor ? mentorTickets : studentTickets)?.filter(ticket => ticket.status === 'COMPLETED') ?? []
  const totalMinutes = completedTickets.reduce(
    (minutes, ticket) => minutes + (ticket.actual_time_spent_minutes || ticket.requested_minutes || 0),
    0,
  )

  const currentUser = profile?.data ?? user
  const fullName = currentUser?.fullName || 'User'
  const avatarUrl = currentUser?.avatarUrl
  const avatarSrc = avatarUrl && (avatarUrl.startsWith('http') ? avatarUrl : API_BASE + avatarUrl)
  const photoBusy = isUploading || isDeleting
  const editingBusy = photoBusy || isSaving

  const {
    register,
    handleSubmit,
    reset,
    setFocus,
    formState: { dirtyFields, errors, isDirty },
  } = useForm<SettingsFormValues>({ resolver: zodResolver(settingsSchema) })

  useEffect(() => {
    if (editing) {
      setFocus('fullName')
    } else if (restoreEditFocus.current) {
      editButtonRef.current?.focus()
      restoreEditFocus.current = false
    }
  }, [editing, setFocus])

  useEffect(() => {
    if (!photoBusy && restorePhotoFocus.current) {
      photoButtonRef.current?.focus()
      restorePhotoFocus.current = false
    }
  }, [photoBusy, avatarUrl])

  const startEditing = () => {
    reset({
      fullName: currentUser?.fullName ?? '',
      bio: currentUser?.bio ?? '',
      socialLinks: {
        github: currentUser?.socialLinks?.github ?? '',
        linkedin: currentUser?.socialLinks?.linkedin ?? '',
      },
    })
    setNotice(null)
    setEditing(true)
  }

  const stopEditing = () => {
    restoreEditFocus.current = true
    setEditing(false)
  }

  const saveProfile = async (values: SettingsFormValues) => {
    if (!isDirty || editingBusy) return
    setNotice(null)

    try {
      const result = await updateMe({
        fullName: dirtyFields.fullName ? values.fullName : undefined,
        bio: dirtyFields.bio ? values.bio : undefined,
        socialLinks: dirtyFields.socialLinks ? {
          github: values.socialLinks.github || undefined,
          linkedin: values.socialLinks.linkedin || undefined,
        } : undefined,
      }).unwrap()
      dispatch(updateUser(result.data))
      stopEditing()
      setNotice({ text: 'Profile saved.' })
    } catch {
      setNotice({ text: 'Couldn’t save your profile. Check your changes and try again.', error: true })
    }
  }

  const changePhoto = async (event: ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0]
    event.target.value = ''
    if (!file || editingBusy) return

    if (!photoTypes.includes(file.type) || file.size > 5 * 1024 * 1024) {
      setNotice({ text: 'Choose a JPG, PNG or WebP image up to 5 MB.', error: true })
      return
    }

    setNotice(null)
    try {
      const result = await uploadAvatar(file).unwrap()
      dispatch(updateUser(result.data))
      setNotice({ text: 'Profile photo updated.' })
    } catch {
      setNotice({ text: 'Couldn’t upload your photo. Try again.', error: true })
    }
  }

  const removePhoto = async () => {
    setNotice(null)
    try {
      const result = await deleteAvatar().unwrap()
      dispatch(updateUser({ ...result.data, avatarUrl: undefined }))
      restorePhotoFocus.current = true
      setNotice({ text: 'Profile photo removed.' })
    } catch {
      setNotice({ text: 'Couldn’t remove your photo. Try again.', error: true })
    }
  }

  return (
    <main className="preview-main user-settings-page font-body">
      <header className="user-settings-header">
        <h1 className="preview-page-title">Settings</h1>
        <div className="settings-header-actions">
          {isMentor && (
            <Link to="/mentor/configuration" className="settings-mentor-link">
              <Sliders aria-hidden="true" />
              Mentor configuration
            </Link>
          )}
          <button
            type="button"
            className="settings-theme-switch"
            role="switch"
            aria-checked={dark}
            onClick={event => toggleTheme(event.currentTarget)}
          >
            Dark mode
            <span className="settings-switch-track" aria-hidden="true">
              <span className="settings-switch-thumb">{dark ? <Moon /> : <Sun />}</span>
            </span>
          </button>
        </div>
      </header>

      <div className="settings-identity">
        <div className="settings-person">
          <div className="settings-photo-actions" role="group" aria-label="Profile photo">
            <Avatar name={fullName} src={avatarSrc} size="lg" />
            <input
              ref={fileInputRef}
              type="file"
              accept={photoTypes.join(',')}
              hidden
              onChange={changePhoto}
            />
            <button
              type="button"
              ref={photoButtonRef}
              className="settings-icon-action"
              aria-label={avatarUrl ? 'Change profile photo' : 'Upload profile photo'}
              title={avatarUrl ? 'Change profile photo' : 'Upload profile photo'}
              onClick={() => fileInputRef.current?.click()}
              disabled={editingBusy}
            >
              <Pencil aria-hidden="true" />
            </button>
            {avatarUrl && (
              <button
                type="button"
                className="settings-icon-action settings-photo-remove"
                aria-label="Remove profile photo"
                title="Remove profile photo"
                onClick={removePhoto}
                disabled={editingBusy}
              >
                <Trash2 aria-hidden="true" />
              </button>
            )}
          </div>
          <p className="settings-person-name">{fullName}</p>
        </div>

        <section className="settings-activity" aria-labelledby="settings-activity-title">
          <h2 id="settings-activity-title">Session activity</h2>
          <dl>
            <div>
              <dt>{isMentor ? 'Guided' : 'Sessions'}</dt>
              <dd>{completedTickets.length}</dd>
            </div>
            <div>
              <dt>{isMentor ? 'Mentored' : 'Learned'}</dt>
              <dd>{totalMinutes}m</dd>
            </div>
          </dl>
        </section>
      </div>

      <div role="status" className={photoBusy || notice ? 'settings-notice' : 'sr-only'} data-error={notice?.error}>
        {photoBusy ? (
          <span>{isUploading ? 'Uploading photo…' : 'Removing photo…'}</span>
        ) : notice && (
          <>
            {notice.error ? <CircleAlert aria-hidden="true" /> : <CheckCircle aria-hidden="true" />}
            <span>{notice.text}</span>
          </>
        )}
      </div>

      <form className="settings-profile" noValidate onSubmit={event => void handleSubmit(saveProfile)(event)}>
        <div className="settings-profile-grid">
          <section aria-labelledby="settings-profile-title">
            <div className="settings-section-heading">
              <h2 id="settings-profile-title">Profile details</h2>
              {!editing && (
                <button
                  type="button"
                  ref={editButtonRef}
                  className="settings-edit-action"
                  onClick={startEditing}
                  disabled={isProfileLoading}
                >
                  <Pencil aria-hidden="true" />
                  Edit profile
                </button>
              )}
            </div>
            {editing ? (
              <div className="settings-fields">
                <Input label="Name" autoComplete="name" readOnly={isSaving} {...register('fullName')} error={errors.fullName?.message} />
                <p className="settings-edit-email"><span>Email</span> {currentUser?.email || <span className="mqds-empty-value">Unavailable</span>}</p>
                <Textarea
                  label="Bio"
                  placeholder="Share your interests and what you’re learning."
                  readOnly={isSaving}
                  {...register('bio')}
                  error={errors.bio?.message}
                />
              </div>
            ) : (
              <dl className="settings-detail-rows">
                <div><dt>Name</dt><dd>{fullName}</dd></div>
                <div><dt>Email</dt><dd>{currentUser?.email || <span className="mqds-empty-value">Unavailable</span>}</dd></div>
                <div><dt>Bio</dt><dd className="settings-bio">{currentUser?.bio || <span className="mqds-empty-value">No bio added</span>}</dd></div>
              </dl>
            )}
          </section>

          <section aria-labelledby="settings-social-title">
            <div className="settings-section-heading">
              <h2 id="settings-social-title">Social profiles</h2>
            </div>
            {editing ? (
              <div className="settings-fields">
                {socialProfiles.map(({ id, label, placeholder }) => (
                  <Input
                    key={id}
                    label={label}
                    type="url"
                    placeholder={placeholder}
                    readOnly={isSaving}
                    {...register(`socialLinks.${id}`)}
                    error={errors.socialLinks?.[id]?.message}
                  />
                ))}
              </div>
            ) : (
              <dl className="settings-detail-rows">
                {socialProfiles.map(({ id, label }) => {
                  const url = currentUser?.socialLinks?.[id]
                  return (
                    <div key={id}>
                      <dt>{label}</dt>
                      <dd>
                        {url && settingsSchema.shape.socialLinks.shape[id].safeParse(url).success ? (
                          <a href={url.trim()} target="_blank" rel="noreferrer">
                            {url.trim().replace(/^https:\/\/(www\.)?/, '')}
                          </a>
                        ) : <span className="mqds-empty-value">No link added</span>}
                      </dd>
                    </div>
                  )
                })}
              </dl>
            )}
          </section>
        </div>
        {editing && (
          <div className="settings-profile-actions">
            <Button type="button" variant="text" onClick={stopEditing} disabled={isSaving}>Cancel</Button>
            <Button type="submit" disabled={!isDirty || editingBusy}>{isSaving ? 'Saving…' : 'Save changes'}</Button>
          </div>
        )}
      </form>
    </main>
  )
}
