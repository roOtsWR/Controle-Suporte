import React from 'react';
import { LogOut, Menu, Plus, Search, Shield, User as UserIcon, X } from 'lucide-react';
import { AppSection, AppUser } from '../types/inventory';

interface TopBarProps {
  activeSection: AppSection;
  currentUser: AppUser;
  globalQuery: string;
  onChangeGlobalQuery: (value: string) => void;
  onOpenSearch: () => void;
  onOpenMobileMenu: () => void;
  onNewEntrada: () => void;
  onLogout: () => void;
}

const SECTION_TITLES: Record<AppSection, string> = {
  dashboard: 'Dashboard Operacional',
  entrada: 'Entrada de Material',
  saida: 'Saída de Material',
  assistencias: 'Assistências Técnicas',
  orcamentos: 'Orçamentos e Cotações',
  pesquisa: 'Pesquisa Geral em Todos os Campos',
  usuarios: 'Gerenciar Usuários (Master)',
};

export const TopBar: React.FC<TopBarProps> = ({
  activeSection,
  currentUser,
  globalQuery,
  onChangeGlobalQuery,
  onOpenSearch,
  onOpenMobileMenu,
  onNewEntrada,
  onLogout,
}) => {
  return (
    <header className="no-print sticky top-0 z-30 flex h-16 items-center justify-between gap-4 border-b border-slate-200 bg-white px-4 sm:px-6 lg:px-8">
      <div className="flex items-center gap-3 min-w-0">
        <button
          type="button"
          onClick={onOpenMobileMenu}
          aria-label="Abrir menu lateral"
          className="rounded-lg border border-slate-200 p-2 text-slate-600 hover:bg-red-50 hover:text-red-700 lg:hidden"
        >
          <Menu className="h-5 w-5" />
        </button>
        <h1 className="font-display text-base sm:text-lg font-semibold text-slate-900 truncate">
          {SECTION_TITLES[activeSection]}
        </h1>
      </div>

      <div className="flex-1 max-w-md hidden md:block">
        <div className="relative">
          <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
          <input
            type="text"
            value={globalQuery}
            onChange={(e) => {
              onChangeGlobalQuery(e.target.value);
              if (e.target.value.trim() && activeSection !== 'pesquisa') {
                onOpenSearch();
              }
            }}
            onKeyDown={(e) => {
              if (e.key === 'Enter' && globalQuery.trim()) {
                onOpenSearch();
              }
            }}
            placeholder="Pesquisar patrimônio, protocolo, OS, unidade, defeito..."
            aria-label="Pesquisar em todos os campos do aplicativo"
            className="w-full rounded-lg border border-slate-200 bg-slate-50 py-2 pl-9 pr-8 text-sm text-slate-900 placeholder:text-slate-400 focus:border-red-700 focus:bg-white focus:outline-none focus:ring-2 focus:ring-red-700/15"
          />
          {globalQuery && (
            <button
              type="button"
              onClick={() => onChangeGlobalQuery('')}
              aria-label="Limpar pesquisa"
              className="absolute right-2.5 top-1/2 -translate-y-1/2 rounded p-0.5 text-slate-400 hover:text-slate-700"
            >
              <X className="h-3.5 w-3.5" />
            </button>
          )}
        </div>
      </div>

      <div className="flex items-center gap-2 shrink-0">
        <div className="hidden sm:flex items-center gap-2 rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-1.5 text-xs text-slate-700 whitespace-nowrap">
          {currentUser.role === 'master' ? (
            <Shield className="h-3.5 w-3.5 text-red-700 shrink-0" />
          ) : (
            <UserIcon className="h-3.5 w-3.5 text-slate-500 shrink-0" />
          )}
          <span className="font-medium text-slate-900 max-w-[120px] truncate">
            {currentUser.username}
          </span>
          {currentUser.role === 'master' && (
            <span className="rounded bg-red-700 px-1.5 py-0.5 text-[10px] font-medium text-white">
              Master
            </span>
          )}
        </div>

        <button
          type="button"
          onClick={onOpenSearch}
          aria-label="Pesquisa Geral"
          className="rounded-lg border border-slate-200 p-2 text-slate-600 hover:bg-red-50 md:hidden"
        >
          <Search className="h-4 w-4" />
        </button>

        <button
          type="button"
          onClick={onNewEntrada}
          className="inline-flex items-center gap-1.5 rounded-lg bg-red-700 px-3.5 py-2 text-sm font-medium text-white hover:bg-red-800 transition-colors whitespace-nowrap shrink-0"
        >
          <Plus className="h-4 w-4 shrink-0" />
          <span>Nova Entrada</span>
        </button>

        <button
          type="button"
          onClick={onLogout}
          title="Sair / Trocar usuário"
          aria-label="Sair"
          className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-2.5 py-2 text-xs font-medium text-slate-700 hover:border-red-200 hover:bg-red-50 hover:text-red-800 transition-colors whitespace-nowrap shrink-0"
        >
          <LogOut className="h-4 w-4 shrink-0" />
          <span className="hidden lg:inline">Sair</span>
        </button>
      </div>
    </header>
  );
};
