import React, { useEffect, useRef, useState } from 'react';
import { ShieldCheck, AlertTriangle, RefreshCw } from 'lucide-react';

const TURNSTILE_SCRIPT_ID = 'cf-turnstile-script';
const TURNSTILE_SCRIPT_SRC =
  'https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit';

// Clave de prueba oficial de Cloudflare solo para desarrollo local (localhost)
const DEV_TEST_SITE_KEY = '1x00000000000000000000AA';

let scriptLoadPromise = null;

function loadTurnstileScript() {
  if (typeof window === 'undefined') return Promise.resolve();
  if (window.turnstile) return Promise.resolve();
  if (scriptLoadPromise) return scriptLoadPromise;

  scriptLoadPromise = new Promise((resolve, reject) => {
    const existing = document.getElementById(TURNSTILE_SCRIPT_ID);
    if (existing) {
      existing.addEventListener('load', () => resolve());
      existing.addEventListener('error', (err) => reject(err));
      return;
    }

    const script = document.createElement('script');
    script.id = TURNSTILE_SCRIPT_ID;
    script.src = TURNSTILE_SCRIPT_SRC;
    script.async = true;
    script.defer = true;
    script.onload = () => resolve();
    script.onerror = (err) => {
      scriptLoadPromise = null;
      reject(err);
    };
    document.head.appendChild(script);
  });

  return scriptLoadPromise;
}

export default function TurnstileWidget({
  onVerify,
  onExpire,
  onError,
  resetKey = 0,
}) {
  const containerRef = useRef(null);
  const widgetIdRef = useRef(null);
  const [widgetError, setWidgetError] = useState('');
  const [internalRetry, setInternalRetry] = useState(0);

  const configuredSiteKey = (
    import.meta.env.VITE_TURNSTILE_SITE_KEY || ''
  ).trim();

  const siteKey =
    configuredSiteKey || (import.meta.env.DEV ? DEV_TEST_SITE_KEY : '');

  useEffect(() => {
    if (!siteKey) {
      setWidgetError(
        'Falta configurar VITE_TURNSTILE_SITE_KEY en el archivo .env para habilitar la verificación humana.'
      );
      return;
    }

    let cancelled = false;

    loadTurnstileScript()
      .then(() => {
        if (cancelled || !containerRef.current || !window.turnstile) return;

        if (widgetIdRef.current !== null) {
          try {
            window.turnstile.remove(widgetIdRef.current);
          } catch {
            // Ignorar si ya fue desmontado
          }
          widgetIdRef.current = null;
        }

        containerRef.current.innerHTML = '';
        setWidgetError('');

        widgetIdRef.current = window.turnstile.render(containerRef.current, {
          sitekey: siteKey,
          theme: 'light',
          language: 'es',
          callback: (token) => {
            if (!cancelled) {
              setWidgetError('');
              onVerify?.(token);
            }
          },
          'expired-callback': () => {
            if (!cancelled) {
              onExpire?.();
            }
          },
          'error-callback': () => {
            if (!cancelled) {
              setWidgetError(
                'No se pudo validar la verificación de seguridad. Pulsa "Reintentar" para recargar.'
              );
              onError?.();
            }
          },
        });
      })
      .catch(() => {
        if (!cancelled) {
          setWidgetError(
            'No se pudo cargar la verificación de Cloudflare. Revisa tu conexión o pulsa "Reintentar".'
          );
          onError?.();
        }
      });

    return () => {
      cancelled = true;
      if (widgetIdRef.current !== null && window.turnstile) {
        try {
          window.turnstile.remove(widgetIdRef.current);
        } catch {
          // Ignorar
        }
        widgetIdRef.current = null;
      }
    };
  }, [siteKey, resetKey, internalRetry]);

  return (
    <div className="rounded-xl border border-[#E5E9EE] bg-[#F8FAFC] p-3.5 space-y-2">
      <div className="flex items-center justify-between gap-2">
        <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#1D2935]">
          <ShieldCheck className="w-4 h-4 text-[#203B50]" />
          Verificación de seguridad *
        </span>
        {!configuredSiteKey && import.meta.env.DEV && (
          <span className="text-[10px] font-semibold px-2 py-0.5 rounded-full bg-amber-100 text-amber-800">
            Modo prueba local
          </span>
        )}
      </div>

      {widgetError ? (
        <div className="flex items-center justify-between gap-2 p-2.5 rounded-lg bg-amber-50 border border-amber-200 text-amber-800 text-xs">
          <div className="flex items-start gap-2">
            <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" />
            <span>{widgetError}</span>
          </div>
          <button
            type="button"
            onClick={() => setInternalRetry((n) => n + 1)}
            className="inline-flex items-center gap-1 px-2.5 py-1 rounded-md bg-amber-100 hover:bg-amber-200 text-amber-900 font-semibold shrink-0"
          >
            <RefreshCw className="w-3 h-3" />
            Reintentar
          </button>
        </div>
      ) : (
        <div ref={containerRef} className="min-h-[65px] flex items-center" />
      )}
    </div>
  );
}
