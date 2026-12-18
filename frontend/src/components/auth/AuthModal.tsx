import { useEffect, useId, useRef, useState } from 'react';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import {
  AnimatedTextField,
  AuthenticationForm,
  Button,
  lightTheme,
} from '@/design-system';
import {
  closeModal,
  closeModalOnEscape,
} from '@/design-system/lib/dialog-motion';
import type {
  AuthActionResult,
  AuthLoginCredentials,
  AuthLoginResult,
  AuthModalMode,
  AuthOtpRequest,
  AuthPortalRole,
  RegisterRequest,
} from '@/types/auth.types';

const PASSWORD_MIN_LENGTH = 8;
const FULL_NAME_MAX_LENGTH = 80;

const forgotPasswordSchema = z.object({
  email: z
    .string()
    .trim()
    .min(1, 'Enter your email address.')
    .email('Enter a valid email address.'),
});

const loginSchema = z.object({
  email: z
    .string()
    .trim()
    .min(1, 'Enter your email address.')
    .email('Enter a valid email address.'),
  password: z.string().min(1, 'Enter your password.'),
});

const registerSchema = z
  .object({
    fullName: z
      .string()
      .trim()
      .min(1, 'Enter your full name.')
      .max(
        FULL_NAME_MAX_LENGTH,
        `Full name must be ${FULL_NAME_MAX_LENGTH} characters or fewer.`,
      ),
    role: z.enum(['student', 'mentor']),
    email: z
      .string()
      .trim()
      .min(1, 'Enter your email address.')
      .email('Enter a valid email address.'),
    password: z
      .string()
      .min(
        PASSWORD_MIN_LENGTH,
        `Password must be at least ${PASSWORD_MIN_LENGTH} characters.`,
      )
      .regex(/[A-Z]/, 'Include at least one uppercase letter.')
      .regex(/[a-z]/, 'Include at least one lowercase letter.')
      .regex(/[0-9]/, 'Include at least one number.')
      .regex(/[^A-Za-z0-9]/, 'Include at least one special character.'),
    confirmPassword: z.string().min(1, 'Confirm your password.'),
  })
  .refine((values) => values.password === values.confirmPassword, {
    message: 'Passwords do not match.',
    path: ['confirmPassword'],
  });

type ForgotPasswordFormData = z.infer<typeof forgotPasswordSchema>;
type LoginFormData = z.infer<typeof loginSchema>;
type RegisterFormData = z.infer<typeof registerSchema>;

export interface AuthModalProps {
  open: boolean;
  mode: AuthModalMode;
  isLoggingIn: boolean;
  isRegistering: boolean;
  isSendingResetCode: boolean;
  onModeChange: (mode: AuthModalMode) => void;
  onClose: () => void;
  onNavigate: (path: string) => void;
  onRequireOtp: (payload: AuthOtpRequest) => void;
  onLogin: (
    credentials: AuthLoginCredentials,
    expectedRole: AuthPortalRole,
  ) => Promise<AuthLoginResult>;
  onRegister: (request: RegisterRequest) => Promise<AuthActionResult>;
  onGoogleLogin: (expectedRole: AuthPortalRole) => void;
  onRequestPasswordReset: (email: string) => Promise<AuthActionResult>;
}

export function AuthModal({
  open,
  mode,
  isLoggingIn,
  isRegistering,
  isSendingResetCode,
  onModeChange,
  onClose,
  onNavigate,
  onRequireOtp,
  onLogin,
  onRegister,
  onGoogleLogin,
  onRequestPasswordReset,
}: AuthModalProps) {
  const dialogRef = useRef<HTMLDialogElement>(null);
  const titleId = useId();
  const passwordId = useId();
  const registerPasswordId = useId();
  const registerPasswordHintId = useId();

  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [passwordVisible, setPasswordVisible] = useState(false);

  const loginForm = useForm<LoginFormData>({
    resolver: zodResolver(loginSchema),
    defaultValues: { email: '', password: '' },
  });
  const { register: registerLoginField, formState: { errors: loginErrors } } =
    loginForm;

  const forgotForm = useForm<ForgotPasswordFormData>({
    resolver: zodResolver(forgotPasswordSchema),
    defaultValues: { email: '' },
  });
  const {
    register: registerForgotField,
    formState: { errors: forgotErrors },
    reset: resetForgotForm,
  } = forgotForm;

  const registerForm = useForm<RegisterFormData>({
    resolver: zodResolver(registerSchema),
    defaultValues: {
      fullName: '',
      role: 'student',
      email: '',
      password: '',
      confirmPassword: '',
    },
  });
  const {
    register: registerSignupField,
    formState: { errors: registerErrors },
    reset: resetRegisterForm,
  } = registerForm;

  const isBusy = isLoggingIn || isRegistering || isSendingResetCode;

  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;

    if (open) {
      if (!dialog.open) {
        dialog.showModal();
      }
      return;
    }

    if (dialog.open) {
      closeModal(dialog);
    }
  }, [open]);

  const handleClose = () => {
    setErrorMessage(null);
    onClose();
  };

  const handleRequestClose = () => {
    closeModal(dialogRef.current);
  };

  const handleSwitchMode = (nextMode: AuthModalMode) => {
    setErrorMessage(null);
    setPasswordVisible(false);
    loginForm.reset();
    resetForgotForm();
    resetRegisterForm();
    onModeChange(nextMode);
  };

  const clearSubmitError = () => {
    if (errorMessage) setErrorMessage(null);
  };

  const getDefaultHint = (): string => {
    if (isBusy) return 'Submitting your details...';
    if (errorMessage) return errorMessage;
    if (mode === 'register') {
      return `Use at least ${PASSWORD_MIN_LENGTH} characters with uppercase, lowercase, a number, and a special character.`;
    }
    if (mode === 'mentor') {
      return 'Sign in with your mentor account to review incoming requests.';
    }
    if (mode === 'forgot-password') {
      return 'Enter your account email and we will send a 6-digit reset code if an account exists.';
    }
    return 'Sign in to view your queue, mentors, and live sessions.';
  };

  const submitLogin = async (
    credentials: LoginFormData,
    expectedRole: AuthPortalRole,
  ) => {
    if (dialogRef.current?.dataset.closing || isBusy) return;
    setErrorMessage(null);

    const result = await onLogin(credentials, expectedRole);
    if (!result.ok) {
      setErrorMessage(result.message);
      if (result.requiresVerification) {
        closeModal(dialogRef.current, () => {
          onClose();
          onRequireOtp({
            email: credentials.email,
            mode: 'verify',
            expectedRole,
          });
        });
      }
      return;
    }

    closeModal(dialogRef.current, () => {
      onClose();
      onNavigate(result.redirectTo);
    });
  };

  const submitLoginForm = async (data: LoginFormData) => {
    const expectedRole: AuthPortalRole = mode === 'mentor' ? 'MENTOR' : 'STUDENT';
    await submitLogin(data, expectedRole);
  };

  const submitRegister = async (data: RegisterFormData) => {
    if (dialogRef.current?.dataset.closing || isBusy) return;
    setErrorMessage(null);

    const role: AuthPortalRole = data.role === 'mentor' ? 'MENTOR' : 'STUDENT';
    const request: RegisterRequest = {
      fullName: data.fullName,
      email: data.email,
      password: data.password,
      role,
    };

    const result = await onRegister(request);
    if (!result.ok) {
      setErrorMessage(result.message);
      return;
    }

    closeModal(dialogRef.current, () => {
      onClose();
      onRequireOtp({
        email: data.email,
        mode: 'verify',
        expectedRole: role,
      });
    });
  };

  const submitForgotPassword = async ({ email }: ForgotPasswordFormData) => {
    if (dialogRef.current?.dataset.closing || isBusy) return;
    setErrorMessage(null);

    const result = await onRequestPasswordReset(email);
    if (!result.ok) {
      setErrorMessage(result.message);
      return;
    }

    closeModal(dialogRef.current, () => {
      onClose();
      onRequireOtp({ email, mode: 'reset' });
    });
  };

  const handleGoogleLogin = () => {
    const expectedRole: AuthPortalRole = mode === 'mentor' ? 'MENTOR' : 'STUDENT';
    onGoogleLogin(expectedRole);
  };

  const registerFieldError =
    registerErrors.fullName?.message ??
    registerErrors.role?.message ??
    registerErrors.email?.message ??
    registerErrors.password?.message ??
    registerErrors.confirmPassword?.message;

  return (
    <dialog
      className="auth-dialog"
      data-mqds={lightTheme}
      ref={dialogRef}
      aria-labelledby={titleId}
      onClose={handleClose}
      onCancel={closeModalOnEscape}
    >
      {mode === 'forgot-password' ? (
        <AuthenticationForm
          mode="student"
          titleId={titleId}
          title="Reset password"
          onClose={handleRequestClose}
          onSubmit={() => {}}
        >
          <p
            className="auth-hint"
            role={errorMessage || forgotErrors.email ? 'alert' : undefined}
          >
            {forgotErrors.email?.message ?? getDefaultHint()}
          </p>
          <form
            onSubmit={(event) =>
              void forgotForm.handleSubmit(submitForgotPassword)(event)
            }
            noValidate
          >
            <label>
              Email
              <AnimatedTextField>
                <input
                  type="email"
                  autoComplete="email"
                  placeholder="you@university.edu"
                  required
                  autoFocus
                  aria-invalid={forgotErrors.email ? true : undefined}
                  {...registerForgotField('email', {
                    onChange: clearSubmitError,
                  })}
                />
              </AnimatedTextField>
            </label>
            <Button
              className="cta auth-submit"
              type="submit"
              disabled={isSendingResetCode}
            >
              {isSendingResetCode ? 'Sending code...' : 'Send reset code'}
            </Button>
          </form>
          <div className="auth-switch">
            <button type="button" onClick={() => handleSwitchMode('student')}>
              Student login
            </button>
            <button type="button" onClick={() => handleSwitchMode('mentor')}>
              Mentor login
            </button>
            <button type="button" onClick={() => handleSwitchMode('register')}>
              Register
            </button>
          </div>
        </AuthenticationForm>
      ) : mode === 'register' ? (
        <AuthenticationForm
          key="register"
          mode="register"
          titleId={titleId}
          onClose={handleRequestClose}
          onSubmit={() => {}}
        >
          <p
            className="auth-hint"
            role={errorMessage || registerFieldError ? 'alert' : undefined}
          >
            {registerFieldError ?? getDefaultHint()}
          </p>
          <form
            onSubmit={(event) =>
              void registerForm.handleSubmit(submitRegister)(event)
            }
            noValidate
          >
            <label>
              Full name
              <AnimatedTextField>
                <input
                  type="text"
                  autoComplete="name"
                  maxLength={FULL_NAME_MAX_LENGTH}
                  required
                  autoFocus
                  aria-invalid={registerErrors.fullName ? true : undefined}
                  {...registerSignupField('fullName', {
                    onChange: clearSubmitError,
                  })}
                />
              </AnimatedTextField>
            </label>
            <label>
              Register as
              <select
                aria-invalid={registerErrors.role ? true : undefined}
                {...registerSignupField('role')}
              >
                <option value="student">Student</option>
                <option value="mentor">Mentor</option>
              </select>
            </label>
            <label>
              Email
              <AnimatedTextField>
                <input
                  type="email"
                  autoComplete="email"
                  required
                  aria-invalid={registerErrors.email ? true : undefined}
                  {...registerSignupField('email', {
                    onChange: clearSubmitError,
                  })}
                />
              </AnimatedTextField>
            </label>
            <div className="auth-password">
              <label htmlFor={registerPasswordId}>Password</label>
              <div className="auth-password-field">
                <AnimatedTextField sensitive>
                  <input
                    id={registerPasswordId}
                    type={passwordVisible ? 'text' : 'password'}
                    autoComplete="new-password"
                    required
                    minLength={PASSWORD_MIN_LENGTH}
                    aria-describedby={registerPasswordHintId}
                    aria-invalid={registerErrors.password ? true : undefined}
                    {...registerSignupField('password', {
                      onChange: clearSubmitError,
                    })}
                  />
                </AnimatedTextField>
                <button
                  type="button"
                  aria-label={passwordVisible ? 'Hide password' : 'Show password'}
                  title={passwordVisible ? 'Hide password' : 'Show password'}
                  aria-controls={registerPasswordId}
                  onClick={() => setPasswordVisible((show) => !show)}
                />
              </div>
            </div>
            <p id={registerPasswordHintId} className="auth-hint auth-password-hint">
              Use at least {PASSWORD_MIN_LENGTH} characters.
            </p>
            <label>
              Confirm password
              <AnimatedTextField sensitive>
                <input
                  type={passwordVisible ? 'text' : 'password'}
                  autoComplete="new-password"
                  required
                  aria-invalid={registerErrors.confirmPassword ? true : undefined}
                  {...registerSignupField('confirmPassword', {
                    onChange: clearSubmitError,
                  })}
                />
              </AnimatedTextField>
            </label>
            <Button
              className="cta auth-submit"
              type="submit"
              disabled={isRegistering}
            >
              {isRegistering ? 'Creating account...' : 'Continue to verification'}
            </Button>
          </form>
          <div className="auth-switch">
            <button type="button" onClick={() => handleSwitchMode('student')}>
              Student login
            </button>
            <button type="button" onClick={() => handleSwitchMode('mentor')}>
              Mentor login
            </button>
            <button
              type="button"
              onClick={() => handleSwitchMode('forgot-password')}
            >
              Forgot password?
            </button>
          </div>
        </AuthenticationForm>
      ) : (
        <AuthenticationForm
          key={mode}
          mode={mode}
          titleId={titleId}
          onClose={handleRequestClose}
          onSubmit={() => {}}
        >
          <p
            className="auth-hint"
            role={
              errorMessage || loginErrors.email || loginErrors.password
                ? 'alert'
                : undefined
            }
          >
            {loginErrors.email?.message ??
              loginErrors.password?.message ??
              getDefaultHint()}
          </p>
          <form
            onSubmit={(event) =>
              void loginForm.handleSubmit(submitLoginForm)(event)
            }
            noValidate
          >
            <label>
              Email
              <AnimatedTextField>
                <input
                  type="email"
                  autoComplete="username"
                  required
                  autoFocus
                  aria-invalid={loginErrors.email ? true : undefined}
                  {...registerLoginField('email', {
                    onChange: clearSubmitError,
                  })}
                />
              </AnimatedTextField>
            </label>
            <div className="auth-password">
              <label htmlFor={passwordId}>Password</label>
              <div className="auth-password-field">
                <AnimatedTextField sensitive>
                  <input
                    id={passwordId}
                    type={passwordVisible ? 'text' : 'password'}
                    autoComplete="current-password"
                    required
                    aria-invalid={loginErrors.password ? true : undefined}
                    {...registerLoginField('password', {
                      onChange: clearSubmitError,
                    })}
                  />
                </AnimatedTextField>
                <button
                  type="button"
                  aria-label={passwordVisible ? 'Hide password' : 'Show password'}
                  title={passwordVisible ? 'Hide password' : 'Show password'}
                  aria-controls={passwordId}
                  onClick={() => setPasswordVisible((show) => !show)}
                />
              </div>
            </div>
            <Button
              className="cta auth-submit"
              type="submit"
              disabled={isLoggingIn}
            >
              {isLoggingIn ? 'Logging in...' : 'Log in'}
            </Button>
            <Button
              type="button"
              variant="secondary"
              className="w-full"
              onClick={handleGoogleLogin}
              disabled={isBusy}
            >
              Sign in with Google
            </Button>
          </form>
          <div className="auth-switch">
            <button type="button" onClick={() => handleSwitchMode('register')}>
              Register
            </button>
            <button
              type="button"
              onClick={() =>
                handleSwitchMode(mode === 'student' ? 'mentor' : 'student')
              }
            >
              {mode === 'student' ? 'Mentor login' : 'Student login'}
            </button>
            <button
              type="button"
              onClick={() => handleSwitchMode('forgot-password')}
            >
              Forgot password?
            </button>
          </div>
        </AuthenticationForm>
      )}
    </dialog>
  );
}
