import { useState, type FormEvent } from 'react';
import { Navigate, useNavigate } from 'react-router-dom';
import { useAuth } from '../domains/auth/AuthContext';
import { setAuthenticatedUserPassword } from '../domains/auth/authService';
import { parseApiError } from '../shared/utils/errorHandler';
import Spinner from '../shared/components/Spinner';
import Button from '../shared/components/Button';

export function SetupPasswordPage() {
  const navigate = useNavigate();
  const { user, loading: authLoading, refreshUserProfile, logout } = useAuth();
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  const handleLogout = async () => {
    await logout();
    navigate('/login', { replace: true });
  };

  const handleSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setError(null);
    if (!user || user.has_password) {
      setError('Esta cuenta no requiere configurar una contraseña.');
      return;
    }
    if (password !== confirmPassword) {
      setError('Las contraseñas no coinciden.');
      return;
    }

    setSubmitting(true);
    try {
      await setAuthenticatedUserPassword(password);
      await refreshUserProfile();
      navigate('/clients', { replace: true });
    } catch (requestError: unknown) {
      setError(parseApiError(requestError).message);
    } finally {
      setSubmitting(false);
    }
  };

  if (authLoading) {
    return (
      <div className="min-h-screen flex items-center justify-center">
        <Spinner />
      </div>
    );
  }

  if (!user) {
    return <Navigate to="/login" replace />;
  }

  if (user.has_password) {
    return <Navigate to="/clients" replace />;
  }

  return (
    <main className="min-h-screen flex items-center justify-center p-4">
      <section className="w-full max-w-md space-y-6 rounded-2xl border border-ui bg-surface p-8 shadow-xl">
        <header className="text-center">
          <h1 className="text-2xl font-bold text-foreground">Configura tu cuenta</h1>
          <p className="mt-2 text-sm text-secondary">
            Antes de continuar, crea una contraseña de al menos 8 caracteres para tu cuenta.
          </p>
        </header>

        {error && (
          <div role="alert" className="rounded-lg border border-rose-200 bg-rose-50 p-3 text-sm text-rose-700 dark:border-rose-800 dark:bg-rose-950/40 dark:text-rose-300">
            {error}
          </div>
        )}

        <form onSubmit={handleSubmit} className="space-y-4">
          <label className="block text-sm font-medium text-foreground">
            Nueva contraseña
            <input
              type="password"
              required
              minLength={8}
              autoComplete="new-password"
              value={password}
              onChange={(event) => setPassword(event.target.value)}
              className="mt-1 w-full rounded-lg border border-ui bg-muted px-3 py-2 text-sm focus:bg-surface focus:outline-none focus:ring-2 focus:ring-brand"
            />
          </label>
          <label className="block text-sm font-medium text-foreground">
            Confirmar contraseña
            <input
              type="password"
              required
              minLength={8}
              autoComplete="new-password"
              value={confirmPassword}
              onChange={(event) => setConfirmPassword(event.target.value)}
              className="mt-1 w-full rounded-lg border border-ui bg-muted px-3 py-2 text-sm focus:bg-surface focus:outline-none focus:ring-2 focus:ring-brand"
            />
          </label>
          <Button
            type="submit"
            disabled={submitting}
            className="w-full py-2.5"
          >
            {submitting ? 'Guardando...' : 'Guardar contraseña'}
          </Button>
        </form>

        <p className="text-center text-sm text-secondary">
          <button
            type="button"
            onClick={() => void handleLogout()}
            className="text-brand hover:underline"
          >
            Cerrar sesión
          </button>
        </p>
      </section>
    </main>
  );
}
