import { useEffect, useRef, useState, type CSSProperties } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import { Button } from '@/design-system';
import { AuthModal } from '@/components/auth/AuthModal';
import { OtpVerificationModal } from '@/components/auth/OtpVerificationModal';
import { MentorOrbit } from '@/components/preview/MentorOrbit';
import {
  MentorGallery,
  type GalleryMentor,
} from '@/components/preview/MentorGallery';
import { LandingSections } from '@/components/landing/LandingSections';
import { BrandLogo } from '@/components/branding/BrandLogo';
import { useGetPlatformBrandingQuery } from '@/store/api/settingsApi';
import {
  useForgotPasswordMutation,
  useLoginMutation,
  useRegisterMutation,
  useResetPasswordMutation,
  useSendOtpMutation,
  useVerifyOtpMutation,
  useVerifyResetOtpMutation,
} from '@/store/api/authApi';
import { useAppDispatch } from '@/store/hooks';
import { setCredentials } from '@/store/slices/authSlice';
import { useThemeStore } from '@/store/themeStore';
import { useToastStore } from '@/store/toastStore';
import { API_BASE_URL } from '@/lib/apiConfig';
import { getApiErrorMessage } from '@/utils/apiError';
import type {
  AuthActionResult,
  AuthLoginCredentials,
  AuthLoginResult,
  AuthModalMode,
  AuthOtpRequest,
  AuthPortalRole,
  OtpVerificationMode,
  RegisterRequest,
  ResetPasswordRequest,
  UserRole,
  VerifyOtpRequest,
  VerifyOtpResult,
  VerifyResetOtpRequest,
  VerifyResetOtpResult,
} from '@/types/auth.types';
import mentorQLogo from '@/assets/mentorq-logo.svg?inline';

const FALLBACK_PLATFORM_NAME = 'MentorQ';
const FALLBACK_PLATFORM_DESCRIPTION =
  'Live mentorship queues, calm focus rooms, and lasting study notes.';

function resolveDashboardPath(role: UserRole): string {
  if (role === 'MENTOR') return '/mentor/dashboard';
  if (role === 'ADMIN') return '/admin';
  return '/dashboard';
}

export interface LandingPageProps {
  initialModal?: AuthModalMode | 'verify-otp';
  onReplayIntro?: () => void;
}

export function LandingPage({ initialModal, onReplayIntro }: LandingPageProps) {
  const navigate = useNavigate();
  const dispatch = useAppDispatch();
  const [searchParams] = useSearchParams();
  const theme = useThemeStore((state) => state.theme);
  const toggleTheme = useThemeStore((state) => state.toggleTheme);
  const showToast = useToastStore((state) => state.showToast);

  const wordmarkRef = useRef<HTMLAnchorElement>(null);

  const [authOpen, setAuthOpen] = useState(
    Boolean(initialModal && initialModal !== 'verify-otp'),
  );
  const [authMode, setAuthMode] = useState<AuthModalMode>(
    initialModal && initialModal !== 'verify-otp' ? initialModal : 'student',
  );
  const [otpState, setOtpState] = useState<{
    open: boolean;
    key: number;
    email: string;
    mode: OtpVerificationMode;
    expectedRole?: AuthPortalRole;
  }>({
    open: initialModal === 'verify-otp',
    key: 1,
    email: '',
    mode: 'verify',
  });

  const [login, { isLoading: isLoggingIn }] = useLoginMutation();
  const [registerUser, { isLoading: isRegistering }] = useRegisterMutation();
  const [sendOtp, { isLoading: isSendingOtp }] = useSendOtpMutation();
  const [verifyOtp, { isLoading: isVerifyingOtp }] = useVerifyOtpMutation();
  const [forgotPassword, { isLoading: isRequestingResetCode }] =
    useForgotPasswordMutation();
  const [verifyResetOtp, { isLoading: isVerifyingResetCode }] =
    useVerifyResetOtpMutation();
  const [resetPassword, { isLoading: isResettingPassword }] =
    useResetPasswordMutation();
  const { data: brandingData } = useGetPlatformBrandingQuery();
  const branding = {
    platformName:
      brandingData?.platformName?.trim() || FALLBACK_PLATFORM_NAME,
    platformDescription:
      brandingData?.platformDescription?.trim() ||
      FALLBACK_PLATFORM_DESCRIPTION,
    logoUrl: brandingData?.logoUrl?.trim() || '',
  };

  useEffect(() => {
    const updateWordmark = () => {
      wordmarkRef.current?.toggleAttribute('data-scrolled', window.scrollY > 24);
    };
    updateWordmark();
    window.addEventListener('scroll', updateWordmark, { passive: true });
    return () => window.removeEventListener('scroll', updateWordmark);
  }, []);

  // Support Google OAuth callback redirect (?token=...&user=...) back into modal-first entry
  useEffect(() => {
    const token = searchParams.get('token');
    const userParam = searchParams.get('user');
    if (!token || !userParam) return;

    try {
      const parsedUser = JSON.parse(decodeURIComponent(userParam));
      dispatch(setCredentials({ token, user: parsedUser }));
      showToast('Logged in with Google successfully!', 'success');
      navigate(resolveDashboardPath(parsedUser.role), { replace: true });
    } catch {
      showToast('Unable to complete Google sign-in.', 'error');
    }
  }, [searchParams, dispatch, navigate, showToast]);

  const openAuthModal = (mode: AuthModalMode) => {
    setAuthMode(mode);
    setAuthOpen(true);
  };

  const handleCloseAuth = () => {
    setAuthOpen(false);
  };

  const handleRequireOtp = (payload: AuthOtpRequest) => {
    setOtpState((prev) => ({
      open: true,
      key: prev.key + 1,
      email: payload.email,
      mode: payload.mode,
      expectedRole: payload.expectedRole,
    }));
  };

  const handleCloseOtp = () => {
    setOtpState((prev) => ({ ...prev, open: false }));
  };

  const handleLogin = async (
    credentials: AuthLoginCredentials,
    expectedRole: AuthPortalRole,
  ): Promise<AuthLoginResult> => {
    try {
      const response = await login({ ...credentials, expectedRole }).unwrap();
      if (response.user.role !== 'ADMIN' && response.user.role !== expectedRole) {
        const message = `Please use the ${
          response.user.role === 'MENTOR' ? 'Mentor' : 'Student'
        } login portal.`;
        showToast(message, 'error');
        return { ok: false, message };
      }

      dispatch(
        setCredentials({ token: response.access_token, user: response.user }),
      );
      showToast('Logged in successfully!', 'success');
      return {
        ok: true,
        redirectTo: resolveDashboardPath(response.user.role),
      };
    } catch (err: unknown) {
      const message = getApiErrorMessage(err, 'Invalid email or password.');
      showToast(message, 'error');
      return {
        ok: false,
        message,
        requiresVerification: message.includes('Please verify your email'),
      };
    }
  };

  const handleRegister = async (
    request: RegisterRequest,
  ): Promise<AuthActionResult> => {
    try {
      await registerUser(request).unwrap();
      const message =
        'Account created! Please verify your email with the OTP sent.';
      showToast(message, 'success');
      return { ok: true, message };
    } catch (err: unknown) {
      const message = getApiErrorMessage(err, 'Registration failed.');
      showToast(message, 'error');
      return { ok: false, message };
    }
  };

  const handleGoogleLogin = (expectedRole: AuthPortalRole) => {
    window.location.href = `${API_BASE_URL}/auth/google?state=${expectedRole}`;
  };

  const sendVerificationCode = async (
    email: string,
    fallbackMessage: string,
    successToast: string,
    successMessage: string,
  ): Promise<AuthActionResult> => {
    try {
      await sendOtp({ email }).unwrap();
      showToast(successToast, 'success');
      return { ok: true, message: successMessage };
    } catch (err: unknown) {
      const message = getApiErrorMessage(err, fallbackMessage);
      showToast(message, 'error');
      return { ok: false, message };
    }
  };

  const handleSendOtp = (email: string) =>
    sendVerificationCode(
      email,
      'Failed to send verification code.',
      'Verification code sent to your email.',
      'Verification code sent.',
    );

  const handleResendOtp = (email: string) =>
    sendVerificationCode(
      email,
      'Could not resend OTP.',
      'A new code has been sent!',
      'A new verification code has been sent.',
    );

  const handleVerifyOtp = async (
    request: VerifyOtpRequest,
  ): Promise<VerifyOtpResult> => {
    try {
      const response = await verifyOtp(request).unwrap();
      if (response.access_token && response.user) {
        dispatch(
          setCredentials({
            token: response.access_token,
            user: response.user,
          }),
        );
        showToast('Email verified successfully!', 'success');
        return {
          ok: true,
          redirectTo: resolveDashboardPath(response.user.role),
        };
      }
      showToast('Verification complete! Please sign in.', 'success');
      return { ok: true, redirectTo: null };
    } catch (err: unknown) {
      const message = getApiErrorMessage(
        err,
        'That code does not match. Try again.',
      );
      showToast(message, 'error');
      return { ok: false, message };
    }
  };

  const handleRequestPasswordReset = async (
    email: string,
  ): Promise<AuthActionResult> => {
    try {
      const response = await forgotPassword({ email }).unwrap();
      showToast(response.message, 'success');
      return { ok: true, message: response.message };
    } catch (err: unknown) {
      const message = getApiErrorMessage(err, 'Failed to send reset code.');
      showToast(message, 'error');
      return { ok: false, message };
    }
  };

  const handleVerifyResetCode = async (
    request: VerifyResetOtpRequest,
  ): Promise<VerifyResetOtpResult> => {
    try {
      const response = await verifyResetOtp(request).unwrap();
      return {
        ok: true,
        message: response.message,
        resetToken: response.resetToken,
      };
    } catch (err: unknown) {
      const message = getApiErrorMessage(err, 'That code does not match. Try again.');
      showToast(message, 'error');
      return { ok: false, message };
    }
  };

  const handleResetPassword = async (
    request: ResetPasswordRequest,
  ): Promise<AuthActionResult> => {
    try {
      const response = await resetPassword(request).unwrap();
      showToast(response.message, 'success');
      return { ok: true, message: response.message };
    } catch (err: unknown) {
      const message = getApiErrorMessage(err, 'Failed to reset password.');
      showToast(message, 'error');
      return { ok: false, message };
    }
  };

  const handleRequestFromGallery = (mentor: GalleryMentor) => {
    showToast(
      `Sign in or create an account to request a session with ${mentor.name}.`,
      'info',
    );
    openAuthModal('register');
  };

  return (
    <>
      <header className="preview-header landing-header">
        <Link
          className="wordmark"
          ref={wordmarkRef}
          to="/"
          aria-label={`${branding.platformName} home`}
          style={{ '--wordmark-mask': `url("${mentorQLogo}")` } as CSSProperties}
        >
          <BrandLogo
            className="brand-mark"
            src={branding.logoUrl}
            alt={branding.platformName}
            width={58}
            height={38}
          />
        </Link>

        <div className="header-actions" role="group" aria-label="Account actions">
          <button
            type="button"
            className="dock-theme-btn"
            onClick={event => toggleTheme(event.currentTarget)}
            aria-label={
              theme === 'dark' ? 'Switch to light mode' : 'Switch to dark mode'
            }
            title={theme === 'dark' ? 'Switch to light mode' : 'Switch to dark mode'}
          >
            {theme === 'dark' ? (
              <svg
                width="20"
                height="20"
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                strokeWidth="1.75"
                strokeLinecap="round"
                strokeLinejoin="round"
                aria-hidden="true"
              >
                <circle cx="12" cy="12" r="4" />
                <path d="M12 2v2m0 16v2M4.93 4.93l1.41 1.41m11.32 11.32 1.41 1.41M2 12h2m16 0h2M4.93 19.07l1.41-1.41m11.32-11.32 1.41-1.41" />
              </svg>
            ) : (
              <svg
                width="20"
                height="20"
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                strokeWidth="1.75"
                strokeLinecap="round"
                strokeLinejoin="round"
                aria-hidden="true"
              >
                <path d="M21 12.79A9 9 0 1 1 11.21 3 7 7 0 0 0 21 12.79Z" />
              </svg>
            )}
          </button>

          <Button
            type="button"
            variant="secondary"
            onClick={() => openAuthModal('student')}
          >
            Log in
          </Button>
          <Button
            type="button"
            variant="primary"
            onClick={() => openAuthModal('register')}
          >
            Register
          </Button>
        </div>
      </header>

      <main className="preview-main">
        <section className="hero" aria-labelledby="landing-hero-title">
          <div>
            <small>1:1 mentorship cohorts</small>
            <h1 id="landing-hero-title">
              Live mentorship<span>.</span>
            </h1>
            <p className="text-[var(--mqds-muted)] text-base sm:text-lg leading-relaxed max-w-[44ch] mb-6">
              Join an organized queue, step into timed focus sessions with an active
              mentor, and keep structured study notes for every call.
            </p>
            <div className="flex flex-wrap items-center gap-3">
              <button
                type="button"
                className="cta hero-request"
                onClick={() => openAuthModal('register')}
              >
                Request a session <b aria-hidden="true">{'\u2192'}</b>
              </button>
              <Button
                type="button"
                variant="secondary"
                onClick={() => openAuthModal('student')}
              >
                Student or Mentor login
              </Button>
            </div>
            {onReplayIntro ? (
              <button
                type="button"
                className="play-intro"
                onClick={onReplayIntro}
              >
                Play intro
              </button>
            ) : null}
          </div>

          <MentorOrbit />
        </section>

        <LandingSections
          theme={theme}
          branding={branding}
          onToggleTheme={toggleTheme}
          onOpenAuth={openAuthModal}
          onReplayIntro={() => onReplayIntro?.()}
        />

        <MentorGallery
          heading="Meet the mentors"
          actionLabel="Request a session"
          onRequestSession={handleRequestFromGallery}
        />
      </main>

      <AuthModal
        open={authOpen}
        mode={authMode}
        isLoggingIn={isLoggingIn}
        isRegistering={isRegistering}
        isSendingResetCode={isRequestingResetCode}
        onModeChange={setAuthMode}
        onClose={handleCloseAuth}
        onNavigate={navigate}
        onRequireOtp={handleRequireOtp}
        onLogin={handleLogin}
        onRegister={handleRegister}
        onGoogleLogin={handleGoogleLogin}
        onRequestPasswordReset={handleRequestPasswordReset}
      />

      <OtpVerificationModal
        key={otpState.key}
        open={otpState.open}
        email={otpState.email}
        mode={otpState.mode}
        expectedRole={otpState.expectedRole}
        platformName={branding.platformName}
        isRequestingResetCode={isRequestingResetCode}
        isVerifyingResetCode={isVerifyingResetCode}
        isResettingPassword={isResettingPassword}
        isSendingOtp={isSendingOtp}
        isVerifyingOtp={isVerifyingOtp}
        onSendOtp={handleSendOtp}
        onResendOtp={handleResendOtp}
        onVerifyOtp={handleVerifyOtp}
        onNavigate={navigate}
        onRequestResetCode={handleRequestPasswordReset}
        onVerifyResetCode={handleVerifyResetCode}
        onResetPassword={handleResetPassword}
        onClose={handleCloseOtp}
        onSuccessLoginRedirect={() => openAuthModal('student')}
      />
    </>
  );
}

export default LandingPage;
