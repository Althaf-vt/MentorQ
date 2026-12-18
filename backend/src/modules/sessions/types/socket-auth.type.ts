import type { ActorContext } from '../../../common/types/authenticated-request.type.js';

export interface SocketUser {
  id: string;
  role: string;
}

export interface SocketAuth {
  user: SocketUser;
  actor: ActorContext;
}
