import React, { useRef } from 'react';
import {
  ArrowDownToLine,
  ArrowUpFromLine,
  Calculator,
  Download,
  FileSpreadsheet,
  FileText,
  LayoutDashboard,
  LogOut,
  Search,
  Shield,
  Undo2,
  Upload,
  Users,
  Wrench,
  X,
} from 'lucide-react';
import { getEntradaStatus } from '../services/storage';
import { AppDatabase, AppSection, AppUser } from '../types/inventory';

interface SidebarProps {
  activeSection: AppSection;
  onSelectSection: (section: AppSection) => void;
  db: AppDatabase;
  currentUser: AppUser;
  onLogout: () => void;
  mobileOpen: boolean;
  onCloseMobile: () => void;
  onExportJSON: () => void;
  onImportJSON: (file: File) => void;
  onExportCSV: () => void;
  onExportOrcamentosCSV: () => void;
  onExportAssistenciasCSV: () => void;
}

export const Sidebar: React.FC<SidebarProps> = ({
  activeSection,
  onSelectSection,
  db,
  currentUser,
  onLogout,
  mobileOpen,
  onCloseMobile,
  onExportJSON,
  onImportJSON,
  onExportCSV,
  onExportOrcamentosCSV,
  onExportAssistenciasCSV,
}) => {
  const fileInputRef = useRef<HTMLInputElement>(null);

  const pendentesCount = db.entradas.filter((e) => getEntradaStatus(e, db) === 'pendente').length;
  const assistenciaCount = db.entradas.filter((e) => getEntradaStatus(e, db) === 'assistencia').length;

  const navItems: {
    id: AppSection;
    label: string;
    icon: React.ReactNode;
    count?: number;
  }[] = [
    {
      id: 'dashboard',
      label: 'Dashboard',
      icon: <LayoutDashboard className="h-4 w-4 shrink-0" />,
    },
    {
      id: 'entrada',
      label: 'Entrada de Equipamento',
      icon: <ArrowDownToLine className="h-4 w-4 shrink-0" />,
      count: pendentesCount > 0 ? pendentesCount : undefined,
    },
    {
      id: 'assistencias',
      label: 'Assistências',
      icon: <Wrench className="h-4 w-4 shrink-0" />,
      count: assistenciaCount > 0 ? assistenciaCount : undefined,
    },
    {
      id: 'orcamentos',
      label: 'Orçamentos',
      icon: <Calculator className="h-4 w-4 shrink-0" />,
      count: db.orcamentos.length > 0 ? db.orcamentos.length : undefined,
    },
    {
      id: 'saida',
      label: 'Saída de Equipamentos',
      icon: <ArrowUpFromLine className="h-4 w-4 shrink-0" />,
      count: db.saidas.length > 0 ? db.saidas.length : undefined,
    },
    {
      id: 'protocoloEnvio',
      label: 'Protocolo de envio',
      icon: <FileText className="h-4 w-4 shrink-0" />,
      count: db.protocolosEnvio.length > 0 ? db.protocolosEnvio.length : undefined,
    },
    {
      id: 'devolucao',
      label: 'Devolução',
      icon: <Undo2 className="h-4 w-4 shrink-0" />,
      count: db.devolucoes.length > 0 ? db.devolucoes.length : undefined,
    },
    {
      id: 'pesquisa',
      label: 'Pesquisa Geral',
      icon: <Search className="h-4 w-4 shrink-0" />,
    },
    ...(currentUser.role === 'master'
      ? [
          {
            id: 'usuarios' as AppSection,
            label: 'Gerenciar Usuários',
            icon: <Users className="h-4 w-4 shrink-0" />,
            count: db.users.length,
          },
        ]
      : []),
  ];

  const handleNavClick = (id: AppSection) => {
    onSelectSection(id);
    onCloseMobile();
  };

  const sidebarContent = (
    <div className="flex h-full flex-col bg-neutral-950 text-white">
      <div className="relative flex min-h-16 items-center justify-center bg-salta-700 px-4 py-3 text-white">
        <div className="min-w-0 px-7 lg:px-0">
          <span className="block text-center font-display text-[17px] font-bold leading-snug tracking-wide text-white">
            CONTROLE SUPORTE
          </span>
        </div>
        <button
          type="button"
          onClick={onCloseMobile}
          aria-label="Fechar menu"
          className="absolute right-3 rounded-md p-1.5 text-salta-100 hover:bg-salta-800 hover:text-white lg:hidden shrink-0"
        >
          <X className="h-5 w-5" />
        </button>
      </div>

      <nav className="flex-1 space-y-1 overflow-y-auto px-3 py-4" aria-label="Menu principal">
        {navItems.map((item) => {
          const isActive = activeSection === item.id;
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => handleNavClick(item.id)}
              className={`flex w-full items-center justify-between rounded-lg px-3 py-2.5 text-sm font-medium transition-colors whitespace-nowrap ${
                isActive
                  ? 'bg-salta-700 text-white shadow-xs'
                  : 'text-white hover:bg-neutral-800 hover:text-white'
              }`}
            >
              <span className="flex items-center gap-2.5 truncate">
                {item.icon}
                <span className="truncate">{item.label}</span>
              </span>
              {item.count !== undefined && (
                <span
                  className={`ml-2 font-mono text-xs tabular-nums ${
                    isActive ? 'text-salta-100' : 'text-neutral-300'
                  }`}
                >
                  {item.count}
                </span>
              )}
            </button>
          );
        })}

      </nav>

      <div className="border-t border-neutral-800 bg-black/50 p-4 space-y-2.5">
        {currentUser.role === 'master' && (
          <>
            <div className="flex items-center gap-1.5 px-1 text-xs font-medium text-neutral-300">
              <FileSpreadsheet className="h-3.5 w-3.5 text-salta-400 shrink-0" />
              <span>Planilha & Backup Local</span>
            </div>
            <div className="grid grid-cols-1 gap-1.5">
              <button
                type="button"
                onClick={onExportCSV}
                className="flex items-center gap-2 rounded-md border border-neutral-800 bg-neutral-900 px-3 py-2 text-xs font-medium text-white hover:border-salta-500 hover:bg-neutral-800 transition-colors whitespace-nowrap"
              >
                <FileSpreadsheet className="h-3.5 w-3.5 text-salta-400 shrink-0" />
                <span>Entradas / Devoluções (CSV)</span>
              </button>
              <div className="grid grid-cols-2 gap-1.5">
                <button
                  type="button"
                  onClick={onExportOrcamentosCSV}
                  className="flex items-center justify-center gap-1 rounded-md border border-neutral-800 bg-neutral-900 px-2 py-2 text-[11px] font-medium text-white hover:border-salta-500 hover:bg-neutral-800 transition-colors whitespace-nowrap"
                >
                  <FileSpreadsheet className="h-3 w-3 text-salta-400 shrink-0" />
                  <span>Orçamentos</span>
                </button>
                <button
                  type="button"
                  onClick={onExportAssistenciasCSV}
                  className="flex items-center justify-center gap-1 rounded-md border border-neutral-800 bg-neutral-900 px-2 py-2 text-[11px] font-medium text-white hover:border-salta-500 hover:bg-neutral-800 transition-colors whitespace-nowrap"
                >
                  <FileSpreadsheet className="h-3 w-3 text-salta-400 shrink-0" />
                  <span>Assistências</span>
                </button>
              </div>
              <div className="grid grid-cols-2 gap-1.5">
                <button
                  type="button"
                  onClick={onExportJSON}
                  className="flex items-center justify-center gap-1.5 rounded-md border border-neutral-800 bg-neutral-900 px-2.5 py-2 text-xs font-medium text-white hover:border-salta-500 hover:bg-neutral-800 transition-colors whitespace-nowrap"
                >
                  <Download className="h-3.5 w-3.5 text-salta-400 shrink-0" />
                  <span>Baixar JSON</span>
                </button>
                <button
                  type="button"
                  onClick={() => fileInputRef.current?.click()}
                  className="flex items-center justify-center gap-1.5 rounded-md border border-neutral-800 bg-neutral-900 px-2.5 py-2 text-xs font-medium text-white hover:border-salta-500 hover:bg-neutral-800 transition-colors whitespace-nowrap"
                >
                  <Upload className="h-3.5 w-3.5 text-neutral-300 shrink-0" />
                  <span>Restaurar</span>
                </button>
              </div>
              <input
                ref={fileInputRef}
                type="file"
                accept="application/json,.json"
                className="hidden"
                onChange={(e) => {
                  const file = e.target.files?.[0];
                  if (file) {
                    onImportJSON(file);
                    e.target.value = '';
                  }
                }}
              />
            </div>
          </>
        )}

        <div
          className={`flex items-center justify-between gap-2 ${
            currentUser.role === 'master' ? 'mt-2 border-t border-neutral-800 pt-3' : ''
          }`}
        >
          <div className="min-w-0">
            <div className="flex items-center gap-1.5 text-xs font-semibold text-white truncate">
              {currentUser.role === 'master' && (
                <Shield className="h-3.5 w-3.5 text-salta-400 shrink-0" />
              )}
              <span className="truncate">{currentUser.username}</span>
            </div>
            <p className="text-[11px] text-neutral-400 truncate">
              {currentUser.role === 'master' ? 'Usuário Master' : 'Conectado'}
            </p>
          </div>
          <button
            type="button"
            onClick={onLogout}
            title="Sair / Trocar usuário"
            className="inline-flex items-center gap-1 rounded-md border border-neutral-800 bg-neutral-900 px-2.5 py-1.5 text-xs font-medium text-white hover:border-red-700 hover:bg-red-900/40 transition-colors whitespace-nowrap shrink-0"
          >
            <LogOut className="h-3.5 w-3.5" />
            <span>Sair</span>
          </button>
        </div>
      </div>
    </div>
  );

  return (
    <>
      <aside className="no-print hidden lg:block lg:w-64 lg:shrink-0 border-r border-neutral-800 bg-neutral-950">
        <div className="sticky top-0 h-screen">{sidebarContent}</div>
      </aside>

      {mobileOpen && (
        <div className="no-print fixed inset-0 z-50 flex lg:hidden">
          <div
            className="fixed inset-0 bg-black/70 backdrop-blur-xs"
            onClick={onCloseMobile}
            aria-hidden="true"
          />
          <div className="relative w-72 max-w-[85vw] h-full shadow-xl">{sidebarContent}</div>
        </div>
      )}
    </>
  );
};
