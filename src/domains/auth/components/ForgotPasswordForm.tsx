import { useEffect, useRef, useState, type FormEvent } from 'react';
import { KeyRound } from 'lucide-react';
import { requestPasswordReset } from '../authService';
import { renderRecaptchaV2 } from '../recaptcha';
import { parseApiError } from '../../../shared/utils/errorHandler';
import Button from '../../../shared/components/Button';

export function ForgotPasswordForm() {
  const [isOpen, setIsOpen] = useState(false);
  const [email, setEmail] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [sent, setSent] = useState(false);
  const [recaptchaToken, setRecaptchaToken] = useState('');
  const recaptchaContainer = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!isOpen || !recaptchaContainer.current) return;

    let cancelled = false;
    let cleanupWidget: (() => void) | undefined;
    void renderRecaptchaV2(
      recaptchaContainer.current,
      setRecaptchaToken,
      () => {
        setRecaptchaToken('');
        setError('No se pudo completar reCAPTCHA. Inténtalo nuevamente.');
      }
    ).then(
      (cleanup) => {
        if (cancelled) cleanup();
        else cleanupWidget = cleanup;
      },
      (captchaError: unknown) => {
        if (!cancelled) {
          setError(
            captchaError instanceof Error
              ? captchaError.message
              : 'No se pudo cargar Google reCAPTCHA.'
          );
        }
      }
    );

    return () => {
      cancelled = true;
      cleanupWidget?.();
    };
  }, [isOpen]);

  const handleSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setError(null);
    setSent(false);
    if (!recaptchaToken) {
      setError('Completa la verificación reCAPTCHA antes de continuar.');
      return;
    }
    setSubmitting(true);
    try {
      await requestPasswordReset(email, recaptchaToken);
      setSent(true);
    } catch (requestError: unknown) {
      setError(parseApiError(requestError).message);
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <section className="border-t border-ui pt-3">
      <button
        type="button"
        aria-expanded={isOpen}
        onClick={() => {
          setRecaptchaToken('');
          setIsOpen((open) => !open);
          setError(null);
          setSent(false);
        }}
        className="mx-auto flex items-center gap-2 text-sm text-brand hover:text-brand-hover"
      >
        <KeyRound size={16} aria-hidden="true" />
        ¿Olvidaste tu contraseña?
      </button>

      {isOpen && (
        <form onSubmit={handleSubmit} className="mt-4 space-y-3">
          <p className="text-center text-sm text-secondary">
            Ingresa tu correo y te enviaremos un enlace para restablecerla.
          </p>
          <label
            htmlFor="recovery-email"
            className="block text-xs font-semibold uppercase tracking-wider text-foreground"
          >
            Correo electrónico
            <input
              id="recovery-email"
              type="email"
              autoComplete="email"
              required
              value={email}
              onChange={(event) => setEmail(event.target.value)}
              className="mt-1.5 w-full rounded-lg border border-ui bg-muted px-3.5 py-2.5 text-sm text-foreground focus:bg-surface focus:outline-none focus:ring-2 focus:ring-brand"
            />
          </label>

          <div ref={recaptchaContainer} />

          {error && (
            <div role="alert" className="rounded-lg border border-rose-200 bg-rose-50 p-3 text-sm text-rose-700 dark:border-rose-800 dark:bg-rose-950/40 dark:text-rose-300">
              {error}
            </div>
          )}
          {sent && (
            <div role="status" className="rounded-lg border border-emerald-200 bg-emerald-50 p-3 text-sm text-emerald-700">
              Si existe una cuenta activa con ese correo, recibirás un enlace para restablecer tu contraseña.
            </div>
          )}

          <Button
            type="submit"
            disabled={submitting || !recaptchaToken}
            className="w-full py-2.5"
          >
            {submitting ? 'Enviando solicitud...' : 'Enviar enlace'}
          </Button>

          <p className="text-center text-xs text-secondary">
            Protegido por reCAPTCHA. Aplican la{' '}
            <a
              href="https://policies.google.com/privacy"
              target="_blank"
              rel="noreferrer"
              className="underline"
            >
              Política de privacidad
            </a>{' '}
            y los{' '}
            <a
              href="https://policies.google.com/terms"
              target="_blank"
              rel="noreferrer"
              className="underline"
            >
              Términos de servicio
            </a>{' '}
            de Google.
          </p>
        </form>
      )}
    </section>
  );
}

export default ForgotPasswordForm;
