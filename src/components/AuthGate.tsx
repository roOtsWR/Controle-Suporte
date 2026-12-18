import React, { useEffect, useState } from 'react';
import { KeyRound, LogIn, Moon, ShieldCheck, Sun, UserPlus } from 'lucide-react';
import { ThemeMode } from '../services/theme';
import { AppUser } from '../types/inventory';

interface AuthGateProps {
  hasStandardUsers: boolean;
  themeMode: ThemeMode;
  onChangeThemeMode: (mode: ThemeMode) => void;
  onCheckUserReset?: (username: string) => Promise<AppUser | null>;
  onLogin: (
    username: string,
    password: string
  ) => Promise<{ ok: boolean; error?: string; needsNewPasswordFor?: AppUser }>;
  onRegister: (username: string, password: string) => Promise<{ ok: boolean; error?: string }>;
  onSetNewPassword: (
    userId: string,
    newPassword: string
  ) => Promise<{ ok: boolean; error?: string }>;
}

export const AuthGate: React.FC<AuthGateProps> = ({
  hasStandardUsers,
  themeMode,
  onChangeThemeMode,
  onCheckUserReset,
  onLogin,
  onRegister,
  onSetNewPassword,
}) => {
  const [mode, setMode] = useState<'login' | 'register' | 'reset'>(
    hasStandardUsers ? 'login' : 'register'
  );
  const [userToggledMode, setUserToggledMode] = useState(false);
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [resetUser, setResetUser] = useState<AppUser | null>(null);
  const [errorMsg, setErrorMsg] = useState('');
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    if (!userToggledMode && mode !== 'reset') {
      setMode(hasStandardUsers ? 'login' : 'register');
    }
  }, [hasStandardUsers, userToggledMode, mode]);

  const handleUsernameChange = (value: string) => {
    setUsername(value);
    setErrorMsg('');
  };

  const handleUsernameBlur = async () => {
    if (mode !== 'login' || !username.trim() || !onCheckUserReset) return;
    const matched = await onCheckUserReset(username.trim());
    if (matched) {
      setResetUser(matched);
      setPassword('');
      setConfirmPassword('');
      setMode('reset');
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg('');

    if (mode === 'reset' && resetUser) {
      if (!password.trim() || password.trim().length < 4) {
        setErrorMsg('Crie uma nova senha com pelo menos 4 caracteres.');
        return;
      }
      if (password !== confirmPassword) {
        setErrorMsg('As senhas digitadas não conferem.');
        return;
      }
      setSubmitting(true);
      const res = await onSetNewPassword(resetUser.id, password);
      setSubmitting(false);
      if (!res.ok && res.error) {
        setErrorMsg(res.error);
      }
      return;
    }

    if (mode === 'register') {
      if (!username.trim()) {
        setErrorMsg('Informe o Nome do usuário.');
        return;
      }
      if (!password.trim() || password.trim().length < 4) {
        setErrorMsg('Informe uma Senha com pelo menos 4 caracteres.');
        return;
      }
      setSubmitting(true);
      const res = await onRegister(username, password);
      setSubmitting(false);
      if (!res.ok && res.error) {
        setErrorMsg(res.error);
      }
      return;
    }

    if (!username.trim()) {
      setErrorMsg('Informe o Nome do usuário.');
      return;
    }

    setSubmitting(true);
    const res = await onLogin(username, password);
    setSubmitting(false);

    if (res.needsNewPasswordFor) {
      setResetUser(res.needsNewPasswordFor);
      setPassword('');
      setConfirmPassword('');
      setMode('reset');
      setErrorMsg('');
      return;
    }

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
            Crie seu usuário ou entre para acessar o sistema e registrar suas alterações no
            histórico.
          </p>
        </div>

        <div className="rounded-xl border border-slate-300 bg-slate-100 dark:border-neutral-800 dark:bg-neutral-900 overflow-hidden shadow-xs">
          {mode !== 'reset' ? (
            <div className="grid grid-cols-2 border-b border-slate-300 bg-slate-200/80 dark:border-neutral-800 dark:bg-neutral-950 p-1.5 gap-1.5">
              <button
                type="button"
                onClick={() => {
                  setUserToggledMode(true);
                  setMode('register');
                  setErrorMsg('');
                  setPassword('');
                }}
                className={`flex items-center justify-center gap-2 rounded-lg py-2 text-sm font-medium transition-colors ${
                  mode === 'register'
                    ? 'bg-slate-100 text-red-700 shadow-xs dark:bg-neutral-800 dark:text-red-400'
                    : 'text-slate-600 hover:text-slate-900 dark:text-neutral-400 dark:hover:text-neutral-100'
                }`}
              >
                <UserPlus className="h-4 w-4" />
                <span>Criar Usuário</span>
              </button>
              <button
                type="button"
                onClick={() => {
                  setUserToggledMode(true);
                  setMode('login');
                  setErrorMsg('');
                  setPassword('');
                }}
                className={`flex items-center justify-center gap-2 rounded-lg py-2 text-sm font-medium transition-colors ${
                  mode === 'login'
                    ? 'bg-slate-100 text-red-700 shadow-xs dark:bg-neutral-800 dark:text-red-400'
                    : 'text-slate-600 hover:text-slate-900 dark:text-neutral-400 dark:hover:text-neutral-100'
                }`}
              >
                <LogIn className="h-4 w-4" />
                <span>Entrar</span>
              </button>
            </div>
          ) : (
            <div className="border-b border-slate-300 bg-amber-50/70 dark:border-neutral-800 dark:bg-amber-950/40 px-6 py-4 flex items-center gap-3">
              <KeyRound className="h-5 w-5 text-amber-700 dark:text-amber-400 shrink-0" />
              <div>
                <h2 className="font-display text-sm font-semibold text-slate-900 dark:text-neutral-100">
                  Criar Nova Senha — {resetUser?.username}
                </h2>
                <p className="text-xs text-slate-600 dark:text-neutral-400">
                  Sua senha foi removida pelo administrador Master. Defina uma nova senha para
                  entrar.
                </p>
              </div>
            </div>
          )}

          <form onSubmit={handleSubmit} className="p-6 space-y-4">
            {errorMsg && (
              <div className="rounded-lg border border-red-200 bg-red-50 dark:border-red-800/70 dark:bg-red-950/60 px-4 py-3 text-sm text-red-800 dark:text-red-300">
                {errorMsg}
              </div>
            )}

            {mode !== 'reset' && (
              <div>
                <label
                  htmlFor="auth-username"
                  className="block text-xs font-medium text-slate-700 dark:text-neutral-300 mb-1.5"
                >
                  Nome do Usuário
                </label>
                <input
                  id="auth-username"
                  type="text"
                  autoComplete="username"
                  value={username}
                  onChange={(e) => handleUsernameChange(e.target.value)}
                  onBlur={handleUsernameBlur}
                  placeholder="Digite seu nome de usuário..."
                  className="w-full rounded-lg border border-slate-300 bg-slate-50 px-3.5 py-2.5 text-sm text-slate-900 focus:border-red-700 focus:outline-none focus:ring-2 focus:ring-red-700/15 dark:border-neutral-700 dark:bg-neutral-950 dark:text-neutral-100 dark:placeholder:text-neutral-500"
                />
              </div>
            )}

            <div>
              <label
                htmlFor="auth-password"
                className="block text-xs font-medium text-slate-700 dark:text-neutral-300 mb-1.5"
              >
                {mode === 'reset' ? 'Nova Senha' : 'Senha'}
              </label>
              <input
                id="auth-password"
                type="password"
                autoComplete={mode === 'login' ? 'current-password' : 'new-password'}
                value={password}
                onChange={(e) => {
                  setPassword(e.target.value);
                  setErrorMsg('');
                }}
                placeholder={
                  mode === 'register'
                    ? 'Crie uma senha (mínimo 4 caracteres)'
                    : mode === 'reset'
                      ? 'Digite sua nova senha'
                      : 'Digite sua senha'
                }
                className="w-full rounded-lg border border-slate-300 bg-slate-50 px-3.5 py-2.5 text-sm text-slate-900 focus:border-red-700 focus:outline-none focus:ring-2 focus:ring-red-700/15 dark:border-neutral-700 dark:bg-neutral-950 dark:text-neutral-100 dark:placeholder:text-neutral-500"
              />
            </div>

            {mode === 'reset' && (
              <div>
                <label
                  htmlFor="auth-confirm-password"
                  className="block text-xs font-medium text-slate-700 dark:text-neutral-300 mb-1.5"
                >
                  Confirmar Nova Senha
                </label>
                <input
                  id="auth-confirm-password"
                  type="password"
                  autoComplete="new-password"
                  value={confirmPassword}
                  onChange={(e) => {
                    setConfirmPassword(e.target.value);
                    setErrorMsg('');
                  }}
                  placeholder="Repita a nova senha"
                  className="w-full rounded-lg border border-slate-300 bg-slate-50 px-3.5 py-2.5 text-sm text-slate-900 focus:border-red-700 focus:outline-none focus:ring-2 focus:ring-red-700/15 dark:border-neutral-700 dark:bg-neutral-950 dark:text-neutral-100 dark:placeholder:text-neutral-500"
                />
              </div>
            )}

            <button
              type="submit"
              disabled={submitting}
              className="w-full rounded-lg bg-red-700 px-4 py-2.5 text-sm font-medium text-white hover:bg-red-800 transition-colors disabled:opacity-60"
            >
              {mode === 'register'
                ? 'Cadastrar Usuário e Acessar'
                : mode === 'reset'
                  ? 'Salvar Nova Senha e Entrar'
                  : 'Entrar no Sistema'}
            </button>

            {mode === 'reset' && (
              <button
                type="button"
                onClick={() => {
                  setMode('login');
                  setResetUser(null);
                  setPassword('');
                  setConfirmPassword('');
                  setErrorMsg('');
                }}
                className="w-full rounded-lg border border-slate-300 bg-slate-200/70 px-4 py-2 text-xs font-medium text-slate-700 hover:bg-slate-200 dark:border-neutral-700 dark:bg-neutral-800 dark:text-neutral-300 dark:hover:bg-neutral-700"
              >
                Voltar para Entrar
              </button>
            )}
          </form>
        </div>

        <p className="text-center text-xs text-slate-500 dark:text-neutral-400">
          Colégio Antares · O acesso ao programa só é liberado após o cadastro ou login de usuário.
        </p>
      </div>
    </div>
  );
};
