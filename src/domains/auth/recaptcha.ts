const RECAPTCHA_SCRIPT_ID = 'google-recaptcha-v2';

interface RecaptchaV2 {
  ready(callback: () => void): void;
  render(
    container: HTMLElement,
    parameters: {
      sitekey: string;
      callback: (token: string) => void;
      'expired-callback': () => void;
      'error-callback': () => void;
    }
  ): number;
  reset(widgetId?: number): void;
}

declare global {
  interface Window {
    grecaptcha?: RecaptchaV2;
  }
}

let recaptchaScriptPromise: Promise<RecaptchaV2> | undefined;

function loadRecaptcha(): Promise<RecaptchaV2> {
  if (window.grecaptcha) return Promise.resolve(window.grecaptcha);
  if (recaptchaScriptPromise) return recaptchaScriptPromise;

  const scriptPromise = new Promise<RecaptchaV2>((resolve, reject) => {
    const onLoad = () => {
      if (window.grecaptcha) resolve(window.grecaptcha);
      else reject(new Error('No se pudo cargar Google reCAPTCHA.'));
    };
    const onError = () => reject(new Error('No se pudo cargar Google reCAPTCHA.'));
    const existingScript = document.getElementById(RECAPTCHA_SCRIPT_ID);

    if (existingScript) {
      existingScript.addEventListener('load', onLoad, { once: true });
      existingScript.addEventListener('error', onError, { once: true });
      return;
    }

    const script = document.createElement('script');
    script.id = RECAPTCHA_SCRIPT_ID;
    script.src = 'https://www.google.com/recaptcha/api.js?render=explicit';
    script.async = true;
    script.defer = true;
    script.addEventListener('load', onLoad, { once: true });
    script.addEventListener('error', onError, { once: true });
    document.head.appendChild(script);
  }).catch((error: unknown) => {
    recaptchaScriptPromise = undefined;
    throw error;
  });

  recaptchaScriptPromise = scriptPromise;
  return scriptPromise;
}

export async function renderRecaptchaV2(
  container: HTMLElement,
  onToken: (token: string) => void,
  onError: () => void
): Promise<() => void> {
  const siteKey = import.meta.env.VITE_RECAPTCHA_V2_SITE_KEY;
  if (!siteKey) {
    throw new Error('Falta configurar VITE_RECAPTCHA_V2_SITE_KEY en el frontend.');
  }

  const recaptcha = await loadRecaptcha();
  return new Promise((resolve, reject) => {
    recaptcha.ready(() => {
      try {
        const widgetId = recaptcha.render(container, {
          sitekey: siteKey,
          callback: onToken,
          'expired-callback': () => onToken(''),
          'error-callback': onError,
        });
        resolve(() => recaptcha.reset(widgetId));
      } catch (error: unknown) {
        reject(error);
      }
    });
  });
}
