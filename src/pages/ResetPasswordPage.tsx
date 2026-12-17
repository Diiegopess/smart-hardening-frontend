import { useState, type FormEvent } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { completePasswordReset } from '../domains/auth/authService';
import { parseApiError } from '../shared/utils/errorHandler';
import Button from '../shared/components/Button';

export function ResetPasswordPage() {
  const navigate = useNavigate();
  const token = new URLSearchParams(window.location.hash.slice(1)).get('token') ?? '';
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  const handleSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setError(null);
    if (!token) {
      setError('El enlace no es válido o está incompleto. Solicita uno nuevo.');
      return;
    }
    if (password !== confirmPassword) {
      setError('Las contraseñas no coinciden.');
      return;
    }

    setSubmitting(true);
    try {
      await completePasswordReset(token, password);
      navigate('/login', {
        replace: true,
        state: { message: 'Tu contraseña se restableció. Ya puedes iniciar sesión.' },
      });
    } catch (requestError: unknown) {
      setError(parseApiError(requestError).message);
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <main className="flex min-h-screen items-center justify-center p-4">
      <section className="w-full max-w-md space-y-6 rounded-2xl border border-ui bg-surface p-8 shadow-xl">
        <header className="text-center">
          <h1 className="text-2xl font-bold text-foreground">Restablecer contraseña</h1>
          <p className="mt-2 text-sm text-secondary">
            Elige una contraseña nueva de al menos 8 caracteres.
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
          <Link to="/login" className="text-brand hover:underline">
            Volver al inicio de sesión
          </Link>
        </p>
      </section>
    </main>
  );
}

export default ResetPasswordPage;
