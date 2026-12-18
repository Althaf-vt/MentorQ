import { WEBRTC_SIGNAL_TYPES } from '../constants/sessions.constants.js';

export interface WebRtcOfferSignal {
  type: typeof WEBRTC_SIGNAL_TYPES.OFFER;
  sdp: Record<string, unknown>;
}

export interface WebRtcAnswerSignal {
  type: typeof WEBRTC_SIGNAL_TYPES.ANSWER;
  sdp: Record<string, unknown>;
}

export interface WebRtcCandidateSignal {
  type: typeof WEBRTC_SIGNAL_TYPES.CANDIDATE;
  candidate: Record<string, unknown>;
}

export type WebRtcSignal =
  | WebRtcOfferSignal
  | WebRtcAnswerSignal
  | WebRtcCandidateSignal;

export interface WebRtcSignalPayload {
  sessionId: string;
  data: WebRtcSignal;
}

export interface WebRtcSignalEvent {
  senderId: string;
  data: WebRtcSignal;
}
