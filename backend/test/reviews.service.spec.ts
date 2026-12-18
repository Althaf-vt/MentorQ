import { describe, it, expect, vi, beforeEach } from 'vitest';
import type { EventEmitter2 } from '@nestjs/event-emitter';
import { ReviewsService } from '../src/modules/reviews/services/reviews.service.js';
import type { IReviewsRepository } from '../src/modules/reviews/repositories/reviews.repository.interface.js';
import type { SessionsService } from '../src/modules/sessions/services/sessions.service.js';
import type { SessionModel } from '../src/modules/sessions/types/session.type.js';
import type { ReviewModel } from '../src/modules/reviews/types/review.type.js';
import { AppException, ErrorCode } from '../src/common/exceptions/app.exception.js';
import { SESSION_STATUS } from '../src/common/constants/session-status.constants.js';
import { REVIEW_EVENTS, ReviewCreatedEvent } from '../src/modules/reviews/events/review.events.js';
import { REVIEW_ERROR_MESSAGES } from '../src/modules/reviews/constants/reviews.constants.js';

function makeSession(overrides: Partial<SessionModel> = {}): SessionModel {
  return {
    id: 'session-1',
    ticketId: 'ticket-1',
    mentorId: 'mentor-1',
    studentId: 'student-1',
    startedAt: new Date('2026-01-01T00:00:00Z'),
    allocatedMinutes: 30,
    extendedMinutes: 0,
    endedAt: null,
    actualDurationMinutes: 0,
    sessionStatus: SESSION_STATUS.COMPLETED,
    resolutionNotes: null,
    ...overrides,
  };
}

function makeReview(overrides: Partial<ReviewModel> = {}): ReviewModel {
  return {
    id: 'review-1',
    sessionId: 'session-1',
    studentId: 'student-1',
    mentorId: 'mentor-1',
    rating: 5,
    feedbackText: 'Great session',
    ...overrides,
  };
}

describe('ReviewsService', () => {
  const reviewsRepository = {
    create: vi.fn(),
    findByMentor: vi.fn(),
    findBySession: vi.fn(),
    getAverageRatingForMentor: vi.fn(),
  };
  const sessionsService = {
    assertParticipant: vi.fn(),
  };
  const emitMock = vi.fn();
  let service: ReviewsService;

  beforeEach(() => {
    vi.clearAllMocks();
    service = new ReviewsService(
      reviewsRepository as unknown as IReviewsRepository,
      sessionsService as unknown as SessionsService,
      { emit: emitMock } as unknown as EventEmitter2,
    );
  });

  it('creates a review for the completed session student and emits the rating event', async () => {
    const session = makeSession();
    const review = makeReview();
    sessionsService.assertParticipant.mockResolvedValue(session);
    reviewsRepository.findBySession.mockResolvedValue(null);
    reviewsRepository.create.mockResolvedValue(review);
    reviewsRepository.getAverageRatingForMentor.mockResolvedValue(4.75);

    const result = await service.createReview(
      'session-1',
      'student-1',
      5,
      'Great session',
    );

    expect(result).toBe(review);
    expect(sessionsService.assertParticipant).toHaveBeenCalledWith(
      'session-1',
      'student-1',
    );
    expect(reviewsRepository.create).toHaveBeenCalledWith({
      sessionId: 'session-1',
      studentId: 'student-1',
      mentorId: 'mentor-1',
      rating: 5,
      feedbackText: 'Great session',
    });
    expect(reviewsRepository.getAverageRatingForMentor).toHaveBeenCalledWith(
      'mentor-1',
    );
    expect(emitMock).toHaveBeenCalledWith(
      REVIEW_EVENTS.CREATED,
      expect.any(ReviewCreatedEvent),
    );
    expect(emitMock).toHaveBeenCalledWith(
      REVIEW_EVENTS.CREATED,
      expect.objectContaining({
        reviewId: 'review-1',
        mentorId: 'mentor-1',
        rating: 5,
        averageRating: 4.75,
      }),
    );
  });

  it('propagates participant authorization failures without touching reviews', async () => {
    sessionsService.assertParticipant.mockRejectedValue(
      new AppException(
        ErrorCode.FORBIDDEN,
        'You are not a participant in this session.',
      ),
    );

    await expect(
      service.createReview('session-1', 'outsider-1', 5),
    ).rejects.toMatchObject({
      code: ErrorCode.FORBIDDEN,
    });
    expect(reviewsRepository.findBySession).not.toHaveBeenCalled();
    expect(reviewsRepository.create).not.toHaveBeenCalled();
    expect(emitMock).not.toHaveBeenCalled();
  });

  it('rejects a mentor participant because only the student can review', async () => {
    sessionsService.assertParticipant.mockResolvedValue(makeSession());

    await expect(
      service.createReview('session-1', 'mentor-1', 5),
    ).rejects.toMatchObject({
      code: ErrorCode.ONLY_STUDENT_CAN_REVIEW,
      message: REVIEW_ERROR_MESSAGES.ONLY_STUDENT_CAN_REVIEW,
    });
    expect(reviewsRepository.create).not.toHaveBeenCalled();
  });

  it('rejects reviews for sessions that are not completed', async () => {
    sessionsService.assertParticipant.mockResolvedValue(
      makeSession({ sessionStatus: SESSION_STATUS.ACTIVE }),
    );

    await expect(
      service.createReview('session-1', 'student-1', 5),
    ).rejects.toMatchObject({
      code: ErrorCode.SESSION_NOT_COMPLETED,
      message: REVIEW_ERROR_MESSAGES.SESSION_NOT_COMPLETED,
    });
    expect(reviewsRepository.create).not.toHaveBeenCalled();
  });

  it('rejects duplicate reviews for the same session', async () => {
    sessionsService.assertParticipant.mockResolvedValue(makeSession());
    reviewsRepository.findBySession.mockResolvedValue(makeReview());

    await expect(
      service.createReview('session-1', 'student-1', 4),
    ).rejects.toMatchObject({
      code: ErrorCode.REVIEW_ALREADY_SUBMITTED,
      message: REVIEW_ERROR_MESSAGES.REVIEW_ALREADY_SUBMITTED,
    });
    expect(reviewsRepository.create).not.toHaveBeenCalled();
  });

  it('returns the session review only after participant authorization', async () => {
    const review = makeReview();
    sessionsService.assertParticipant.mockResolvedValue(makeSession());
    reviewsRepository.findBySession.mockResolvedValue(review);

    await expect(
      service.getSessionReview('session-1', 'mentor-1'),
    ).resolves.toBe(review);
    expect(sessionsService.assertParticipant).toHaveBeenCalledWith(
      'session-1',
      'mentor-1',
    );
  });

  it('denies reading a session review to non-participants', async () => {
    sessionsService.assertParticipant.mockRejectedValue(
      new AppException(ErrorCode.FORBIDDEN, 'You are not a participant in this session.'),
    );

    await expect(
      service.getSessionReview('session-1', 'outsider-1'),
    ).rejects.toMatchObject({ code: ErrorCode.FORBIDDEN });
    expect(reviewsRepository.findBySession).not.toHaveBeenCalled();
  });
});
