import React, { useMemo, useState } from 'react';
import {
  Ban,
  Check,
  KeyRound,
  LockOpen,
  Search,
  Shield,
  Trash2,
  UserPlus,
  Users,
} from 'lucide-react';
import { formatDateTimeBR } from '../services/storage';
import { AppUser } from '../types/inventory';
import { GoogleSheetDriveSection } from './GoogleSheetDriveSection';

interface UsersAdminViewProps {
  users: AppUser[];
  currentUser: AppUser;
  authToken: string;
  onNotify: (msg: string) => void;
  onCreateUser: (username: string, password: string) => Promise<{ ok: boolean; error?: string }>;
  onToggleBlockUser: (userId: string) => void;
  onAdminChangePassword: (
    userId: string,
    newPassword: string
  ) => Promise<{ ok: boolean; error?: string }>;
  onAdminRemovePassword: (userId: string) => void;
  onDeleteUser: (userId: string) => void;
}

export const UsersAdminView: React.FC<UsersAdminViewProps> = ({
  users,
  currentUser,
  authToken,
  onNotify,
  onCreateUser,
  onToggleBlockUser,
  onAdminChangePassword,
  onAdminRemovePassword,
  onDeleteUser,
}) => {
  const [newUsername, setNewUsername] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [createError, setCreateError] = useState('');
  const [creating, setCreating] = useState(false);

  const [searchQuery, setSearchQuery] = useState('');
  const [editingPasswordUserId, setEditingPasswordUserId] = useState<string | null>(null);
  const [replacementPassword, setReplacementPassword] = useState('');
  const [passwordError, setPasswordError] = useState('');
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);

  const sortedUsers = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return [...users]
      .filter((u) => {
        if (!q) return true;
        return (
          u.username.toLowerCase().includes(q) ||
          (u.role === 'master' ? 'master' : 'usuário').includes(q)
        );
      })
      .sort((a, b) => {
        if (a.role === 'master' && b.role !== 'master') return -1;
        if (b.role === 'master' && a.role !== 'master') return 1;
        return new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime();
      });
  }, [users, searchQuery]);

  const stats = useMemo(() => {
    const standard = users.filter((u) => u.role === 'user');
    return {
      total: users.length,
      ativos: standard.filter((u) => !u.blocked && !u.passwordResetRequired).length,
      bloqueados: standard.filter((u) => u.blocked).length,
      aguardandoSenha: standard.filter((u) => u.passwordResetRequired).length,
    };
  }, [users]);

  const handleCreateSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setCreateError('');
    if (!newUsername.trim()) {
      setCreateError('Informe o Nome do usuário.');
      return;
    }
    if (!newPassword.trim() || newPassword.trim().length < 4) {
      setCreateError('Informe uma Senha com pelo menos 4 caracteres.');
      return;
    }
    setCreating(true);
    const res = await onCreateUser(newUsername, newPassword);
    setCreating(false);
    if (!res.ok && res.error) {
      setCreateError(res.error);
      return;
    }
    setNewUsername('');
    setNewPassword('');
  };

  const handleSaveNewPassword = async (userId: string) => {
    setPasswordError('');
    if (!replacementPassword.trim() || replacementPassword.trim().length < 4) {
      setPasswordError('A nova senha deve ter pelo menos 4 caracteres.');
      return;
    }
    const res = await onAdminChangePassword(userId, replacementPassword);
    if (!res.ok && res.error) {
      setPasswordError(res.error);
      return;
    }
    setEditingPasswordUserId(null);
    setReplacementPassword('');
  };

  return (
    <div className="space-y-6">
      <section className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <div className="rounded-xl border border-slate-300 bg-slate-100 dark:border-neutral-800 dark:bg-neutral-900 p-5">
          <div className="flex items-center justify-between">
            <span className="text-xs font-medium text-slate-500 dark:text-neutral-400">Total de Contas</span>
            <Users className="h-4 w-4 text-slate-400 dark:text-neutral-500" />
          </div>
          <p className="mt-2 font-mono text-3xl font-semibold tabular-nums text-slate-900 dark:text-neutral-100">
            {stats.total}
          </p>
          <p className="mt-1 text-xs text-slate-500 dark:text-neutral-400">Inclui conta Master</p>
        </div>

        <div className="rounded-xl border border-slate-300 bg-slate-100 dark:border-neutral-800 dark:bg-neutral-900 p-5">
          <div className="flex items-center justify-between">
            <span className="text-xs font-medium text-emerald-700 dark:text-emerald-400">Usuários Ativos</span>
            <Check className="h-4 w-4 text-emerald-600 dark:text-emerald-400" />
          </div>
          <p className="mt-2 font-mono text-3xl font-semibold tabular-nums text-slate-900 dark:text-neutral-100">
            {stats.ativos}
          </p>
          <p className="mt-1 text-xs text-slate-500 dark:text-neutral-400">Acesso liberado</p>
        </div>

        <div className="rounded-xl border border-slate-300 bg-slate-100 dark:border-neutral-800 dark:bg-neutral-900 p-5">
          <div className="flex items-center justify-between">
            <span className="text-xs font-medium text-amber-700 dark:text-amber-400">Criar Nova Senha</span>
            <KeyRound className="h-4 w-4 text-amber-600 dark:text-amber-400" />
          </div>
          <p className="mt-2 font-mono text-3xl font-semibold tabular-nums text-slate-900 dark:text-neutral-100">
            {stats.aguardandoSenha}
          </p>
          <p className="mt-1 text-xs text-slate-500 dark:text-neutral-400">Senha removida pelo Master</p>
        </div>

        <div className="rounded-xl border border-slate-300 bg-slate-100 dark:border-neutral-800 dark:bg-neutral-900 p-5">
          <div className="flex items-center justify-between">
            <span className="text-xs font-medium text-red-700 dark:text-red-400">Bloqueados</span>
            <Ban className="h-4 w-4 text-red-600 dark:text-red-400" />
          </div>
          <p className="mt-2 font-mono text-3xl font-semibold tabular-nums text-slate-900 dark:text-neutral-100">
            {stats.bloqueados}
          </p>
          <p className="mt-1 text-xs text-slate-500 dark:text-neutral-400">Impedidos de entrar</p>
        </div>
      </section>

      <section className="rounded-xl border border-slate-300 bg-slate-100 dark:border-neutral-800 dark:bg-neutral-900">
        <div className="border-b border-slate-300 dark:border-neutral-800 px-6 py-4">
          <h2 className="font-display text-base font-semibold text-slate-900 dark:text-neutral-100">
            Cadastrar Novo Usuário
          </h2>
          <p className="text-xs text-slate-500 dark:text-neutral-400 mt-0.5">
            Crie contas adicionais diretamente pelo painel Master. Cada ação feita pelo usuário será
            registrada com o nome dele no histórico.
          </p>
        </div>

        <form onSubmit={handleCreateSubmit} className="p-6 space-y-4">
          {createError && (
            <div className="rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-800 dark:border-red-800/70 dark:bg-red-950/60 dark:text-red-300">
              {createError}
            </div>
          )}

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-3 items-end">
            <div>
              <label
                htmlFor="master-create-username"
                className="block text-xs font-medium text-slate-700 dark:text-neutral-300 mb-1.5"
              >
                Nome do Usuário *
              </label>
              <input
                id="master-create-username"
                type="text"
                value={newUsername}
                onChange={(e) => {
                  setNewUsername(e.target.value);
                  setCreateError('');
                }}
                placeholder="Ex: joao.silva"
                className="w-full rounded-lg border border-slate-300 bg-slate-50 px-3 py-2 text-sm text-slate-900 placeholder:text-slate-400 dark:border-neutral-700 dark:bg-neutral-950 dark:text-neutral-100 dark:placeholder:text-neutral-500 focus:border-blue-600 focus:outline-none focus:ring-2 focus:ring-blue-600/15"
              />
            </div>

            <div>
              <label
                htmlFor="master-create-password"
                className="block text-xs font-medium text-slate-700 dark:text-neutral-300 mb-1.5"
              >
                Senha Inicial *
              </label>
              <input
                id="master-create-password"
                type="password"
                value={newPassword}
                onChange={(e) => {
                  setNewPassword(e.target.value);
                  setCreateError('');
                }}
                placeholder="Mínimo 4 caracteres"
                className="w-full rounded-lg border border-slate-300 bg-slate-50 px-3 py-2 text-sm text-slate-900 placeholder:text-slate-400 dark:border-neutral-700 dark:bg-neutral-950 dark:text-neutral-100 dark:placeholder:text-neutral-500 focus:border-blue-600 focus:outline-none focus:ring-2 focus:ring-blue-600/15"
              />
            </div>

            <div>
              <button
                type="submit"
                disabled={creating}
                className="inline-flex w-full sm:w-auto items-center justify-center gap-1.5 rounded-lg bg-red-700 px-5 py-2 text-sm font-medium text-white hover:bg-red-800 transition-colors disabled:opacity-60 whitespace-nowrap"
              >
                <UserPlus className="h-4 w-4" />
                <span>Criar Usuário</span>
              </button>
            </div>
          </div>
        </form>
      </section>

      <section className="rounded-xl border border-slate-300 bg-slate-100 dark:border-neutral-800 dark:bg-neutral-900">
        <div className="flex flex-col gap-3 border-b border-slate-300 dark:border-neutral-800 p-5 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <h3 className="font-display text-base font-semibold text-slate-900 dark:text-neutral-100">
              Usuários Cadastrados ({sortedUsers.length})
            </h3>
            <p className="text-xs text-slate-500 dark:text-neutral-400">
              Controle completo do Master: visualize, bloqueie, troque a senha, remova a senha para
              o usuário redefinir ou exclua a conta.
            </p>
          </div>

          <div className="relative">
            <Search className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-slate-400 dark:text-neutral-500" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Filtrar usuário..."
              className="w-52 rounded-lg border border-slate-300 bg-slate-50 py-1.5 pl-8 pr-3 text-xs text-slate-900 placeholder:text-slate-400 dark:border-neutral-700 dark:bg-neutral-950 dark:text-neutral-100 dark:placeholder:text-neutral-500 focus:border-blue-600 focus:outline-none"
            />
          </div>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="border-b border-slate-300 bg-slate-200/75 text-xs font-medium text-slate-600 dark:border-neutral-800 dark:bg-neutral-800/80 dark:text-neutral-400">
                <th className="py-3 pl-5 pr-3 whitespace-nowrap">Usuário</th>
                <th className="py-3 px-3 whitespace-nowrap">Perfil</th>
                <th className="py-3 px-3 whitespace-nowrap">Status</th>
                <th className="py-3 px-3 whitespace-nowrap">Criado em</th>
                <th className="py-3 px-3 whitespace-nowrap">Último Acesso</th>
                <th className="py-3 pl-3 pr-5 text-right whitespace-nowrap">Controles Master</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-300/75 dark:divide-neutral-800 text-sm">
              {sortedUsers.map((user) => {
                const isMaster = user.role === 'master';
                const isSelf = user.id === currentUser.id;
                const isEditingPass = editingPasswordUserId === user.id;

                return (
                  <React.Fragment key={user.id}>
                    <tr className="hover:bg-slate-200/50 dark:hover:bg-neutral-800/60">
                      <td className="py-3.5 pl-5 pr-3 font-medium text-slate-900 dark:text-neutral-100 whitespace-nowrap">
                        <div className="flex items-center gap-2">
                          <span>{user.username}</span>
                          {isSelf && (
                            <span className="text-[11px] font-medium text-red-700 dark:text-red-400">(Você)</span>
                          )}
                        </div>
                      </td>
                      <td className="py-3.5 px-3 whitespace-nowrap">
                        {isMaster ? (
                          <span className="inline-flex items-center gap-1 rounded-md border border-red-800 bg-red-700 px-2 py-0.5 text-xs font-medium text-white">
                            <Shield className="h-3 w-3" />
                            <span>Master</span>
                          </span>
                        ) : (
                          <span className="inline-block rounded-md border border-slate-300 bg-slate-200 px-2 py-0.5 text-xs font-medium text-slate-700 dark:border-neutral-700 dark:bg-neutral-800 dark:text-neutral-300">
                            Usuário
                          </span>
                        )}
                      </td>
                      <td className="py-3.5 px-3 whitespace-nowrap">
                        {user.blocked ? (
                          <span className="inline-block rounded-md border border-red-200 bg-red-50 px-2 py-0.5 text-xs font-medium text-red-800 dark:border-red-800/70 dark:bg-red-950/60 dark:text-red-300">
                            Bloqueado
                          </span>
                        ) : user.passwordResetRequired ? (
                          <span className="inline-block rounded-md border border-amber-200 bg-amber-50 px-2 py-0.5 text-xs font-medium text-amber-800 dark:border-amber-800/70 dark:bg-amber-950/60 dark:text-amber-300">
                            Criar nova senha
                          </span>
                        ) : (
                          <span className="inline-block rounded-md border border-emerald-200 bg-emerald-50 px-2 py-0.5 text-xs font-medium text-emerald-800 dark:border-emerald-800/70 dark:bg-emerald-950/60 dark:text-emerald-300">
                            Ativo
                          </span>
                        )}
                      </td>
                      <td className="py-3.5 px-3 font-mono text-xs tabular-nums text-slate-600 dark:text-neutral-400 whitespace-nowrap">
                        {formatDateTimeBR(user.createdAt)}
                      </td>
                      <td className="py-3.5 px-3 font-mono text-xs tabular-nums text-slate-600 dark:text-neutral-400 whitespace-nowrap">
                        {user.lastLoginAt ? formatDateTimeBR(user.lastLoginAt) : 'Nunca acessou'}
                      </td>
                      <td className="py-3.5 pl-3 pr-5 text-right whitespace-nowrap">
                        <div className="inline-flex items-center gap-1.5">
                          <button
                            type="button"
                            onClick={() => {
                              if (isEditingPass) {
                                setEditingPasswordUserId(null);
                                setReplacementPassword('');
                                setPasswordError('');
                              } else {
                                setEditingPasswordUserId(user.id);
                                setReplacementPassword('');
                                setPasswordError('');
                                setConfirmDeleteId(null);
                              }
                            }}
                            className="inline-flex items-center gap-1 rounded-md border border-slate-300 bg-slate-200/70 px-2.5 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-200 dark:border-neutral-700 dark:bg-neutral-800 dark:text-neutral-200 dark:hover:bg-neutral-700 whitespace-nowrap"
                          >
                            <KeyRound className="h-3.5 w-3.5" />
                            <span>Trocar Senha</span>
                          </button>

                          {!isMaster && (
                            <>
                              <button
                                type="button"
                                onClick={() => onAdminRemovePassword(user.id)}
                                title="Remove a senha atual para o usuário criar uma nova senha ao entrar"
                                className="inline-flex items-center gap-1 rounded-md border border-amber-200 bg-amber-50 px-2.5 py-1.5 text-xs font-medium text-amber-800 hover:bg-amber-100 dark:border-amber-800/70 dark:bg-amber-950/60 dark:text-amber-300 dark:hover:bg-amber-950 whitespace-nowrap"
                              >
                                <KeyRound className="h-3.5 w-3.5" />
                                <span>Remover Senha</span>
                              </button>

                              <button
                                type="button"
                                onClick={() => onToggleBlockUser(user.id)}
                                className={`inline-flex items-center gap-1 rounded-md border px-2.5 py-1.5 text-xs font-medium whitespace-nowrap ${
                                  user.blocked
                                    ? 'border-emerald-200 bg-emerald-50 text-emerald-700 hover:bg-emerald-100 dark:border-emerald-800/70 dark:bg-emerald-950/60 dark:text-emerald-300 dark:hover:bg-emerald-950'
                                    : 'border-slate-300 bg-slate-200/70 text-slate-700 hover:bg-slate-200 dark:border-neutral-700 dark:bg-neutral-800 dark:text-neutral-200 dark:hover:bg-neutral-700'
                                }`}
                              >
                                {user.blocked ? (
                                  <>
                                    <LockOpen className="h-3.5 w-3.5" />
                                    <span>Desbloquear</span>
                                  </>
                                ) : (
                                  <>
                                    <Ban className="h-3.5 w-3.5" />
                                    <span>Bloquear</span>
                                  </>
                                )}
                              </button>

                              {confirmDeleteId === user.id ? (
                                <div className="inline-flex items-center gap-1">
                                  <button
                                    type="button"
                                    onClick={() => {
                                      onDeleteUser(user.id);
                                      setConfirmDeleteId(null);
                                    }}
                                    className="rounded-md bg-red-600 px-2.5 py-1.5 text-xs font-medium text-white hover:bg-red-700"
                                  >
                                    Confirmar
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() => setConfirmDeleteId(null)}
                                    className="rounded-md border border-slate-300 bg-slate-200/70 px-2 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-200 dark:border-neutral-700 dark:bg-neutral-800 dark:text-neutral-200 dark:hover:bg-neutral-700"
                                  >
                                    Cancelar
                                  </button>
                                </div>
                              ) : (
                                <button
                                  type="button"
                                  onClick={() => {
                                    setConfirmDeleteId(user.id);
                                    setEditingPasswordUserId(null);
                                  }}
                                  aria-label={`Remover usuário ${user.username}`}
                                  title="Remover usuário"
                                  className="rounded-md border border-slate-300 bg-slate-200/70 p-1.5 text-slate-600 hover:border-red-200 hover:bg-red-50 hover:text-red-700 dark:border-neutral-700 dark:bg-neutral-800 dark:text-neutral-400 dark:hover:border-red-800/70 dark:hover:bg-red-950/60 dark:hover:text-red-300"
                                >
                                  <Trash2 className="h-3.5 w-3.5" />
                                </button>
                              )}
                            </>
                          )}
                        </div>
                      </td>
                    </tr>

                    {isEditingPass && (
                      <tr className="bg-slate-200/70 dark:bg-neutral-800/70">
                        <td colSpan={6} className="px-5 py-3.5">
                          <div className="flex flex-wrap items-center justify-between gap-3">
                            <div className="flex flex-wrap items-center gap-2.5">
                              <span className="text-xs font-medium text-slate-700 dark:text-neutral-300">
                                Definir nova senha para <strong>{user.username}</strong>:
                              </span>
                              <input
                                type="password"
                                value={replacementPassword}
                                onChange={(e) => {
                                  setReplacementPassword(e.target.value);
                                  setPasswordError('');
                                }}
                                placeholder="Nova senha (mín. 4 caracteres)"
                                className="w-56 rounded-lg border border-slate-300 bg-slate-50 px-3 py-1.5 text-xs text-slate-900 placeholder:text-slate-400 dark:border-neutral-700 dark:bg-neutral-950 dark:text-neutral-100 dark:placeholder:text-neutral-500 focus:border-blue-600 focus:outline-none"
                              />
                              <button
                                type="button"
                                onClick={() => handleSaveNewPassword(user.id)}
                                className="rounded-lg bg-red-700 px-3 py-1.5 text-xs font-medium text-white hover:bg-red-800"
                              >
                                Salvar Senha
                              </button>
                              <button
                                type="button"
                                onClick={() => {
                                  setEditingPasswordUserId(null);
                                  setReplacementPassword('');
                                  setPasswordError('');
                                }}
                                className="rounded-lg border border-slate-300 bg-slate-100 px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-200 dark:border-neutral-700 dark:bg-neutral-800 dark:text-neutral-200 dark:hover:bg-neutral-700"
                              >
                                Cancelar
                              </button>
                            </div>
                            {passwordError && (
                              <span className="text-xs font-medium text-red-700 dark:text-red-400">
                                {passwordError}
                              </span>
                            )}
                          </div>
                        </td>
                      </tr>
                    )}
                  </React.Fragment>
                );
              })}
            </tbody>
          </table>
        </div>
      </section>

      <GoogleSheetDriveSection authToken={authToken} onNotify={onNotify} />
    </div>
  );
};
