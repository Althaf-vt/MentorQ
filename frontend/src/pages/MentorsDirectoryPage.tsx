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
              favorites={Array.from(favoriteIdSet)}
              favoritePending={isAdding || isRemoving}
              actionLabel="Request in pool"
              onToggleFavorite={(mentor) => handleToggleFavorite(mentor.id, favoriteIdSet.has(mentor.id))}
              onRequestSession={() => setIsCreateModalOpen(true)}
            />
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
