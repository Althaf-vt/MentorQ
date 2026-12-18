import { useEffect, useRef, useState } from 'react';
import { Controller, useForm, useWatch } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import {
  Badge,
  Button,
  Input,
  Modal,
  OtpInput,
  lightTheme,
} from '@/design-system';
import type {
  AuthActionResult,
  AuthPortalRole,
  OtpVerificationMode,
  ResetPasswordRequest,
  VerifyOtpRequest,
  VerifyOtpResult,
  VerifyResetOtpRequest,
  VerifyResetOtpResult,
} from '@/types/auth.types';

const OTP_CODE_LENGTH = 6;
const OTP_TTL_MS = 300_000;
const OTP_RESEND_COOLDOWN_MS = 60_000;
const PASSWORD_MIN_LENGTH = 8;
const OTP_CODE_PATTERN = new RegExp(`^\\d{${OTP_CODE_LENGTH}}$`);

const emailSchema = z.object({
  email: z
    .string()
    .trim()
    .min(1, 'Enter your email address.')
    .email('Enter a valid email address.'),
});

const otpSchema = z.object({
  otp: z
    .string()
    .regex(OTP_CODE_PATTERN, `Enter the ${OTP_CODE_LENGTH}-digit code.`),
});

const resetPasswordSchema = z
  .object({
    newPassword: z
      .string()
      .min(
        PASSWORD_MIN_LENGTH,
        `Password must be at least ${PASSWORD_MIN_LENGTH} characters.`,
      )
      .regex(/[A-Z]/, 'Include at least one uppercase letter.')
      .regex(/[a-z]/, 'Include at least one lowercase letter.')
      .regex(/[0-9]/, 'Include at least one number.')
      .regex(/[^A-Za-z0-9]/, 'Include at least one special character.'),
    confirmPassword: z.string().min(1, 'Confirm your new password.'),
  })
  .refine((values) => values.newPassword === values.confirmPassword, {
    message: 'Passwords do not match.',
    path: ['confirmPassword'],
  });

type EmailFormData = z.infer<typeof emailSchema>;
type OtpFormData = z.infer<typeof otpSchema>;
type ResetPasswordFormData = z.infer<typeof resetPasswordSchema>;

export interface OtpVerificationModalProps {
  open: boolean;
  email?: string;
  mode?: OtpVerificationMode;
  expectedRole?: AuthPortalRole;
  platformName: string;
  isRequestingResetCode: boolean;
  isVerifyingResetCode: boolean;
  isResettingPassword: boolean;
  isSendingOtp: boolean;
  isVerifyingOtp: boolean;
  onClose: () => void;
  onSuccessLoginRedirect?: () => void;
  onNavigate: (path: string) => void;
  onRequestResetCode: (email: string) => Promise<AuthActionResult>;
  onVerifyResetCode: (
    request: VerifyResetOtpRequest,
  ) => Promise<VerifyResetOtpResult>;
  onResetPassword: (request: ResetPasswordRequest) => Promise<AuthActionResult>;
  onSendOtp: (email: string) => Promise<AuthActionResult>;
  onResendOtp: (email: string) => Promise<AuthActionResult>;
  onVerifyOtp: (request: VerifyOtpRequest) => Promise<VerifyOtpResult>;
}

function createTimingWindow() {
  const now = Date.now();
  return {
    expiresAt: now + OTP_TTL_MS,
    resendAt: now + OTP_RESEND_COOLDOWN_MS,
  };
}

function getRemainingSeconds(deadline: number, now: number): number {
  return Math.max(0, Math.ceil((deadline - now) / 1000));
}

function formatClock(seconds: number): string {
  return `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, '0')}`;
}

export function OtpVerificationModal({
  open,
  email: initialEmail = '',
  mode = 'verify',
  expectedRole,
  platformName,
  isRequestingResetCode,
  isVerifyingResetCode,
  isResettingPassword,
  isSendingOtp,
  isVerifyingOtp,
  onClose,
  onSuccessLoginRedirect,
  onNavigate,
  onRequestResetCode,
  onVerifyResetCode,
  onResetPassword,
  onSendOtp,
  onResendOtp,
  onVerifyOtp,
}: OtpVerificationModalProps) {
  const otpInputRef = useRef<HTMLInputElement>(null);
  const doneButtonRef = useRef<HTMLButtonElement>(null);

  const [email, setEmail] = useState(initialEmail);
  const [step, setStep] = useState<'email' | 'otp' | 'new-password'>(
    initialEmail ? 'otp' : 'email',
  );
  const [timing, setTiming] = useState(createTimingWindow);
  const [now, setNow] = useState(Date.now);
  const [resetToken, setResetToken] = useState<string | null>(null);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [verified, setVerified] = useState(false);
  const [verifiedDestination, setVerifiedDestination] = useState<string | null>(
    null,
  );

  const emailForm = useForm<EmailFormData>({
    resolver: zodResolver(emailSchema),
    defaultValues: { email: initialEmail },
  });
  const otpForm = useForm<OtpFormData>({
    resolver: zodResolver(otpSchema),
    defaultValues: { otp: '' },
  });
  const resetPasswordForm = useForm<ResetPasswordFormData>({
    resolver: zodResolver(resetPasswordSchema),
    defaultValues: { newPassword: '', confirmPassword: '' },
  });

  const code =
    useWatch({ control: otpForm.control, name: 'otp', defaultValue: '' }) ?? '';
  const isSending = mode === 'reset' ? isRequestingResetCode : isSendingOtp;
  const isVerifying = mode === 'reset' ? isVerifyingResetCode : isVerifyingOtp;
  const expiresIn = getRemainingSeconds(timing.expiresAt, now);
  const resendIn = getRemainingSeconds(timing.resendAt, now);

  useEffect(() => {
    if (!open || step !== 'otp' || verified) return;
    otpInputRef.current?.focus();
    const timer = window.setInterval(() => setNow(Date.now()), 250);
    return () => window.clearInterval(timer);
  }, [open, step, verified]);

  useEffect(() => {
    if (verified) {
      doneButtonRef.current?.focus();
    }
  }, [verified]);

  const advanceToOtpStep = (targetEmail: string, noticeMessage: string) => {
    setEmail(targetEmail);
    setStep('otp');
    setTiming(createTimingWindow());
    setNow(Date.now());
    otpForm.reset({ otp: '' });
    setNotice(noticeMessage);
  };

  const handleOpenChange = (nextOpen: boolean) => {
    if (!nextOpen) {
      if (verifiedDestination) {
        onNavigate(verifiedDestination);
      }
      onClose();
    }
  };

  const submitEmail = async ({ email: targetEmail }: EmailFormData) => {
    if (!open || isSending) return;
    setError('');
    setNotice('');

    if (mode === 'reset') {
      const result = await onRequestResetCode(targetEmail);
      if (!result.ok) {
        setError(result.message);
        return;
      }
      advanceToOtpStep(targetEmail, 'Reset code sent.');
      return;
    }

    const result = await onSendOtp(targetEmail);
    if (!result.ok) {
      setError(result.message);
      return;
    }
    advanceToOtpStep(targetEmail, 'Verification code sent.');
  };

  const submitVerifyCode = async ({ otp }: OtpFormData) => {
    if (!open || isVerifying) return;

    if (Date.now() >= timing.expiresAt) {
      setError('This code expired. Request a new one.');
      return;
    }

    setError('');
    setNotice('');

    if (mode === 'reset') {
      const result = await onVerifyResetCode({ email: email.trim(), otp });
      if (!result.ok) {
        setError(result.message);
        otpInputRef.current?.focus();
        otpInputRef.current?.select();
        return;
      }
      setResetToken(result.resetToken);
      resetPasswordForm.reset();
      setStep('new-password');
      return;
    }

    const result = await onVerifyOtp({
      email: email.trim(),
      otp,
      expectedRole,
    });
    if (!result.ok) {
      setError(result.message);
      otpInputRef.current?.focus();
      otpInputRef.current?.select();
      return;
    }

    setVerifiedDestination(result.redirectTo);
    setVerified(true);
  };

  const submitResetPassword = async ({ newPassword }: ResetPasswordFormData) => {
    if (!open || !resetToken || isResettingPassword) return;
    setError('');
    setNotice('');

    const result = await onResetPassword({ resetToken, newPassword });
    if (!result.ok) {
      setError(result.message);
      return;
    }

    setResetToken(null);
    setVerifiedDestination(null);
    setVerified(true);
  };

  const handleResend = async () => {
    if (!open || Date.now() < timing.resendAt || isSending) return;
    setError('');
    setNotice('');

    if (mode === 'reset') {
      const result = await onRequestResetCode(email.trim());
      if (!result.ok) {
        setError(result.message);
        return;
      }
      setTiming(createTimingWindow());
      setNow(Date.now());
      otpForm.reset({ otp: '' });
      setNotice('A new reset code has been sent.');
      otpInputRef.current?.focus();
      return;
    }

    const result = await onResendOtp(email.trim());
    if (!result.ok) {
      setError(result.message);
      return;
    }
    setTiming(createTimingWindow());
    setNow(Date.now());
    otpForm.reset({ otp: '' });
    setNotice('A new verification code has been sent.');
    otpInputRef.current?.focus();
  };

  const handleDone = () => {
    if (verifiedDestination) {
      onClose();
      onNavigate(verifiedDestination);
      return;
    }
    onClose();
    onSuccessLoginRedirect?.();
  };

  const modalTitle = verified
    ? mode === 'reset'
      ? 'Password updated'
      : 'Email verified'
    : step === 'email'
      ? mode === 'reset'
        ? 'Reset your password'
        : 'Request verification'
      : step === 'new-password'
        ? 'Choose a new password'
        : mode === 'reset'
          ? 'Verify your reset code'
          : 'Verify your code';

  return (
    <div data-mqds={lightTheme}>
      <Modal
        variant="ticket"
        className="otp-dialog"
        open={open}
        onOpenChange={handleOpenChange}
        onAfterClose={onClose}
        title={modalTitle}
        ticketHeader={{
          label: (
            <Badge tone={verified ? 'success' : 'info'}>
              {verified
                ? mode === 'reset'
                  ? 'Password reset'
                  : 'Verified'
                : 'Verification'}
            </Badge>
          ),
        }}
      >
        {verified ? (
          <>
            <p className="otp-success" role="status">
              {verifiedDestination
                ? `Your ${platformName} account is verified and ready.`
                : mode === 'reset'
                  ? 'Your password has been reset. You can now log in with your new password.'
                  : 'Your verification code was confirmed. You may continue to login.'}
            </p>
            <Button
              type="button"
              className="otp-submit"
              ref={doneButtonRef}
              onClick={handleDone}
            >
              <span>
                {verifiedDestination ? 'Continue to dashboard' : 'Back to login'}
              </span>
              <span aria-hidden="true">{'\u2192'}</span>
            </Button>
          </>
        ) : step === 'email' ? (
          <form
            className="otp-form"
            onSubmit={(event) => void emailForm.handleSubmit(submitEmail)(event)}
            noValidate
          >
            <Input
              label="Email address"
              type="email"
              placeholder="you@university.edu"
              error={emailForm.formState.errors.email?.message || error || undefined}
              autoFocus
              {...emailForm.register('email', {
                onChange: () => {
                  if (error) setError('');
                },
              })}
            />
            <Button type="submit" className="otp-submit" disabled={isSending}>
              <span>{isSending ? 'Sending code...' : 'Send code'}</span>
              <span aria-hidden="true">{'\u2192'}</span>
            </Button>
          </form>
        ) : step === 'new-password' ? (
          <form
            className="otp-form"
            onSubmit={(event) =>
              void resetPasswordForm.handleSubmit(submitResetPassword)(event)
            }
            noValidate
          >
            <p className="otp-example">
              <span>Resetting password for</span>
              <strong>{email}</strong>
            </p>
            {error && (
              <p className="text-sm text-[var(--mqds-error)]" role="alert">
                {error}
              </p>
            )}
            <Input
              label="New password"
              type="password"
              autoComplete="new-password"
              placeholder="••••••••"
              hint={`Use at least ${PASSWORD_MIN_LENGTH} characters with uppercase, lowercase, a number, and a special character.`}
              error={resetPasswordForm.formState.errors.newPassword?.message}
              autoFocus
              {...resetPasswordForm.register('newPassword', {
                onChange: () => {
                  if (error) setError('');
                },
              })}
            />
            <Input
              label="Confirm new password"
              type="password"
              autoComplete="new-password"
              placeholder="••••••••"
              error={resetPasswordForm.formState.errors.confirmPassword?.message}
              {...resetPasswordForm.register('confirmPassword', {
                onChange: () => {
                  if (error) setError('');
                },
              })}
            />
            <Button
              type="submit"
              className="otp-submit"
              disabled={isResettingPassword}
            >
              <span>
                {isResettingPassword ? 'Updating password...' : 'Update password'}
              </span>
              <span aria-hidden="true">{'\u2192'}</span>
            </Button>
          </form>
        ) : (
          <form
            className="otp-form"
            onSubmit={(event) => void otpForm.handleSubmit(submitVerifyCode)(event)}
            noValidate
          >
            <p className="otp-example">
              <span>Sent to</span>
              <strong>{email}</strong>
            </p>
            <Controller
              control={otpForm.control}
              name="otp"
              render={({ field }) => (
                <OtpInput
                  label="Verification code"
                  hint={`Enter the ${OTP_CODE_LENGTH}-digit code sent to your inbox.`}
                  error={otpForm.formState.errors.otp?.message || error || undefined}
                  ref={(element) => {
                    field.ref(element);
                    otpInputRef.current = element;
                  }}
                  value={field.value}
                  required
                  onValueChange={(next) => {
                    field.onChange(next);
                    if (error) setError('');
                  }}
                />
              )}
            />
            <div className="otp-timing">
              <span>
                {expiresIn ? (
                  <>
                    Expires in{' '}
                    <strong role="timer">{formatClock(expiresIn)}</strong>
                  </>
                ) : (
                  'Code expired'
                )}
              </span>
              <button
                type="button"
                onClick={handleResend}
                disabled={resendIn > 0 || isSending}
              >
                {resendIn ? (
                  <>
                    Resend in <span role="timer">{formatClock(resendIn)}</span>
                  </>
                ) : isSending ? (
                  'Sending...'
                ) : (
                  'Resend OTP'
                )}
              </button>
            </div>
            <p className="otp-notice" role="status">
              {notice}
            </p>
            <Button
              type="submit"
              className="otp-submit"
              disabled={
                code.length !== OTP_CODE_LENGTH || !expiresIn || isVerifying
              }
            >
              <span>{isVerifying ? 'Verifying...' : 'Verify code'}</span>
              <span aria-hidden="true">{'\u2192'}</span>
            </Button>
          </form>
        )}
      </Modal>
    </div>
  );
}
