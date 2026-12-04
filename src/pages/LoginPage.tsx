import React from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import { Moon, Sun } from 'lucide-react';
import LoginForm from '../domains/auth/components/LoginForm';
import ForgotPasswordForm from '../domains/auth/components/ForgotPasswordForm';
import brandLogo from '../assets/brand/00_Log.png';
import { useTheme } from '../shared/theme/themeContext';

export const LoginPage: React.FC = () => {
  const location = useLocation();
  const navigate = useNavigate();
  const { theme, toggleTheme } = useTheme();
  const locationState = location.state as
    | {
        message?: string;
        approvalMessage?: string;
        accountMessage?: string;
      }
    | null;
  const successMessage = locationState?.message;
  const approvalMessage = locationState?.approvalMessage;
  const accountMessage = locationState?.accountMessage;

  const closeApprovalModal = () => {
    navigate('/login', { replace: true, state: null });
  };

  return (
    <div className="flex min-h-screen flex-col bg-transparent">
      <header className="sticky top-0 z-40 border-b border-ui bg-surface/90 backdrop-blur">
        <div className="flex items-center justify-between gap-[10.72px] px-8 py-[10.5px]">
          <img
            src={brandLogo}
            alt="SmartHardening"
            className="block h-auto w-[128.64px] max-w-full shrink-0 object-contain dark:brightness-0 dark:invert md:w-[160.8px] lg:w-[192.96px]"
          />
          <button
            type="button"
            onClick={toggleTheme}
            aria-label={theme === 'dark' ? 'Cambiar a modo claro' : 'Cambiar a modo oscuro'}
            aria-pressed={theme === 'dark'}
            title={theme === 'dark' ? 'Cambiar a modo claro' : 'Cambiar a modo oscuro'}
            className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-md text-secondary transition-colors hover:bg-muted hover:text-foreground focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand"
          >
            {theme === 'dark'
              ? <Sun className="h-4 w-4" aria-hidden="true" />
              : <Moon className="h-4 w-4" aria-hidden="true" />}
          </button>
        </div>
      </header>
      <main className="flex flex-1 items-center justify-center bg-transparent p-4 sm:p-8">
        <section aria-labelledby="login-title" className="w-full max-w-md">
          <div className="bg-surface w-full space-y-6 rounded-xl border border-ui p-8 shadow-xl">
            <h1 id="login-title" className="text-center text-2xl font-bold text-foreground">
              Iniciar sesión
            </h1>

            {successMessage && (
              <div role="status" className="rounded-lg border border-emerald-200 bg-emerald-50 p-3 text-sm text-emerald-700 dark:border-emerald-800 dark:bg-emerald-950/40 dark:text-emerald-300">
                {successMessage}
              </div>
            )}
            {accountMessage && (
              <div role="alert" className="rounded-lg border border-rose-200 bg-rose-50 p-3 text-sm text-rose-800 dark:border-rose-800 dark:bg-rose-950/40 dark:text-rose-300">
                {accountMessage}
              </div>
            )}

            <LoginForm />
            <ForgotPasswordForm />
          </div>
        </section>
      </main>
      {approvalMessage && (
        <div className="fixed inset-0 !m-0 z-50 flex items-center justify-center bg-black/50 p-4">
          <section
            role="dialog"
            aria-modal="true"
            aria-labelledby="approval-modal-title"
            className="w-full max-w-md space-y-4 rounded-xl bg-surface p-6 shadow-2xl"
          >
            <h2 id="approval-modal-title" className="text-lg font-bold text-foreground">
              Aprobación pendiente
            </h2>
            <p role="status" className="text-sm text-foreground">
              {approvalMessage}
            </p>
            <button
              type="button"
              onClick={closeApprovalModal}
              className="w-full rounded-lg border border-ui px-4 py-2 text-sm font-medium text-foreground"
            >
              Entendido
            </button>
          </section>
        </div>
      )}
    </div>
  );
};

export default LoginPage;