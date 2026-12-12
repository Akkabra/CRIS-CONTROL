import React, { useEffect, useState } from 'react';
import { Lock, Mail, User, ShieldCheck, ArrowRight, ExternalLink } from 'lucide-react';
import { BrandFullLockup } from './BrandLogo';
import { PWAInstallButton } from './PWAInstallButton';
import {
  isEmbeddedIframe,
  mapGoogleAuthError,
  registerWithEmail,
  signInWithEmail,
  signInWithGoogle,
  signInWithGoogleRedirect,
  type MappedGoogleAuthError,
} from '../lib/firebase';

interface AuthViewProps {
  pendingInviteToken: string | null;
  embedded?: boolean;
  initialGoogleError?: MappedGoogleAuthError | null;
}

export const AuthView: React.FC<AuthViewProps> = ({
  pendingInviteToken,
  embedded = false,
  initialGoogleError = null,
}) => {
  const [mode, setMode] = useState<'login' | 'register'>('login');
  const [fullName, setFullName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [loading, setLoading] = useState(false);
  const [redirecting, setRedirecting] = useState(false);
  const [googleError, setGoogleError] = useState<string | null>(
    initialGoogleError?.message ?? null,
  );
  const [showOpenTabHint, setShowOpenTabHint] = useState(
    initialGoogleError?.showOpenTabHint ?? false,
  );
  const [error, setError] = useState<string | null>(null);
  const [showEmailForm, setShowEmailForm] = useState(
    !embedded || Boolean(initialGoogleError?.suggestEmailFallback),
  );

  useEffect(() => {
    if (!initialGoogleError) return;
    setGoogleError(initialGoogleError.message);
    setShowOpenTabHint(initialGoogleError.showOpenTabHint);
    if (initialGoogleError.suggestEmailFallback) {
      setShowEmailForm(true);
    }
  }, [initialGoogleError]);

  const isInIframe = isEmbeddedIframe();

  const handleGoogle = async () => {
    setGoogleError(null);
    setError(null);
    setShowOpenTabHint(false);
    setLoading(true);
    let startedRedirect = false;

    try {
      await signInWithGoogle();
    } catch (err: unknown) {
      console.error('Google Sign-In error:', err);
      const code = (err as { code?: string })?.code || '';

      if (
        (code === 'auth/popup-blocked' ||
          code === 'auth/operation-not-supported-in-this-environment') &&
        !isInIframe
      ) {
        try {
          startedRedirect = true;
          setRedirecting(true);
          await signInWithGoogleRedirect();
          return;
        } catch (redirectErr) {
          startedRedirect = false;
          setRedirecting(false);
          console.error('Google Redirect fallback error:', redirectErr);
          const mapped = mapGoogleAuthError(redirectErr, { isInIframe });
          setGoogleError(mapped.message);
          setShowOpenTabHint(mapped.showOpenTabHint);
          if (mapped.suggestEmailFallback) {
            setShowEmailForm(true);
          }
          return;
        }
      }

      const mapped = mapGoogleAuthError(err, { isInIframe });
      setGoogleError(mapped.message);
      setShowOpenTabHint(mapped.showOpenTabHint);
      if (mapped.suggestEmailFallback) {
        setShowEmailForm(true);
      }
    } finally {
      if (!startedRedirect) {
        setLoading(false);
      }
    }
  };

  const handleEmailSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setGoogleError(null);
    if (!email.trim() || !password) {
      setError('Ingresa tu correo electrónico y contraseña.');
      return;
    }
    if (mode === 'register' && !fullName.trim()) {
      setError('Ingresa tu nombre (por ejemplo: Mamá de Cris o Papá de Cris).');
      return;
    }
    setLoading(true);
    try {
      if (mode === 'login') {
        await signInWithEmail(email.trim(), password);
      } else {
        await registerWithEmail(email.trim(), password, fullName.trim());
      }
    } catch (err: unknown) {
      const code = (err as { code?: string })?.code;
      if (code === 'auth/operation-not-allowed') {
        setError(
          'Por ahora usa el botón azul "Entrar con Google" para acceder al instante.',
        );
      } else if (code === 'auth/invalid-credential' || code === 'auth/wrong-password') {
        setError('El correo o la contraseña no coinciden. Intenta de nuevo o entra con Google.');
      } else if (code === 'auth/email-already-in-use') {
        setError('Este correo ya tiene cuenta. Toca "Ingresar" arriba.');
      } else if (code === 'auth/weak-password') {
        setError('Escribe una contraseña de al menos 6 letras o números.');
      } else {
        setError('No pudimos entrar. Intenta con el botón azul "Entrar con Google".');
      }
    } finally {
      setLoading(false);
    }
  };

  const cardContent = (
    <div className="max-w-md w-full mx-auto bg-white rounded-3xl shadow-xs border border-slate-200/80 p-6 sm:p-7">
      <div className="flex flex-col items-center text-center">
        <BrandFullLockup className={embedded ? 'w-36 h-auto mb-1' : 'w-40 h-auto mb-3'} />
        {!embedded && (
          <p className="text-sm text-[#243247]/75 max-w-xs">
            Un día a la vez. Coordina las dosis, curaciones y evolución de Cristopher entre papá y mamá.
          </p>
        )}
      </div>

      {pendingInviteToken && (
        <div className="mt-5 rounded-xl bg-[#EAF3FF] border border-[#2478D4]/25 px-4 py-3 text-xs text-[#17365C]">
          <p className="font-semibold">Invitación familiar detectada</p>
          <p className="mt-0.5 text-[#243247]/80">
            Inicia sesión o crea tu cuenta para unirte al cuidado compartido de Cristopher.
          </p>
        </div>
      )}

      <div className="mt-5 space-y-2.5">
        <button
          type="button"
          disabled={loading}
          onClick={handleGoogle}
          className="w-full min-h-[52px] rounded-2xl bg-[#2478D4] text-white font-bold text-base hover:bg-[#1d67b8] active:scale-[0.99] transition-all flex items-center justify-center gap-2.5 shadow-xs disabled:opacity-60"
        >
          <ShieldCheck className="w-5 h-5" />
          {redirecting
            ? 'Redirigiendo a Google...'
            : loading
              ? 'Conectando con Google...'
              : 'Entrar con Google'}
        </button>

        {googleError && (
          <div className="rounded-xl bg-[#E45858]/10 border border-[#E45858]/25 px-3.5 py-2.5 text-xs text-[#9e2a2a] space-y-2">
            <p>{googleError}</p>
            {showOpenTabHint && typeof window !== 'undefined' && (
              <a
                href={window.location.href}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1.5 font-bold text-[#2478D4] hover:underline"
              >
                Abrir en una pestaña nueva para entrar con Google
                <ExternalLink className="w-3.5 h-3.5" />
              </a>
            )}
          </div>
        )}

        {embedded && !showEmailForm && (
          <button
            type="button"
            onClick={() => setShowEmailForm(true)}
            className="w-full min-h-[40px] text-xs font-semibold text-slate-500 hover:text-[#17365C] transition-colors"
          >
            Usar correo y contraseña
          </button>
        )}
      </div>

      {showEmailForm && (
        <>
          <div className="my-5 flex items-center gap-3">
            <div className="h-px flex-1 bg-slate-200" />
            <span className="text-xs text-slate-400 font-medium">o con correo</span>
            <div className="h-px flex-1 bg-slate-200" />
          </div>

          <div className="grid grid-cols-2 gap-1 p-1 bg-[#F7F9FC] rounded-xl border border-slate-200/70 mb-4">
            <button
              type="button"
              onClick={() => {
                setMode('login');
                setError(null);
              }}
              className={`min-h-[40px] rounded-lg text-xs font-semibold transition-colors ${
                mode === 'login' ? 'bg-white text-[#17365C] shadow-xs' : 'text-slate-500'
              }`}
            >
              Ingresar
            </button>
            <button
              type="button"
              onClick={() => {
                setMode('register');
                setError(null);
              }}
              className={`min-h-[40px] rounded-lg text-xs font-semibold transition-colors ${
                mode === 'register' ? 'bg-white text-[#17365C] shadow-xs' : 'text-slate-500'
              }`}
            >
              Crear cuenta
            </button>
          </div>

          <form onSubmit={handleEmailSubmit} className="space-y-3.5">
            {mode === 'register' && (
              <div>
                <label className="block text-xs font-semibold text-[#17365C] mb-1">
                  Tu nombre
                </label>
                <div className="relative">
                  <User className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
                  <input
                    type="text"
                    value={fullName}
                    onChange={(e) => setFullName(e.target.value)}
                    placeholder="Ej: Laura (Mamá)"
                    className="w-full min-h-[46px] pl-10 pr-3.5 rounded-xl border border-slate-200 bg-[#F7F9FC] text-sm text-[#243247] focus:outline-none focus:ring-2 focus:ring-[#2478D4]/30 focus:border-[#2478D4]"
                  />
                </div>
              </div>
            )}

            <div>
              <label className="block text-xs font-semibold text-[#17365C] mb-1">
                Correo electrónico
              </label>
              <div className="relative">
                <Mail className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
                <input
                  type="email"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="mama@ejemplo.com"
                  autoComplete="email"
                  className="w-full min-h-[46px] pl-10 pr-3.5 rounded-xl border border-slate-200 bg-[#F7F9FC] text-sm text-[#243247] focus:outline-none focus:ring-2 focus:ring-[#2478D4]/30 focus:border-[#2478D4]"
                />
              </div>
            </div>

            <div>
              <label className="block text-xs font-semibold text-[#17365C] mb-1">
                Contraseña
              </label>
              <div className="relative">
                <Lock className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
                <input
                  type="password"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="Mínimo 6 caracteres"
                  autoComplete={mode === 'login' ? 'current-password' : 'new-password'}
                  className="w-full min-h-[46px] pl-10 pr-3.5 rounded-xl border border-slate-200 bg-[#F7F9FC] text-sm text-[#243247] focus:outline-none focus:ring-2 focus:ring-[#2478D4]/30 focus:border-[#2478D4]"
                />
              </div>
            </div>

            {error && (
              <div className="rounded-xl bg-[#E45858]/10 border border-[#E45858]/25 px-3.5 py-2.5 text-xs text-[#9e2a2a]">
                {error}
              </div>
            )}

            <button
              type="submit"
              disabled={loading}
              className="w-full min-h-[48px] rounded-xl bg-[#17365C] text-white font-semibold text-sm hover:bg-[#1e4675] transition-colors flex items-center justify-center gap-2 disabled:opacity-60"
            >
              <span>{mode === 'login' ? 'Entrar al cuidado de Cris' : 'Crear cuenta familiar'}</span>
              <ArrowRight className="w-4 h-4" />
            </button>
          </form>
        </>
      )}

      <div className="mt-5 pt-4 border-t border-slate-100 flex flex-col items-center gap-2.5">
        <PWAInstallButton variant="card" />
        {!embedded && (
          <p className="text-[11px] text-slate-400 text-center">
            Información médica privada y cifrada exclusivamente para los cuidadores autorizados.
          </p>
        )}
      </div>
    </div>
  );

  if (embedded) {
    return cardContent;
  }

  return (
    <div className="min-h-screen bg-[#F7F9FC] flex flex-col justify-center px-4 py-8">
      {cardContent}
    </div>
  );
};
