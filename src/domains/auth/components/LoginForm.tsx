import React from 'react';
import { useNavigate } from 'react-router-dom';
import { useLoginForm } from '../useLoginForm';
import {
  isUserApprovalPendingError,
  USER_APPROVAL_PENDING_MESSAGE,
} from '../approvalErrors';
import { clearAuthToken } from '../../../core/tokenHelper';
import GoogleLoginButton from './GoogleLoginButton';
import Button from '../../../shared/components/Button';

export const LoginForm: React.FC = () => {
  const navigate = useNavigate();
  const {
    email,
    setEmail,
    password,
    setPassword,
    loading,
    errorMessage,
    handleSubmit,
  } = useLoginForm();
  const handleLoginSubmit = async (event: React.FormEvent<HTMLFormElement>) => {
    try {
      await handleSubmit(event);
    } catch (error: unknown) {
      if (isUserApprovalPendingError(error)) {
        clearAuthToken();
        navigate('/login', {
          replace: true,
          state: { approvalMessage: USER_APPROVAL_PENDING_MESSAGE },
        });
      }
    }
  };

  return (
    <form onSubmit={handleLoginSubmit} className="flex flex-col gap-4" aria-busy={loading}>
      {errorMessage && (
        <div role="alert" className="p-3 text-xs text-rose-700 bg-rose-50 border border-rose-200 rounded-lg animate-in fade-in dark:border-rose-800 dark:bg-rose-950/40 dark:text-rose-300">
          {errorMessage}
        </div>
      )}

      <div>
        <label
          htmlFor="login-email"
          className="block text-xs font-semibold text-secondary uppercase tracking-wider mb-1.5"
        >
          Correo Electrónico
        </label>
        <input
          id="login-email"
          type="email"
          name="email"
          autoComplete="username"
          required
          value={email}
          onChange={(e) => setEmail(e.target.value)}
          placeholder="tu@correo.com"
          className="w-full bg-muted border border-ui rounded-md py-2 px-3 text-sm text-foreground focus:outline-none focus:ring-1 focus:ring-brand"
        />
      </div>

      <div>
        <label
          htmlFor="login-password"
          className="block text-xs font-semibold text-secondary uppercase tracking-wider mb-1.5"
        >
          Contraseña
        </label>
        <input
          id="login-password"
          type="password"
          name="password"
          autoComplete="current-password"
          required
          value={password}
          onChange={(e) => setPassword(e.target.value)}
          placeholder="••••••••"
          className="w-full bg-muted border border-ui rounded-md py-2 px-3 text-sm text-foreground focus:outline-none focus:ring-1 focus:ring-brand"
        />
      </div>

      <Button
        type="submit"
        disabled={loading}
        className="w-full py-2.5 cursor-pointer"
      >
        {loading ? 'Iniciando sesión...' : 'Iniciar Sesión'}
      </Button>

      <div className="flex items-center gap-4 py-1" aria-hidden="true">
        <div className="flex-grow border-t border-ui" />
        <span className="text-xs font-medium uppercase text-secondary">o</span>
        <div className="flex-grow border-t border-ui" />
      </div>

      <div className="flex justify-center">
        <GoogleLoginButton />
      </div>
    </form>
  );
};

export default LoginForm;