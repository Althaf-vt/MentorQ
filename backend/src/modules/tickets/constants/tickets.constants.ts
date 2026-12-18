export const TICKET_STATUS = {
  PENDING: 'PENDING',
  APPROVED: 'APPROVED',
  REJECTED: 'REJECTED',
  ACTIVE: 'ACTIVE',
  COMPLETED: 'COMPLETED',
  CANCELLED: 'CANCELLED',
} as const;

export type TicketStatusType = (typeof TICKET_STATUS)[keyof typeof TICKET_STATUS];

export const TICKET_ACTIONS = {
  VIEW: 'VIEW',
  CANCEL: 'CANCEL',
  CLAIM: 'CLAIM',
  START: 'START',
  RESOLVE: 'RESOLVE',
  JOIN_ROOM: 'JOIN_ROOM',
} as const;

export type TicketAction = (typeof TICKET_ACTIONS)[keyof typeof TICKET_ACTIONS];

export const TICKET_DEFAULTS = {
  REQUESTED_MINUTES: 15,
} as const;

export const TICKET_ALLOWED_TRANSITIONS: Record<
  TicketStatusType,
  readonly TicketStatusType[]
> = {
  [TICKET_STATUS.PENDING]: [TICKET_STATUS.APPROVED, TICKET_STATUS.CANCELLED],
  [TICKET_STATUS.APPROVED]: [
    TICKET_STATUS.ACTIVE,
    TICKET_STATUS.COMPLETED,
    TICKET_STATUS.CANCELLED,
  ],
  [TICKET_STATUS.ACTIVE]: [TICKET_STATUS.COMPLETED, TICKET_STATUS.CANCELLED],
  [TICKET_STATUS.COMPLETED]: [],
  [TICKET_STATUS.CANCELLED]: [],
  [TICKET_STATUS.REJECTED]: [],
};

export const TICKET_STUDENT_CANCELLABLE_STATUSES: readonly TicketStatusType[] = [
  TICKET_STATUS.PENDING,
  TICKET_STATUS.APPROVED,
];

export const TICKET_FEEDBACK = {
  CLAIMED_BY_MENTOR: 'Ticket claimed by mentor',
  RESOLVED_WITH_GUIDANCE: 'Resolved with guidance',
} as const;

export const TICKET_ERROR_MESSAGES = {
  NOT_FOUND: 'Ticket not found',
  FORBIDDEN_VIEW: 'You cannot access this ticket',
  FORBIDDEN_CANCEL: 'You cannot cancel this ticket',
  MENTOR_ROLE_REQUIRED: 'Mentor role required',
  ASSIGNED_TO_ANOTHER_MENTOR: 'Ticket is assigned to another mentor',
  NOT_ASSIGNED_MENTOR: 'You are not the mentor for this ticket',
  FORBIDDEN_ROOM: 'You cannot join the room for this ticket',
  INVALID_TRANSITION: 'Invalid ticket status transition',
  ALREADY_CLAIMED: 'Ticket was already claimed',
} as const;

export const TICKET_VALIDATION_MESSAGES = {
  STATUS_REQUIRED: 'Status is required.',
  CANCELLED_ONLY: 'Only CANCELLED status is supported.',
} as const;
