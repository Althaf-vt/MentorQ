export interface CreateMessageInput {
  sessionId: string;
  senderId: string;
  messageText: string;
  sentAt?: Date;
  clientMessageId?: string;
}

export interface MessageModel {
  id: string;
  sessionId: string;
  senderId: string;
  messageText: string;
  sentAt: Date;
  readStatus: boolean;
  clientMessageId?: string;
  createdAt?: Date;
  updatedAt?: Date;
}
