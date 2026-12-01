import React, { useState, useMemo } from 'react'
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

export const MentorsDirectoryPage: React.FC = () => {
  const { data: directoryResp, isLoading: isLoadingDirectory, isError: isDirectoryError, refetch: refetchDirectory } = useGetMentorsDirectoryQuery(undefined, { pollingInterval: 30000 })

  const { data: favoritesResp } = useGetFavoriteMentorsQuery()
  const favoriteMentors = favoritesResp?.data || []

  const favoriteIdSet = useMemo(() => {
    return new Set(
      favoriteMentors
        .map((m) => m.id || (m as { _id?: string })._id)
        .filter((id): id is string => Boolean(id))
    )
  }, [favoriteMentors])

  const [addFavorite, { isLoading: isAdding }] = useAddFavoriteMentorMutation()
  const [removeFavorite, { isLoading: isRemoving }] = useRemoveFavoriteMentorMutation()
  const showToast = useToastStore((state) => state.showToast)

  const [activeTab, setActiveTab] = useState<'ALL' | 'FAVORITES'>('ALL')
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
      .map((mentor, index) => {
        const { _id, full_name, is_online } = mentor as {
          _id?: string
          full_name?: string
          is_online?: boolean
        }
        const id = mentor.id || _id || 'mentor-' + index
        const profile = mentor.mentorProfile
        return {
          id,
          name: mentor.fullName || full_name || mentor.email || 'Mentor',
          expertise: profile?.expertise_tags ?? [],
          rating: profile?.rating_avg,
          hours: profile?.operating_hours,
          isOnline: mentor.isOnline ?? is_online ?? false,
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
            onClick={() => setActiveTab('ALL')}
          >
            All Mentors
          </Button>
          <Button
            variant={activeTab === 'FAVORITES' ? 'primary' : 'secondary'}
            aria-pressed={activeTab === 'FAVORITES'}
            onClick={() => setActiveTab('FAVORITES')}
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
            onBrowse={() => setActiveTab('ALL')}
            isRemoving={isRemoving}
          />
        </section>
      ) : (
        <section aria-labelledby="mentors-title">
          <h2 className="mentor-directory-subtitle" id="mentors-title">Meet the mentors</h2>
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
