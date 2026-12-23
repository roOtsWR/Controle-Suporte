import React, { useMemo, useState } from 'react';
import {
  Ban,
  Check,
  LockOpen,
  Search,
  Shield,
  Trash2,
  Users,
} from 'lucide-react';
import { formatDateTimeBR } from '../services/storage';
import { AppUser } from '../types/inventory';

interface UsersAdminViewProps {
  users: AppUser[];
  currentUser: AppUser;
  onToggleBlockUser: (userId: string) => void;
  onDeleteUser: (userId: string) => void;
}

export const UsersAdminView: React.FC<UsersAdminViewProps> = ({
  users,
  currentUser,
  onToggleBlockUser,
  onDeleteUser,
}) => {
  const [searchQuery, setSearchQuery] = useState('');
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);

  const sortedUsers = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return [...users]
      .filter((u) => {
        if (!q) return true;
        return (
          u.username.toLowerCase().includes(q) ||
          (u.role === 'master' ? 'master' : 'colaborador').includes(q)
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
      ativos: users.filter((u) => !u.blocked).length,
      bloqueados: standard.filter((u) => u.blocked).length,
      masters: users.filter((u) => u.role === 'master').length,
    };
  }, [users]);

  return (
    <div className="space-y-6">
      <section className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <div className="rounded-xl border border-slate-300 bg-slate-100 dark:border-neutral-800 dark:bg-neutral-900 p-5">
          <div className="flex items-center justify-between">
            <span className="text-xs font-medium text-slate-500 dark:text-neutral-400">
              Total de Colaboradores
            </span>
            <Users className="h-4 w-4 text-slate-400 dark:text-neutral-500" />
          </div>
          <p className="mt-2 font-mono text-3xl font-semibold tabular-nums text-slate-900 dark:text-neutral-100">
            {stats.total}
          </p>
          <p className="mt-1 text-xs text-slate-500 dark:text-neutral-400">
            Contas Google que já acessaram
          </p>
        </div>

        <div className="rounded-xl border border-slate-300 bg-slate-100 dark:border-neutral-800 dark:bg-neutral-900 p-5">
          <div className="flex items-center justify-between">
            <span className="text-xs font-medium text-emerald-700 dark:text-emerald-400">
              Ativos
            </span>
            <Check className="h-4 w-4 text-emerald-600 dark:text-emerald-400" />
          </div>
          <p className="mt-2 font-mono text-3xl font-semibold tabular-nums text-slate-900 dark:text-neutral-100">
            {stats.ativos}
          </p>
          <p className="mt-1 text-xs text-slate-500 dark:text-neutral-400">
            Acesso liberado e sincronizado
          </p>
        </div>

        <div className="rounded-xl border border-slate-300 bg-slate-100 dark:border-neutral-800 dark:bg-neutral-900 p-5">
          <div className="flex items-center justify-between">
            <span className="text-xs font-medium text-red-700 dark:text-red-400">
              Bloqueados
            </span>
            <Ban className="h-4 w-4 text-red-600 dark:text-red-400" />
          </div>
          <p className="mt-2 font-mono text-3xl font-semibold tabular-nums text-slate-900 dark:text-neutral-100">
            {stats.bloqueados}
          </p>
          <p className="mt-1 text-xs text-slate-500 dark:text-neutral-400">
            Impedidos de acessar os dados
          </p>
        </div>

        <div className="rounded-xl border border-slate-300 bg-slate-100 dark:border-neutral-800 dark:bg-neutral-900 p-5">
          <div className="flex items-center justify-between">
            <span className="text-xs font-medium text-slate-500 dark:text-neutral-400">
              Administradores Master
            </span>
            <Shield className="h-4 w-4 text-salta-700 dark:text-salta-400" />
          </div>
          <p className="mt-2 font-mono text-3xl font-semibold tabular-nums text-slate-900 dark:text-neutral-100">
            {stats.masters}
          </p>
          <p className="mt-1 text-xs text-slate-500 dark:text-neutral-400">
            Controle de bloqueio e backups
          </p>
        </div>
      </section>

      <section className="rounded-xl border border-slate-300 bg-slate-100 dark:border-neutral-800 dark:bg-neutral-900">
        <div className="flex flex-col gap-3 border-b border-slate-300 dark:border-neutral-800 p-5 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <h2 className="font-display text-base font-semibold text-slate-900 dark:text-neutral-100">
              Colaboradores Conectados ({sortedUsers.length})
            </h2>
            <p className="text-xs text-slate-500 dark:text-neutral-400 mt-0.5">
              Qualquer colaborador com o link pode entrar com a conta Google e colaborar em tempo
              real. Use os controles abaixo caso precise bloquear ou remover o perfil de alguém.
            </p>
          </div>

          <div className="relative">
            <Search className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-slate-400 dark:text-neutral-500" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Filtrar colaborador..."
              className="w-56 rounded-lg border border-slate-300 bg-slate-50 py-1.5 pl-8 pr-3 text-xs text-slate-900 placeholder:text-slate-400 dark:border-neutral-700 dark:bg-neutral-950 dark:text-neutral-100 dark:placeholder:text-neutral-500 focus:border-blue-600 focus:outline-none"
            />
          </div>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="border-b border-slate-300 bg-slate-200/75 text-xs font-medium text-slate-600 dark:border-neutral-800 dark:bg-neutral-800/80 dark:text-neutral-400">
                <th className="py-3 pl-5 pr-3 whitespace-nowrap">Colaborador</th>
                <th className="py-3 px-3 whitespace-nowrap">Perfil</th>
                <th className="py-3 px-3 whitespace-nowrap">Status</th>
                <th className="py-3 px-3 whitespace-nowrap">Primeiro Acesso</th>
                <th className="py-3 px-3 whitespace-nowrap">Último Acesso</th>
                <th className="py-3 pl-3 pr-5 text-right whitespace-nowrap">Controles Master</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-300/75 dark:divide-neutral-800 text-sm">
              {sortedUsers.length === 0 ? (
                <tr>
                  <td
                    colSpan={6}
                    className="py-8 text-center text-sm text-slate-500 dark:text-neutral-400"
                  >
                    Nenhum colaborador encontrado.
                  </td>
                </tr>
              ) : (
                sortedUsers.map((user) => {
                  const isMaster = user.role === 'master';
                  const isSelf = user.id === currentUser.id;

                  return (
                    <tr
                      key={user.id}
                      className="hover:bg-slate-200/50 dark:hover:bg-neutral-800/60"
                    >
                      <td className="py-3.5 pl-5 pr-3 font-medium text-slate-900 dark:text-neutral-100 whitespace-nowrap">
                        <div className="flex items-center gap-2">
                          <span>{user.username}</span>
                          {isSelf && (
                            <span className="text-[11px] font-medium text-salta-700 dark:text-salta-400">
                              (Você)
                            </span>
                          )}
                        </div>
                      </td>
                      <td className="py-3.5 px-3 whitespace-nowrap">
                        {isMaster ? (
                          <span className="inline-flex items-center gap-1 rounded-md border border-salta-800 bg-salta-700 px-2 py-0.5 text-xs font-medium text-white">
                            <Shield className="h-3 w-3" />
                            <span>Master</span>
                          </span>
                        ) : (
                          <span className="inline-block rounded-md border border-slate-300 bg-slate-200 px-2 py-0.5 text-xs font-medium text-slate-700 dark:border-neutral-700 dark:bg-neutral-800 dark:text-neutral-300">
                            Colaborador
                          </span>
                        )}
                      </td>
                      <td className="py-3.5 px-3 whitespace-nowrap">
                        {user.blocked ? (
                          <span className="inline-block rounded-md border border-red-200 bg-red-50 px-2 py-0.5 text-xs font-medium text-red-800 dark:border-red-800/70 dark:bg-red-950/60 dark:text-red-300">
                            Bloqueado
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
                        {user.lastLoginAt ? formatDateTimeBR(user.lastLoginAt) : '—'}
                      </td>
                      <td className="py-3.5 pl-3 pr-5 text-right whitespace-nowrap">
                        {!isMaster ? (
                          <div className="inline-flex items-center gap-1.5">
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
                                onClick={() => setConfirmDeleteId(user.id)}
                                aria-label={`Remover perfil de ${user.username}`}
                                title="Remover perfil da lista"
                                className="rounded-md border border-slate-300 bg-slate-200/70 p-1.5 text-slate-600 hover:border-red-200 hover:bg-red-50 hover:text-red-700 dark:border-neutral-700 dark:bg-neutral-800 dark:text-neutral-400 dark:hover:border-red-800/70 dark:hover:bg-red-950/60 dark:hover:text-red-300"
                              >
                                <Trash2 className="h-3.5 w-3.5" />
                              </button>
                            )}
                          </div>
                        ) : (
                          <span className="text-xs text-slate-400 dark:text-neutral-500">
                            Protegido
                          </span>
                        )}
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </section>
    </div>
  );
};
