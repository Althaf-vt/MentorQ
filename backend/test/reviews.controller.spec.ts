import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { Test } from '@nestjs/testing';
import {
  UnauthorizedException,
  type CanActivate,
  type ExecutionContext,
  type INestApplication,
} from '@nestjs/common';
import request from 'supertest';
import { ReviewsController } from '../src/modules/reviews/controllers/reviews.controller.js';
import { ReviewsService } from '../src/modules/reviews/services/reviews.service.js';
import { JwtAuthGuard } from '../src/modules/auth/guards/jwt-auth.guard.js';
import { AppException, ErrorCode } from '../src/common/exceptions/app.exception.js';
import { AppExceptionFilter } from '../src/common/filters/app-exception.filter.js';
import type { ReviewModel } from '../src/modules/reviews/types/review.type.js';

const VALID_TOKEN = 'valid-token';
const STUDENT_ID = 'student-1';

class FakeJwtAuthGuard implements CanActivate {
  canActivate(context: ExecutionContext): boolean {
    const req = context.switchToHttp().getRequest<{
      headers: Record<string, string | undefined>;
      user?: { id: string };
    }>();

    if (req.headers.authorization !== `Bearer ${VALID_TOKEN}`) {
      throw new UnauthorizedException();
    }

    req.user = { id: STUDENT_ID };
    return true;
  }
}

describe('ReviewsController session review authorization', () => {
  const reviewsService = {
    createReview: vi.fn(),
    getMentorReviews: vi.fn(),
    getSessionReview: vi.fn(),
  };
  let app: INestApplication;

  beforeEach(async () => {
    vi.clearAllMocks();

    const moduleRef = await Test.createTestingModule({
      controllers: [ReviewsController],
      providers: [
        {
          provide: ReviewsService,
          useValue: reviewsService,
        },
      ],
    })
      .overrideGuard(JwtAuthGuard)
      .useValue(new FakeJwtAuthGuard())
      .compile();

    app = moduleRef.createNestApplication();
    app.useGlobalFilters(new AppExceptionFilter());
    await app.init();
  });

  afterEach(async () => {
    await app.close();
  });

  it('rejects unauthenticated requests with 401', async () => {
    await request(app.getHttpServer())
      .get('/api/v1/reviews/session/session-1')
      .expect(401);

    expect(reviewsService.getSessionReview).not.toHaveBeenCalled();
  });

  it('rejects non-participants with 403', async () => {
    reviewsService.getSessionReview.mockRejectedValue(
      new AppException(ErrorCode.FORBIDDEN, 'You are not a participant in this session.'),
    );

    const response = await request(app.getHttpServer())
      .get('/api/v1/reviews/session/session-1')
      .set('Authorization', `Bearer ${VALID_TOKEN}`)
      .expect(403);

    expect(response.body.errorCode).toBe(ErrorCode.FORBIDDEN);
    expect(reviewsService.getSessionReview).toHaveBeenCalledWith(
      'session-1',
      STUDENT_ID,
    );
  });

  it('returns the review for an authorized participant with 200', async () => {
    const review: ReviewModel = {
      id: 'review-1',
      sessionId: 'session-1',
      studentId: STUDENT_ID,
      mentorId: 'mentor-1',
      rating: 5,
      feedbackText: 'Great session',
      createdAt: new Date('2026-01-01T00:00:00Z'),
    };
    reviewsService.getSessionReview.mockResolvedValue(review);

    const response = await request(app.getHttpServer())
      .get('/api/v1/reviews/session/session-1')
      .set('Authorization', `Bearer ${VALID_TOKEN}`)
      .expect(200);

    expect(response.body).toMatchObject({
      id: 'review-1',
      sessionId: 'session-1',
      studentId: STUDENT_ID,
      mentorId: 'mentor-1',
      rating: 5,
      feedbackText: 'Great session',
    });
    expect(reviewsService.getSessionReview).toHaveBeenCalledWith(
      'session-1',
      STUDENT_ID,
    );
  });
});
