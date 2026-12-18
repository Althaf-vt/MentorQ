import { baseApi } from './baseApi'
import type { CreateReviewRequest, Review } from '@/types/operational.types'

export const reviewApi = baseApi.injectEndpoints({
  endpoints: (builder) => ({
    createReview: builder.mutation<Review, CreateReviewRequest>({
      query: (body) => ({
        url: '/reviews',
        method: 'POST',
        body,
      }),
      // Refresh directory entries so mentor cards pick up updated ratings; the backend
      // review listener recomputes ratingAvg asynchronously, and polling reconciles races.
      invalidatesTags: ['Review', 'Directory'],
    }),

    getMentorReviews: builder.query<Review[], string>({
      query: (mentorId) => `/reviews/mentor/${mentorId}`,
      providesTags: ['Review'],
    }),

    getSessionReview: builder.query<Review | null, string>({
      query: (sessionId) => `/reviews/session/${sessionId}`,
      providesTags: ['Review'],
    }),
  }),
})

export const {
  useCreateReviewMutation,
  useGetMentorReviewsQuery,
  useGetSessionReviewQuery,
} = reviewApi
