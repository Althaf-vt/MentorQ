import React, { useState, useMemo } from 'react'
import { useLocation, useNavigate } from 'react-router-dom'
import { Heart } from 'lucide-react'
import {
  useGetMentorsDirectoryQuery,
  useGetFavoriteMentorsQuery,
  useAddFavoriteMentorMutation,
  useRemoveFavoriteMentorMutation,
} from '@/store/api/directoryApi'
import { useToastStore } from '@/store/toastStore'
import { useGetMentorReviewsQuery } from '@/store/api/reviewApi'
import {
  Button,
  EmptyState,
  ExpandingSearchDock,
  Skeleton,
} from '@/design-system'
import { MentorGallery } from '@/components/preview/MentorGallery'
import { FavoriteMentorStack } from '@/components/mentors/FavoriteMentorStack'
import { TicketCreationModal } from '@/components/tickets/TicketCreationModal'
import { getMentorPrintTheme } from '@/components/preview/MentorPrints'

const MENTORS_ROUTE = '/mentors'
const FAVORITES_ROUTE = '/mentors/favorites'
const reviewDate = new Intl.DateTimeFormat('en-IN', { dateStyle: 'medium' })

export const MentorsDirectoryPage: React.FC = () => {
  const location = useLocation()
  const navigate = useNavigate()
  const { data: directoryResp, isLoading: isLoadingDirectory, isError: isDirectoryError, refetch: refetchDirectory } = useGetMentorsDirectoryQuery(undefined, { pollingInterval: 30000 })

  const { data: favoritesResp } = useGetFavoriteMentorsQuery()
  const favoriteMentors = useMemo(
    () => favoritesResp?.data ?? [],
    [favoritesResp?.data],
  )

  const favoriteIdSet = useMemo(() => {
    return new Set(favoriteMentors.map((m) => m.id))
  }, [favoriteMentors])

  const [addFavorite, { isLoading: isAdding }] = useAddFavoriteMentorMutation()
  const [removeFavorite, { isLoading: isRemoving }] = useRemoveFavoriteMentorMutation()
  const showToast = useToastStore((state) => state.showToast)

  const activeTab =
    location.pathname.replace(/\/+$/, '') === FAVORITES_ROUTE ? 'FAVORITES' : 'ALL'
  const [searchQuery, setSearchQuery] = useState('')
  const [activeMentorId, setActiveMentorId] = useState<string | null>(null)
  const [isCreateModalOpen, setIsCreateModalOpen] = useState(false)

  const handleToggleFavorite = async (mentorId: string, isFav: boolean) => {
    if (isAdding || isRemoving) return
    try {
      if (isFav) {
        await removeFavorite(mentorId).unwrap()
        showToast('Removed from favorites', 'success')
      } else {
        await addFavorite(mentorId).unwrap()
        showToast('Added to favorites', 'success')
      }
    } catch (err: unknown) {
      const error = err as { data?: { message?: string } }
      showToast(error?.data?.message || 'Failed to update favorites', 'error')
    }
  }

  const query = searchQuery.trim().toLowerCase()
  const galleryMentors = useMemo(() => {
    return (directoryResp?.data ?? [])
      .map((mentor) => {
        const profile = mentor.mentorProfile
        return {
          id: mentor.id,
          name: mentor.fullName || mentor.email || 'Mentor',
          expertise: profile?.expertiseTags ?? [],
          rating: profile?.ratingAvg,
          hours: profile?.operatingHours,
          isOnline: mentor.isOnline,
        }
      })
      .filter(({ name, expertise }) =>
        name.toLowerCase().includes(query) || expertise.some((tag) => tag.toLowerCase().includes(query)),
      )
      .sort((a, b) => Number(b.isOnline) - Number(a.isOnline) || a.name.localeCompare(b.name))
      .map((mentor) => {
        const theme = getMentorPrintTheme(mentor.id)
        return {
          ...mentor,
          specialty: mentor.expertise.join(' · ') || 'Software Engineering',
          paper: theme.paper,
          ink: theme.ink,
          imageUrl: theme.printUrl,
        }
      })
  }, [directoryResp, query])

  const activeMentor =
    galleryMentors.find((mentor) => mentor.id === activeMentorId) ?? galleryMentors[0]
  const {
    data: mentorReviews = [],
    isFetching: isFetchingReviews,
    isError: isReviewsError,
    refetch: refetchReviews,
  } = useGetMentorReviewsQuery(activeMentor?.id ?? '', {
    skip: activeTab !== 'ALL' || !activeMentor,
  })

  return (
    <main className="preview-main mentor-directory-page font-body space-y-8">
      <header className="mentor-directory-header">
        <h1 className="preview-page-title">Mentors <span>Directory</span></h1>
        <div className="mentor-directory-views" role="group" aria-label="Mentor directory view">
          <Button
            variant={activeTab === 'ALL' ? 'primary' : 'secondary'}
            aria-pressed={activeTab === 'ALL'}
            onClick={() => navigate(MENTORS_ROUTE)}
          >
            All Mentors
          </Button>
          <Button
            variant={activeTab === 'FAVORITES' ? 'primary' : 'secondary'}
            aria-pressed={activeTab === 'FAVORITES'}
            onClick={() => navigate(FAVORITES_ROUTE)}
          >
            <Heart aria-hidden="true" className={activeTab === 'FAVORITES' ? 'fill-current' : undefined} />
            Favorites ({favoriteMentors.length})
          </Button>
        </div>
      </header>

      {/* Favorites Tab: Fanned 3D Tilt Stack */}
      {activeTab === 'FAVORITES' ? (
        <section aria-labelledby="favorites-title">
          <FavoriteMentorStack
            favorites={favoriteMentors}
            onRemove={(id) => handleToggleFavorite(id, true)}
            onRequest={() => setIsCreateModalOpen(true)}
            onBrowse={() => navigate(MENTORS_ROUTE)}
            isRemoving={isRemoving}
          />
        </section>
      ) : (
        <section aria-label="Mentors directory">
          <div className="mentor-directory-search">
            <ExpandingSearchDock
              label="Search mentors"
              placeholder="Search by name or topic…"
              value={searchQuery}
              onValueChange={setSearchQuery}
            />
            {!isLoadingDirectory && (!isDirectoryError || directoryResp) && (
              <span className="mentor-directory-count" role="status">
                Showing {galleryMentors.length} {galleryMentors.length === 1 ? 'mentor' : 'mentors'}
              </span>
            )}
          </div>

          {isLoadingDirectory ? (
            <Skeleton variant="card" label="Loading mentors…" />
          ) : isDirectoryError && !directoryResp ? (
            <EmptyState
              title="Couldn’t load mentors"
              action={<Button variant="secondary" onClick={() => void refetchDirectory()}>Try again</Button>}
            />
          ) : galleryMentors.length === 0 ? (
            <EmptyState
              title={query ? 'No mentors match your search' : 'No mentors in the directory yet'}
              description={query ? 'Try a different name or topic.' : undefined}
              action={query ? <Button variant="secondary" onClick={() => setSearchQuery('')}>Clear search</Button> : undefined}
            />
          ) : (
            <MentorGallery
              variant="directory"
              mentors={galleryMentors}
              activeId={activeMentor?.id}
              favorites={Array.from(favoriteIdSet)}
              favoritePending={isAdding || isRemoving}
              actionLabel="Request in pool"
              onActiveChange={setActiveMentorId}
              onToggleFavorite={(mentor) => handleToggleFavorite(mentor.id, favoriteIdSet.has(mentor.id))}
              onRequestSession={() => setIsCreateModalOpen(true)}
            />
          )}

          {galleryMentors.length > 0 && activeMentor && (
            <section
              aria-labelledby="mentor-reviews-title"
              className="mt-8 border-t border-[var(--mqds-border-subtle)] pt-6"
            >
              <div className="flex flex-wrap items-baseline justify-between gap-2">
                <h2
                  id="mentor-reviews-title"
                  className="text-base font-semibold text-[var(--mqds-text)]"
                >
                  Reviews for {activeMentor.name}
                </h2>
                {activeMentor.rating ? (
                  <span className="font-mono text-xs text-[var(--mqds-muted)]">
                    {activeMentor.rating.toFixed(1)} / 5 average
                  </span>
                ) : null}
              </div>

              {isFetchingReviews ? (
                <p
                  role="status"
                  className="mt-4 text-xs text-[var(--mqds-muted)]"
                >
                  Loading reviews…
                </p>
              ) : isReviewsError ? (
                <EmptyState
                  compact
                  title="Couldn’t load reviews"
                  action={
                    <Button variant="secondary" onClick={() => void refetchReviews()}>
                      Try again
                    </Button>
                  }
                />
              ) : mentorReviews.length === 0 ? (
                <EmptyState
                  compact
                  title="No reviews yet"
                  description="Reviews appear here after students complete sessions with this mentor."
                />
              ) : (
                <ul className="mt-4 grid gap-3">
                  {mentorReviews.map((review) => (
                    <li
                      key={review.id}
                      className="rounded-xl border border-[var(--mqds-border-subtle)] bg-[var(--mqds-field)] p-4 text-[var(--mqds-text)]"
                    >
                      <div className="flex items-center justify-between gap-3">
                        <strong className="text-sm">{review.rating} / 5</strong>
                        {review.createdAt ? (
                          <time
                            dateTime={review.createdAt}
                            className="font-mono text-[11px] text-[var(--mqds-muted)]"
                          >
                            {reviewDate.format(new Date(review.createdAt))}
                          </time>
                        ) : null}
                      </div>
                      {review.feedbackText ? (
                        <p className="mt-2 text-sm whitespace-pre-wrap">
                          {review.feedbackText}
                        </p>
                      ) : (
                        <p className="mt-2 text-xs text-[var(--mqds-muted)]">
                          No written feedback.
                        </p>
                      )}
                    </li>
                  ))}
                </ul>
              )}
            </section>
          )}
        </section>
      )}

      {/* Ticket Creation Dialog */}
      <TicketCreationModal
        isOpen={isCreateModalOpen}
        onClose={() => setIsCreateModalOpen(false)}
      />
    </main>
  )
}
