import React, { useState } from 'react';
import { Moon, ShieldCheck, Sun, Users } from 'lucide-react';
import { ThemeMode } from '../services/theme';

interface AuthGateProps {
  themeMode: ThemeMode;
  onChangeThemeMode: (mode: ThemeMode) => void;
  externalError?: string;
  onGoogleSignIn: () => Promise<{ ok: boolean; error?: string }>;
}

export const AuthGate: React.FC<AuthGateProps> = ({
  themeMode,
  onChangeThemeMode,
  externalError = '',
  onGoogleSignIn,
}) => {
  const [errorMsg, setErrorMsg] = useState('');
  const [submitting, setSubmitting] = useState(false);

  const displayError = errorMsg || externalError;

  const handleSignIn = async () => {
    setErrorMsg('');
    setSubmitting(true);
    const res = await onGoogleSignIn();
    setSubmitting(false);
    if (!res.ok && res.error) {
      setErrorMsg(res.error);
    }
  };

  return (
    <div className="min-h-screen bg-slate-200 dark:bg-neutral-950 flex flex-col justify-center px-4 py-10 relative">
      <div className="absolute right-4 top-4 sm:right-6 sm:top-6">
        <div
          role="group"
          aria-label="Alternar tema Dia e Noite"
          className="inline-flex items-center rounded-lg border border-slate-300 bg-slate-100 p-0.5 dark:border-neutral-700 dark:bg-neutral-900"
        >
          <button
            type="button"
            onClick={() => onChangeThemeMode('day')}
            aria-pressed={themeMode === 'day'}
            className={`inline-flex items-center gap-1 rounded-md px-2.5 py-1.5 text-xs font-medium transition-colors whitespace-nowrap ${
              themeMode === 'day'
                ? 'bg-slate-200 text-slate-900 shadow-xs'
                : 'text-slate-600 hover:text-slate-900 dark:text-neutral-400 dark:hover:text-neutral-100'
            }`}
          >
            <Sun className="h-3.5 w-3.5 text-amber-500" />
            <span>Dia</span>
          </button>
          <button
            type="button"
            onClick={() => onChangeThemeMode('night')}
            aria-pressed={themeMode === 'night'}
            className={`inline-flex items-center gap-1 rounded-md px-2.5 py-1.5 text-xs font-medium transition-colors whitespace-nowrap ${
              themeMode === 'night'
                ? 'bg-neutral-800 text-white shadow-xs'
                : 'text-slate-600 hover:text-slate-900 dark:text-neutral-400 dark:hover:text-neutral-100'
            }`}
          >
            <Moon className="h-3.5 w-3.5 text-blue-400" />
            <span>Noite</span>
          </button>
        </div>
      </div>

      <div className="mx-auto w-full max-w-md space-y-6">
        <div className="text-center space-y-2.5">
          <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-xl bg-red-700 text-white shadow-xs">
            <ShieldCheck className="h-6 w-6" />
          </div>
          <div>
            <p className="text-xs font-semibold uppercase tracking-wider text-red-700 dark:text-red-400">
              Colégio Antares
            </p>
            <h1 className="font-display text-2xl font-bold tracking-tight text-slate-900 dark:text-neutral-100 mt-0.5">
              CONTROLE SUPORTE ANTARES
            </h1>
          </div>
          <p className="text-sm text-slate-600 dark:text-neutral-400">
            Entre com sua conta Google para acessar o sistema compartilhado em tempo real.
          </p>
        </div>

        <div className="rounded-xl border border-slate-300 bg-slate-100 dark:border-neutral-800 dark:bg-neutral-900 overflow-hidden shadow-xs p-6 space-y-5">
          {displayError && (
            <div className="rounded-lg border border-red-200 bg-red-50 dark:border-red-800/70 dark:bg-red-950/60 px-4 py-3 text-sm text-red-800 dark:text-red-300">
              {displayError}
            </div>
          )}

          <div className="rounded-lg border border-slate-300/80 bg-slate-200/60 dark:border-neutral-800 dark:bg-neutral-950/60 p-4 flex items-start gap-3">
            <Users className="h-5 w-5 text-red-700 dark:text-red-400 shrink-0 mt-0.5" />
            <div className="text-xs text-slate-700 dark:text-neutral-300 space-y-1">
              <p className="font-semibold text-slate-900 dark:text-neutral-100">
                Dados salvos na nuvem e sincronizados
              </p>
              <p className="text-slate-600 dark:text-neutral-400 leading-relaxed">
                Tudo o que você ou qualquer colaborador adicionar e salvar fica armazenado de forma
                permanente e aparece automaticamente para o restante da equipe.
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={() => void handleSignIn()}
            disabled={submitting}
            className="w-full inline-flex items-center justify-center gap-3 rounded-lg bg-red-700 px-4 py-3 text-sm font-medium text-white hover:bg-red-800 transition-colors disabled:opacity-60 shadow-xs"
          >
            <svg className="h-4.5 w-4.5 shrink-0 bg-white rounded-full p-0.5" viewBox="0 0 24 24" aria-hidden="true">
              <path
                fill="#4285F4"
                d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92c-.26 1.37-1.04 2.53-2.21 3.31v2.77h3.57c2.08-1.92 3.28-4.74 3.28-8.09z"
              />
              <path
                fill="#34A853"
                d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84C3.99 20.53 7.7 23 12 23z"
              />
              <path
                fill="#FBBC05"
                d="M5.84 14.09c-.22-.66-.35-1.36-.35-2.09s.13-1.43.35-2.09V7.07H2.18C1.43 8.55 1 10.22 1 12s.43 3.45 1.18 4.93l2.85-2.22.81-.62z"
              />
              <path
                fill="#EA4335"
                d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.07l3.66 2.84c.87-2.6 3.3-4.53 6.16-4.53z"
              />
            </svg>
            <span>{submitting ? 'Conectando...' : 'Entrar com Google'}</span>
          </button>
        </div>

        <p className="text-center text-xs text-slate-500 dark:text-neutral-400">
          Colégio Antares · O acesso ao programa é liberado após autenticação com sua conta Google.
        </p>
      </div>
    </div>
  );
};
