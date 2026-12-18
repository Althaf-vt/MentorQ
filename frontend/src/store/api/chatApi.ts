import { baseApi } from './baseApi'
import type { Message } from '@/types/operational.types'

export const chatApi = baseApi.injectEndpoints({
  endpoints: (builder) => ({
    getSessionMessages: builder.query<Message[], string>({
      query: (sessionId) => `/chat/session/${sessionId}`,
      providesTags: ['Ticket'],
    }),

    sendMessage: builder.mutation<
      Message,
      { sessionId: string; message_text: string; clientMessageId?: string }
    >({
      // Request body mirrors backend SendMessageDto (message_text + clientMessageId).
      query: ({ sessionId, message_text, clientMessageId }) => ({
        url: `/chat/session/${sessionId}`,
        method: 'POST',
        body: { message_text, clientMessageId },
      }),
      invalidatesTags: ['Ticket'],
    }),

    markChatAsRead: builder.mutation<{ success: boolean }, string>({
      query: (sessionId) => ({
        url: `/chat/session/${sessionId}/read`,
        method: 'POST',
      }),
    }),
  }),
})

export const {
  useGetSessionMessagesQuery,
  useSendMessageMutation,
  useMarkChatAsReadMutation,
} = chatApi
