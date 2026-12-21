import React from 'react';
import { HelpCircle, LogOut, Menu, Moon, Plus, Search, Shield, Sun, User as UserIcon, X } from 'lucide-react';
import { ThemeMode } from '../services/theme';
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
  themeMode: ThemeMode;
  onChangeThemeMode: (mode: ThemeMode) => void;
  onOpenTour: () => void;
}

const HEADER_TITLE = 'Gestão Patrimonial · TI';

export const TopBar: React.FC<TopBarProps> = ({
  activeSection,
  currentUser,
  globalQuery,
  onChangeGlobalQuery,
  onOpenSearch,
  onOpenMobileMenu,
  onNewEntrada,
  onLogout,
  themeMode,
  onChangeThemeMode,
  onOpenTour,
}) => {
  return (
    <header className="no-print sticky top-0 z-30 flex h-16 items-center justify-between gap-4 border-b border-slate-300 bg-slate-100 dark:border-neutral-800 dark:bg-neutral-900 px-4 sm:px-6 lg:px-8">
      <div className="flex items-center gap-3 min-w-0">
        <button
          type="button"
          onClick={onOpenMobileMenu}
          aria-label="Abrir menu lateral"
          className="rounded-lg border border-slate-300 bg-slate-200/70 p-2 text-slate-700 hover:bg-red-50 hover:text-red-700 dark:border-neutral-700 dark:bg-neutral-800 dark:text-neutral-200 dark:hover:bg-neutral-700 dark:hover:text-white lg:hidden"
        >
          <Menu className="h-5 w-5" />
        </button>
        <h1 className="font-display text-base sm:text-lg font-semibold text-slate-900 dark:text-neutral-100 truncate">
          {HEADER_TITLE}
        </h1>
      </div>

      <div className="flex-1 max-w-md hidden md:block">
        <div className="relative">
          <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-500 dark:text-neutral-400" />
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
            className="w-full rounded-lg border border-slate-300 bg-slate-200/70 py-2 pl-9 pr-8 text-sm text-slate-900 placeholder:text-slate-500 focus:border-red-700 focus:bg-slate-50 focus:outline-none focus:ring-2 focus:ring-red-700/15 dark:border-neutral-700 dark:bg-neutral-950 dark:text-neutral-100 dark:placeholder:text-neutral-500 dark:focus:bg-neutral-950"
          />
          {globalQuery && (
            <button
              type="button"
              onClick={() => onChangeGlobalQuery('')}
              aria-label="Limpar pesquisa"
              className="absolute right-2.5 top-1/2 -translate-y-1/2 rounded p-0.5 text-slate-500 hover:text-slate-800 dark:text-neutral-400 dark:hover:text-neutral-100"
            >
              <X className="h-3.5 w-3.5" />
            </button>
          )}
        </div>
      </div>

      <div className="flex items-center gap-2 shrink-0">
        <button
          type="button"
          onClick={onOpenTour}
          title="Abrir tour guiado do sistema"
          aria-label="Como usar o sistema"
          className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-slate-200/70 px-2.5 py-1.5 text-xs font-medium text-slate-800 hover:border-red-300 hover:bg-red-50 hover:text-red-800 dark:border-neutral-700 dark:bg-neutral-800 dark:text-neutral-200 dark:hover:border-red-700 dark:hover:bg-neutral-700 transition-colors whitespace-nowrap shrink-0"
        >
          <HelpCircle className="h-3.5 w-3.5 text-red-700 dark:text-red-400 shrink-0" />
          <span className="hidden xl:inline">Como usar</span>
        </button>

        <div
          role="group"
          aria-label="Alternar tema Dia e Noite"
          className="inline-flex items-center rounded-lg border border-slate-300 bg-slate-200/80 p-0.5 dark:border-neutral-700 dark:bg-neutral-950 shrink-0"
        >
          <button
            type="button"
            onClick={() => onChangeThemeMode('day')}
            aria-pressed={themeMode === 'day'}
            title="Modo Dia"
            className={`inline-flex items-center gap-1 rounded-md px-2 py-1.5 text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
              themeMode === 'day'
                ? 'bg-slate-100 text-slate-900 shadow-xs'
                : 'text-slate-600 hover:text-slate-900 dark:text-neutral-400 dark:hover:text-neutral-100'
            }`}
          >
            <Sun className="h-3.5 w-3.5 text-amber-500 shrink-0" />
            <span className="hidden sm:inline">Dia</span>
          </button>
          <button
            type="button"
            onClick={() => onChangeThemeMode('night')}
            aria-pressed={themeMode === 'night'}
            title="Modo Noite"
            className={`inline-flex items-center gap-1 rounded-md px-2 py-1.5 text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
              themeMode === 'night'
                ? 'bg-neutral-800 text-white shadow-xs'
                : 'text-slate-600 hover:text-slate-900 dark:text-neutral-400 dark:hover:text-neutral-100'
            }`}
          >
            <Moon className="h-3.5 w-3.5 text-blue-400 shrink-0" />
            <span className="hidden sm:inline">Noite</span>
          </button>
        </div>

        <div className="hidden sm:flex items-center gap-2 rounded-lg border border-slate-300 bg-slate-200/70 px-2.5 py-1.5 text-xs text-slate-700 dark:border-neutral-700 dark:bg-neutral-800 dark:text-neutral-300 whitespace-nowrap">
          {currentUser.role === 'master' ? (
            <Shield className="h-3.5 w-3.5 text-red-700 dark:text-red-400 shrink-0" />
          ) : (
            <UserIcon className="h-3.5 w-3.5 text-slate-600 dark:text-neutral-400 shrink-0" />
          )}
          <span className="font-medium text-slate-900 dark:text-neutral-100 max-w-[120px] truncate">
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
          className="rounded-lg border border-slate-300 bg-slate-200/70 p-2 text-slate-700 hover:bg-red-50 dark:border-neutral-700 dark:bg-neutral-800 dark:text-neutral-200 dark:hover:bg-neutral-700 md:hidden"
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
          className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-slate-200/70 px-2.5 py-2 text-xs font-medium text-slate-800 hover:border-red-300 hover:bg-red-50 hover:text-red-800 dark:border-neutral-700 dark:bg-neutral-800 dark:text-neutral-200 dark:hover:border-red-700 dark:hover:bg-red-950/60 dark:hover:text-red-300 transition-colors whitespace-nowrap shrink-0"
        >
          <LogOut className="h-4 w-4 shrink-0" />
          <span className="hidden lg:inline">Sair</span>
        </button>
      </div>
    </header>
  );
};
