import React, { useEffect, useMemo, useState } from 'react';
import { CheckCircle2, X } from 'lucide-react';
import { AssistenciasView } from './components/AssistenciasView';
import { AuthGate } from './components/AuthGate';
import { DashboardView } from './components/DashboardView';
import { DevolucaoView } from './components/DevolucaoView';
import { EntradaView } from './components/EntradaView';
import { GlobalSearchView } from './components/GlobalSearchView';
import { OrcamentosView } from './components/OrcamentosView';
import { ProtocoloEnvioView } from './components/ProtocoloEnvioView';
import { SaidaView } from './components/SaidaView';
import { Sidebar } from './components/Sidebar';
import { TopBar } from './components/TopBar';
import { UsersAdminView } from './components/UsersAdminView';
import { STATUS_LABELS } from './constants/catalogs';
import {
  apiRequest,
  AuthPayload,
  connectRealtimeSync,
  loadAuthToken,
  saveAuthToken,
} from './services/realtimeClient';
import { EMPTY_DATABASE, getEntradaStatus } from './services/storage';
import { useThemeMode } from './services/theme';
import {
  AppDatabase,
  AppSection,
  AppUser,
  AssistenciaRecord,
  DevolucaoMaterial,
  EntradaMaterial,
  GlobalSearchMatch,
  OrcamentoRecord,
  ProtocoloEnvioRecord,
  SaidaMaterial,
} from './types/inventory';

export default function App() {
  const [db, setDb] = useState<AppDatabase>(EMPTY_DATABASE);
  const [authToken, setAuthToken] = useState<string | null>(() => loadAuthToken());
  const [sessionUserId, setSessionUserId] = useState<string | null>(null);
  const [hasStandardUsers, setHasStandardUsers] = useState(false);
  const [initializing, setInitializing] = useState(true);

  const [activeSection, setActiveSection] = useState<AppSection>('dashboard');
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [globalQuery, setGlobalQuery] = useState('');
  const [themeMode, , setThemeMode] = useThemeMode();

  const [editingEntrada, setEditingEntrada] = useState<EntradaMaterial | null>(null);
  const [editingDevolucao, setEditingDevolucao] = useState<DevolucaoMaterial | null>(null);
  const [editingSaida, setEditingSaida] = useState<SaidaMaterial | null>(null);
  const [editingProtocoloEnvio, setEditingProtocoloEnvio] =
    useState<ProtocoloEnvioRecord | null>(null);
  const [editingAssistencia, setEditingAssistencia] = useState<AssistenciaRecord | null>(null);
  const [editingOrcamento, setEditingOrcamento] = useState<OrcamentoRecord | null>(null);

  const [prefillSaidaPatrimonio, setPrefillSaidaPatrimonio] = useState<string>('');
  const [prefillAssistenciaPatrimonio, setPrefillAssistenciaPatrimonio] = useState<string>('');

  const [toast, setToast] = useState<string | null>(null);

  const showToast = (message: string) => {
    setToast(message);
    window.setTimeout(() => {
      setToast((prev) => (prev === message ? null : prev));
    }, 3600);
  };

  useEffect(() => {
    let active = true;
    const bootstrap = async () => {
      const statusRes = await apiRequest<{ hasStandardUsers?: boolean }>('/api/auth/status');
      if (active && statusRes.ok && statusRes.data) {
        setHasStandardUsers(Boolean(statusRes.data.hasStandardUsers));
      }

      const savedToken = loadAuthToken();
      if (savedToken) {
        const dbRes = await apiRequest<{ user?: AppUser; db?: AppDatabase }>(
          '/api/db',
          { method: 'GET' },
          savedToken
        );
        if (active) {
          if (dbRes.ok && dbRes.data?.db && dbRes.data.user) {
            setDb(dbRes.data.db);
            setSessionUserId(dbRes.data.user.id);
            setAuthToken(savedToken);
          } else {
            saveAuthToken(null);
            setAuthToken(null);
            setSessionUserId(null);
          }
        }
      }

      if (active) {
        setInitializing(false);
      }
    };

    void bootstrap();
    return () => {
      active = false;
    };
  }, []);

  const currentUser = useMemo(() => {
    if (!sessionUserId || !authToken) return null;
    const found = db.users.find((u) => u.id === sessionUserId) ?? null;
    if (!found || found.blocked || found.passwordResetRequired) return null;
    return found;
  }, [db.users, sessionUserId, authToken]);

  useEffect(() => {
    if (!authToken || !currentUser) return;

    const disconnect = connectRealtimeSync(authToken, {
      onSync: (nextDb, event) => {
        setDb(nextDb);
        const me = nextDb.users.find((u) => u.id === currentUser.id);
        if (!me || me.blocked || me.passwordResetRequired) {
          saveAuthToken(null);
          setAuthToken(null);
          setSessionUserId(null);
          return;
        }
        if (event?.message && event.actor && event.actor !== currentUser.username) {
          showToast(`${event.actor}: ${event.message}`);
        }
      },
      onAuthRejected: () => {
        saveAuthToken(null);
        setAuthToken(null);
        setSessionUserId(null);
      },
    });

    return disconnect;
  }, [authToken, currentUser?.id, currentUser?.username]);

  useEffect(() => {
    if (activeSection === 'usuarios' && currentUser?.role !== 'master') {
      setActiveSection('dashboard');
    }
  }, [activeSection, currentUser]);

  const handleCheckUserReset = async (username: string): Promise<AppUser | null> => {
    const res = await apiRequest<{ passwordResetRequired?: boolean; user?: AppUser }>(
      '/api/auth/check-user',
      {
        method: 'POST',
        body: JSON.stringify({ username }),
      }
    );
    if (res.ok && res.data?.passwordResetRequired && res.data.user) {
      return res.data.user;
    }
    return null;
  };

  const handleLogin = async (username: string, password: string) => {
    const res = await apiRequest<AuthPayload>('/api/auth/login', {
      method: 'POST',
      body: JSON.stringify({ username, password }),
    });

    if (res.data?.needsNewPasswordFor) {
      return { ok: false, needsNewPasswordFor: res.data.needsNewPasswordFor };
    }

    if (!res.ok || !res.data?.token || !res.data.user || !res.data.db) {
      return { ok: false, error: res.error || 'Não foi possível entrar.' };
    }

    saveAuthToken(res.data.token);
    setAuthToken(res.data.token);
    setDb(res.data.db);
    setSessionUserId(res.data.user.id);
    setActiveSection('dashboard');
    showToast(`Bem-vindo, ${res.data.user.username}!`);
    return { ok: true };
  };

  const handleRegister = async (username: string, password: string) => {
    const res = await apiRequest<AuthPayload>('/api/auth/register', {
      method: 'POST',
      body: JSON.stringify({ username, password }),
    });

    if (!res.ok || !res.data?.token || !res.data.user || !res.data.db) {
      return { ok: false, error: res.error || 'Não foi possível criar o usuário.' };
    }

    saveAuthToken(res.data.token);
    setAuthToken(res.data.token);
    setDb(res.data.db);
    setSessionUserId(res.data.user.id);
    setHasStandardUsers(true);
    setActiveSection('dashboard');
    showToast(`Usuário ${res.data.user.username} criado e conectado!`);
    return { ok: true };
  };

  const handleSetNewPassword = async (userId: string, newPassword: string) => {
    const res = await apiRequest<AuthPayload>('/api/auth/set-new-password', {
      method: 'POST',
      body: JSON.stringify({ userId, newPassword }),
    });

    if (!res.ok || !res.data?.token || !res.data.user || !res.data.db) {
      return { ok: false, error: res.error || 'Não foi possível redefinir a senha.' };
    }

    saveAuthToken(res.data.token);
    setAuthToken(res.data.token);
    setDb(res.data.db);
    setSessionUserId(res.data.user.id);
    setActiveSection('dashboard');
    showToast(`Nova senha definida para ${res.data.user.username}!`);
    return { ok: true };
  };

  const handleLogout = () => {
    saveAuthToken(null);
    setAuthToken(null);
    setSessionUserId(null);
    setDb(EMPTY_DATABASE);
    setEditingEntrada(null);
    setEditingDevolucao(null);
    setEditingSaida(null);
    setEditingProtocoloEnvio(null);
    setEditingAssistencia(null);
    setEditingOrcamento(null);
    setActiveSection('dashboard');
  };

  const handleAdminCreateUser = async (username: string, password: string) => {
    const res = await apiRequest<{ ok?: boolean; user?: AppUser; db?: AppDatabase }>(
      '/api/users',
      {
        method: 'POST',
        body: JSON.stringify({ username, password }),
      },
      authToken
    );
    if (res.db) setDb(res.db);
    if (!res.ok) {
      return { ok: false, error: res.error || 'Erro ao criar usuário.' };
    }
    showToast(`Usuário ${res.data?.user?.username || username} criado pelo Master.`);
    return { ok: true };
  };

  const handleToggleBlockUser = async (userId: string) => {
    const target = db.users.find((u) => u.id === userId);
    const res = await apiRequest<{ blocked?: boolean; db?: AppDatabase }>(
      `/api/users/${encodeURIComponent(userId)}/block`,
      { method: 'PATCH' },
      authToken
    );
    if (res.db) setDb(res.db);
    if (!res.ok) {
      showToast(res.error || 'Não foi possível alterar bloqueio.');
      return;
    }
    if (target) {
      showToast(
        res.data?.blocked
          ? `Usuário ${target.username} bloqueado.`
          : `Usuário ${target.username} desbloqueado.`
      );
    }
  };

  const handleAdminChangePassword = async (userId: string, newPassword: string) => {
    const target = db.users.find((u) => u.id === userId);
    const res = await apiRequest<{ db?: AppDatabase }>(
      `/api/users/${encodeURIComponent(userId)}/password`,
      {
        method: 'PATCH',
        body: JSON.stringify({ newPassword }),
      },
      authToken
    );
    if (res.db) setDb(res.db);
    if (!res.ok) {
      return { ok: false, error: res.error || 'Erro ao alterar senha.' };
    }
    if (target) showToast(`Senha de ${target.username} alterada com sucesso.`);
    return { ok: true };
  };

  const handleAdminRemovePassword = async (userId: string) => {
    const target = db.users.find((u) => u.id === userId);
    const res = await apiRequest<{ db?: AppDatabase }>(
      `/api/users/${encodeURIComponent(userId)}/remove-password`,
      { method: 'PATCH' },
      authToken
    );
    if (res.db) setDb(res.db);
    if (!res.ok) {
      showToast(res.error || 'Não foi possível remover a senha.');
      return;
    }
    if (target) {
      showToast(
        `Senha de ${target.username} removida. No próximo acesso o usuário criará uma nova senha.`
      );
    }
  };

  const handleDeleteUser = async (userId: string) => {
    const target = db.users.find((u) => u.id === userId);
    const res = await apiRequest<{ db?: AppDatabase }>(
      `/api/users/${encodeURIComponent(userId)}`,
      { method: 'DELETE' },
      authToken
    );
    if (res.db) setDb(res.db);
    if (!res.ok) {
      showToast(res.error || 'Não foi possível remover usuário.');
      return;
    }
    if (target) showToast(`Usuário ${target.username} removido.`);
  };

  const handleSaveEntrada = async (
    data: Omit<EntradaMaterial, 'id' | 'createdAt' | 'updatedAt'> & {
      confirmComputerReassignment?: boolean;
    },
    editingId?: string
  ): Promise<{ ok: boolean; error?: string }> => {
    const url = editingId ? `/api/entradas/${encodeURIComponent(editingId)}` : '/api/entradas';
    const method = editingId ? 'PUT' : 'POST';
    const payload = editingId
      ? { ...data, expectedUpdatedAt: editingEntrada?.updatedAt }
      : data;

    const res = await apiRequest<{ db?: AppDatabase }>(
      url,
      { method, body: JSON.stringify(payload) },
      authToken
    );
    if (res.db) setDb(res.db);

    if (!res.ok) {
      return { ok: false, error: res.error || 'Não foi possível salvar a entrada.' };
    }

    if (editingId) {
      setEditingEntrada(null);
      showToast('Entrada de material atualizada com sucesso.');
    } else {
      showToast('Entrada de material salva e sincronizada em tempo real.');
    }
    return { ok: true };
  };

  const handleSaveEntradasBatch = async (
    items: (Omit<EntradaMaterial, 'id' | 'createdAt' | 'updatedAt'> & {
      confirmComputerReassignment?: boolean;
    })[]
  ): Promise<{ ok: boolean; error?: string }> => {
    const res = await apiRequest<{ db?: AppDatabase }>(
      '/api/entradas/batch',
      { method: 'POST', body: JSON.stringify({ items }) },
      authToken
    );
    if (res.db) setDb(res.db);

    if (!res.ok) {
      return { ok: false, error: res.error || 'Não foi possível salvar os itens do protocolo.' };
    }

    const proto = items[0]?.protocoloEntrada || '';
    showToast(
      `${items.length} ${items.length === 1 ? 'item salvo' : 'itens salvos'} no protocolo ${proto} e sincronizados em tempo real.`
    );
    return { ok: true };
  };

  const handleDeleteEntrada = async (id: string) => {
    const res = await apiRequest<{ db?: AppDatabase }>(
      `/api/entradas/${encodeURIComponent(id)}`,
      { method: 'DELETE' },
      authToken
    );
    if (res.db) setDb(res.db);
    if (editingEntrada?.id === id) setEditingEntrada(null);
    if (!res.ok) {
      showToast(res.error || 'Erro ao excluir entrada.');
      return;
    }
    showToast('Registro de entrada excluído.');
  };

  const handleSaveDevolucao = async (
    data: Omit<DevolucaoMaterial, 'id' | 'createdAt' | 'updatedAt'>,
    editingId?: string
  ): Promise<{ ok: boolean; error?: string }> => {
    const url = editingId ? `/api/devolucoes/${encodeURIComponent(editingId)}` : '/api/devolucoes';
    const method = editingId ? 'PUT' : 'POST';
    const payload = editingId
      ? { ...data, expectedUpdatedAt: editingDevolucao?.updatedAt }
      : data;

    const res = await apiRequest<{ db?: AppDatabase }>(
      url,
      { method, body: JSON.stringify(payload) },
      authToken
    );
    if (res.db) setDb(res.db);

    if (!res.ok) {
      return { ok: false, error: res.error || 'Não foi possível salvar a devolução.' };
    }

    if (editingId) {
      setEditingDevolucao(null);
      showToast('Devolução atualizada com sucesso.');
    } else {
      showToast('Devolução salva e sincronizada em tempo real.');
    }
    return { ok: true };
  };

  const handleSaveDevolucoesBatch = async (
    items: Omit<DevolucaoMaterial, 'id' | 'createdAt' | 'updatedAt'>[]
  ): Promise<{ ok: boolean; error?: string }> => {
    const res = await apiRequest<{ db?: AppDatabase }>(
      '/api/devolucoes/batch',
      { method: 'POST', body: JSON.stringify({ items }) },
      authToken
    );
    if (res.db) setDb(res.db);

    if (!res.ok) {
      return {
        ok: false,
        error: res.error || 'Não foi possível salvar os itens do protocolo de devolução.',
      };
    }

    const proto = items[0]?.protocoloDevolucao || '';
    showToast(
      `${items.length} ${items.length === 1 ? 'item salvo' : 'itens salvos'} na devolução ${proto} e sincronizados em tempo real.`
    );
    return { ok: true };
  };

  const handleDeleteDevolucao = async (id: string) => {
    const res = await apiRequest<{ db?: AppDatabase }>(
      `/api/devolucoes/${encodeURIComponent(id)}`,
      { method: 'DELETE' },
      authToken
    );
    if (res.db) setDb(res.db);
    if (editingDevolucao?.id === id) setEditingDevolucao(null);
    if (!res.ok) {
      showToast(res.error || 'Erro ao excluir devolução.');
      return;
    }
    showToast('Registro de devolução excluído.');
  };

  const handleSaveSaida = async (
    data: Omit<SaidaMaterial, 'id' | 'createdAt' | 'updatedAt'>,
    editingId?: string
  ): Promise<{ ok: boolean; error?: string }> => {
    const url = editingId ? `/api/saidas/${encodeURIComponent(editingId)}` : '/api/saidas';
    const method = editingId ? 'PUT' : 'POST';
    const payload = editingId
      ? { ...data, expectedUpdatedAt: editingSaida?.updatedAt }
      : data;

    const res = await apiRequest<{ db?: AppDatabase }>(
      url,
      { method, body: JSON.stringify(payload) },
      authToken
    );
    if (res.db) setDb(res.db);

    if (!res.ok) {
      return { ok: false, error: res.error || 'Não foi possível salvar a saída.' };
    }

    if (editingId) {
      setEditingSaida(null);
      showToast('Saída de material atualizada.');
    } else {
      setPrefillSaidaPatrimonio('');
      showToast('Saída salva! Status atualizado para Concluído para todos os usuários.');
    }
    return { ok: true };
  };

  const handleDeleteSaida = async (id: string) => {
    const res = await apiRequest<{ db?: AppDatabase }>(
      `/api/saidas/${encodeURIComponent(id)}`,
      { method: 'DELETE' },
      authToken
    );
    if (res.db) setDb(res.db);
    if (editingSaida?.id === id) setEditingSaida(null);
    if (!res.ok) {
      showToast(res.error || 'Erro ao excluir saída.');
      return;
    }
    showToast('Registro de saída excluído.');
  };

  const handleSaveProtocoloEnvio = async (
    data: Omit<ProtocoloEnvioRecord, 'id' | 'createdAt' | 'updatedAt'>,
    editingId?: string
  ): Promise<{ ok: boolean; error?: string }> => {
    const url = editingId
      ? `/api/protocolos-envio/${encodeURIComponent(editingId)}`
      : '/api/protocolos-envio';
    const method = editingId ? 'PUT' : 'POST';
    const payload = editingId
      ? { ...data, expectedUpdatedAt: editingProtocoloEnvio?.updatedAt }
      : data;

    const res = await apiRequest<{ db?: AppDatabase }>(
      url,
      { method, body: JSON.stringify(payload) },
      authToken
    );
    if (res.db) setDb(res.db);

    if (!res.ok) {
      return { ok: false, error: res.error || 'Não foi possível salvar o protocolo de envio.' };
    }

    if (editingId) {
      setEditingProtocoloEnvio(null);
      showToast('Protocolo de envio atualizado.');
    } else {
      showToast('Protocolo de envio salvo e sincronizado em tempo real.');
    }
    return { ok: true };
  };

  const handleDeleteProtocoloEnvio = async (id: string) => {
    const res = await apiRequest<{ db?: AppDatabase }>(
      `/api/protocolos-envio/${encodeURIComponent(id)}`,
      { method: 'DELETE' },
      authToken
    );
    if (res.db) setDb(res.db);
    if (editingProtocoloEnvio?.id === id) setEditingProtocoloEnvio(null);
    if (!res.ok) {
      showToast(res.error || 'Erro ao excluir protocolo de envio.');
      return;
    }
    showToast('Protocolo de envio excluído.');
  };

  const handleSaveAssistencia = async (
    data: Omit<AssistenciaRecord, 'id' | 'createdAt' | 'updatedAt'>,
    editingId?: string
  ): Promise<{ ok: boolean; error?: string }> => {
    const url = editingId
      ? `/api/assistencias/${encodeURIComponent(editingId)}`
      : '/api/assistencias';
    const method = editingId ? 'PUT' : 'POST';
    const payload = editingId
      ? { ...data, expectedUpdatedAt: editingAssistencia?.updatedAt }
      : data;

    const res = await apiRequest<{ db?: AppDatabase }>(
      url,
      { method, body: JSON.stringify(payload) },
      authToken
    );
    if (res.db) setDb(res.db);

    if (!res.ok) {
      return { ok: false, error: res.error || 'Não foi possível salvar a assistência.' };
    }

    if (editingId) {
      setEditingAssistencia(null);
      showToast('Assistência atualizada com sucesso.');
    } else {
      setPrefillAssistenciaPatrimonio('');
      showToast('Assistência salva! Status atualizado para todos os usuários.');
    }
    return { ok: true };
  };

  const handleDeleteAssistencia = async (id: string) => {
    const res = await apiRequest<{ db?: AppDatabase }>(
      `/api/assistencias/${encodeURIComponent(id)}`,
      { method: 'DELETE' },
      authToken
    );
    if (res.db) setDb(res.db);
    if (editingAssistencia?.id === id) setEditingAssistencia(null);
    if (!res.ok) {
      showToast(res.error || 'Erro ao excluir assistência.');
      return;
    }
    showToast('Registro de assistência excluído.');
  };

  const handleSaveOrcamento = async (
    data: Omit<OrcamentoRecord, 'id' | 'createdAt' | 'updatedAt'>,
    editingId?: string
  ): Promise<{ ok: boolean; error?: string }> => {
    const url = editingId
      ? `/api/orcamentos/${encodeURIComponent(editingId)}`
      : '/api/orcamentos';
    const method = editingId ? 'PUT' : 'POST';
    const existingTarget = editingId
      ? editingOrcamento?.id === editingId
        ? editingOrcamento
        : db.orcamentos.find((o) => o.id === editingId)
      : undefined;
    const payload = editingId
      ? { ...data, expectedUpdatedAt: existingTarget?.updatedAt }
      : data;

    const res = await apiRequest<{ db?: AppDatabase }>(
      url,
      { method, body: JSON.stringify(payload) },
      authToken
    );
    if (res.db) setDb(res.db);

    if (!res.ok) {
      return { ok: false, error: res.error || 'Não foi possível salvar o orçamento.' };
    }

    if (editingId) {
      setEditingOrcamento(null);
      showToast('Orçamento atualizado.');
    } else {
      showToast('Orçamento cadastrado e sincronizado.');
    }
    return { ok: true };
  };

  const handleToggleOrcamentoChecklist = async (
    id: string,
    field: 'enviadoEmail' | 'autorizadoRegional' | 'autorizadoFornecedor'
  ) => {
    const res = await apiRequest<{ db?: AppDatabase }>(
      `/api/orcamentos/${encodeURIComponent(id)}/checklist`,
      {
        method: 'PATCH',
        body: JSON.stringify({ field }),
      },
      authToken
    );
    if (res.db) setDb(res.db);
    if (!res.ok) {
      showToast(res.error || 'Não foi possível atualizar a etapa.');
    }
  };

  const handleDeleteOrcamento = async (id: string) => {
    const res = await apiRequest<{ db?: AppDatabase }>(
      `/api/orcamentos/${encodeURIComponent(id)}`,
      { method: 'DELETE' },
      authToken
    );
    if (res.db) setDb(res.db);
    if (editingOrcamento?.id === id) setEditingOrcamento(null);
    if (!res.ok) {
      showToast(res.error || 'Erro ao excluir orçamento.');
      return;
    }
    showToast('Orçamento excluído.');
  };

  const handleOpenSearchMatch = (match: GlobalSearchMatch) => {
    if (match.module === 'entrada') {
      const found = db.entradas.find((e) => e.id === match.id) ?? null;
      setEditingEntrada(found);
      setActiveSection('entrada');
    } else if (match.module === 'devolucao') {
      const found = db.devolucoes.find((d) => d.id === match.id) ?? null;
      setEditingDevolucao(found);
      setActiveSection('devolucao');
    } else if (match.module === 'saida') {
      const found = db.saidas.find((s) => s.id === match.id) ?? null;
      setEditingSaida(found);
      setActiveSection('saida');
    } else if (match.module === 'protocoloEnvio') {
      const found = db.protocolosEnvio.find((p) => p.id === match.id) ?? null;
      setEditingProtocoloEnvio(found);
      setActiveSection('protocoloEnvio');
    } else if (match.module === 'assistencias') {
      const found = db.assistencias.find((a) => a.id === match.id) ?? null;
      setEditingAssistencia(found);
      setActiveSection('assistencias');
    } else if (match.module === 'orcamentos') {
      const found = db.orcamentos.find((o) => o.id === match.id) ?? null;
      setEditingOrcamento(found);
      setActiveSection('orcamentos');
    }
  };

  const handleExportJSON = () => {
    const blob = new Blob([JSON.stringify(db, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `backup-antares-suporte-${new Date().toISOString().slice(0, 10)}.json`;
    a.click();
    URL.revokeObjectURL(url);
    showToast('Backup JSON baixado com sucesso.');
  };

  const handleImportJSON = (file: File) => {
    const reader = new FileReader();
    reader.onload = async () => {
      try {
        const parsed = JSON.parse(String(reader.result)) as Partial<AppDatabase>;
        if (!Array.isArray(parsed.entradas)) {
          showToast('Arquivo de backup inválido.');
          return;
        }
        const res = await apiRequest<{ db?: AppDatabase }>(
          '/api/db/import',
          {
            method: 'POST',
            body: JSON.stringify(parsed),
          },
          authToken
        );
        if (res.db) setDb(res.db);
        if (!res.ok) {
          showToast(res.error || 'Erro ao restaurar backup.');
          return;
        }
        showToast('Backup restaurado no servidor compartilhado.');
      } catch {
        showToast('Não foi possível ler o arquivo JSON.');
      }
    };
    reader.readAsText(file);
  };

  const handleExportCSV = () => {
    const headers = [
      'Patrimonio',
      'Nome do Computador',
      'Protocolo Entrada',
      'Ano',
      'Mes',
      'Equipamento',
      'Descricao',
      'Unidade',
      'Setor',
      'Defeito Relatado',
      'Acompanha',
      'Status',
      'Criado Por',
      'Editado Por',
    ];
    const escapeCSV = (v: string) => `"${(v || '').replace(/"/g, '""')}"`;
    const rows = [
      ...db.entradas.map((e) => [
        e.patrimonio,
        e.nomeComputador || '',
        e.protocoloEntrada,
        e.ano,
        e.mes,
        e.equipamento,
        e.descricao,
        e.unidade,
        e.setor,
        e.defeitoRelatado,
        e.acompanhaAlgo ? `Sim: ${e.acompanhaDescricao}` : 'Não',
        STATUS_LABELS[getEntradaStatus(e, db)],
        e.createdBy || '',
        e.updatedBy || '',
      ]),
      ...db.devolucoes.map((d) => [
        d.patrimonio,
        '',
        d.protocoloDevolucao,
        d.ano,
        d.mes,
        d.equipamento,
        d.descricao,
        d.unidade,
        d.setor,
        d.motivoDevolucao,
        d.acompanhaAlgo ? `Sim: ${d.acompanhaDescricao}` : 'Não',
        d.status || 'Devolução da unidade',
        d.createdBy || '',
        d.updatedBy || '',
      ]),
    ];
    const csvContent =
      '\uFEFF' + [headers, ...rows].map((row) => row.map(escapeCSV).join(';')).join('\n');
    const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `relatorio-antares-suporte-${new Date().toISOString().slice(0, 10)}.csv`;
    a.click();
    URL.revokeObjectURL(url);
    showToast('Planilha CSV baixada com sucesso.');
  };

  if (initializing) {
    return (
      <div className="min-h-screen bg-slate-200 dark:bg-neutral-950 flex items-center justify-center px-4">
        <div className="text-center space-y-2">
          <div className="mx-auto h-8 w-8 animate-spin rounded-full border-2 border-red-700 border-t-transparent" />
          <p className="text-xs font-medium text-slate-600 dark:text-neutral-400">
            Conectando ao servidor compartilhado...
          </p>
        </div>
      </div>
    );
  }

  if (!currentUser || !authToken) {
    return (
      <>
        <AuthGate
          hasStandardUsers={hasStandardUsers}
          themeMode={themeMode}
          onChangeThemeMode={setThemeMode}
          onCheckUserReset={handleCheckUserReset}
          onLogin={handleLogin}
          onRegister={handleRegister}
          onSetNewPassword={handleSetNewPassword}
        />
        {toast && (
          <div
            role="status"
            className="no-print fixed bottom-5 right-5 z-50 flex items-center gap-2.5 rounded-lg border border-red-800 bg-red-900 px-4 py-3 text-sm font-medium text-white shadow-lg"
          >
            <CheckCircle2 className="h-4 w-4 text-emerald-300 shrink-0" />
            <span>{toast}</span>
            <button
              type="button"
              onClick={() => setToast(null)}
              aria-label="Fechar aviso"
              className="ml-2 rounded p-0.5 text-red-200 hover:text-white"
            >
              <X className="h-3.5 w-3.5" />
            </button>
          </div>
        )}
      </>
    );
  }

  return (
    <div className="min-h-screen bg-slate-200 text-slate-900 dark:bg-neutral-950 dark:text-neutral-100 flex print:block print:bg-white print:text-black">
      <Sidebar
        activeSection={activeSection}
        onSelectSection={(section) => {
          setActiveSection(section);
        }}
        db={db}
        currentUser={currentUser}
        onLogout={handleLogout}
        mobileOpen={mobileMenuOpen}
        onCloseMobile={() => setMobileMenuOpen(false)}
        onExportJSON={handleExportJSON}
        onImportJSON={handleImportJSON}
        onExportCSV={handleExportCSV}
      />

      <div className="flex-1 flex flex-col min-w-0 print:block">
        <TopBar
          activeSection={activeSection}
          currentUser={currentUser}
          globalQuery={globalQuery}
          onChangeGlobalQuery={setGlobalQuery}
          onOpenSearch={() => setActiveSection('pesquisa')}
          onOpenMobileMenu={() => setMobileMenuOpen(true)}
          onNewEntrada={() => {
            setEditingEntrada(null);
            setActiveSection('entrada');
          }}
          onLogout={handleLogout}
          themeMode={themeMode}
          onChangeThemeMode={setThemeMode}
        />

        <main className="flex-1 px-4 py-6 sm:px-6 lg:px-8 max-w-[1440px] w-full mx-auto print:p-0 print:max-w-none">
          {activeSection === 'dashboard' && (
            <DashboardView
              db={db}
              authToken={authToken}
              onNavigate={setActiveSection}
              onEditEntrada={(entrada) => {
                setEditingEntrada(entrada);
                setActiveSection('entrada');
              }}
              onSendToAssistencia={(patrimonio) => {
                setEditingAssistencia(null);
                setPrefillAssistenciaPatrimonio(patrimonio);
                setActiveSection('assistencias');
              }}
              onSendToSaida={(patrimonio) => {
                setEditingSaida(null);
                setPrefillSaidaPatrimonio(patrimonio);
                setActiveSection('saida');
              }}
              onExportJSON={handleExportJSON}
              onExportCSV={handleExportCSV}
            />
          )}

          {activeSection === 'entrada' && (
            <EntradaView
              db={db}
              editingEntrada={editingEntrada}
              onSaveEntrada={handleSaveEntrada}
              onSaveEntradasBatch={handleSaveEntradasBatch}
              onDeleteEntrada={(id) => void handleDeleteEntrada(id)}
              onSelectForEdit={setEditingEntrada}
              onClearEditing={() => setEditingEntrada(null)}
            />
          )}

          {activeSection === 'devolucao' && (
            <DevolucaoView
              db={db}
              editingDevolucao={editingDevolucao}
              onSaveDevolucao={handleSaveDevolucao}
              onSaveDevolucoesBatch={handleSaveDevolucoesBatch}
              onDeleteDevolucao={(id) => void handleDeleteDevolucao(id)}
              onSelectForEdit={setEditingDevolucao}
              onClearEditing={() => setEditingDevolucao(null)}
            />
          )}

          {activeSection === 'saida' && (
            <SaidaView
              db={db}
              prefillPatrimonio={prefillSaidaPatrimonio}
              editingSaida={editingSaida}
              onSaveSaida={handleSaveSaida}
              onDeleteSaida={(id) => void handleDeleteSaida(id)}
              onSelectForEdit={setEditingSaida}
              onClearEditing={() => setEditingSaida(null)}
              onNotify={showToast}
            />
          )}

          {activeSection === 'protocoloEnvio' && (
            <ProtocoloEnvioView
              db={db}
              currentUser={currentUser}
              editingProtocolo={editingProtocoloEnvio}
              onSaveProtocolo={handleSaveProtocoloEnvio}
              onDeleteProtocolo={(id) => void handleDeleteProtocoloEnvio(id)}
              onSelectForEdit={setEditingProtocoloEnvio}
              onClearEditing={() => setEditingProtocoloEnvio(null)}
              onNotify={showToast}
            />
          )}

          {activeSection === 'assistencias' && (
            <AssistenciasView
              db={db}
              prefillPatrimonio={prefillAssistenciaPatrimonio}
              editingAssistencia={editingAssistencia}
              onSaveAssistencia={handleSaveAssistencia}
              onDeleteAssistencia={(id) => void handleDeleteAssistencia(id)}
              onSelectForEdit={setEditingAssistencia}
              onClearEditing={() => setEditingAssistencia(null)}
              onSendToSaida={(patrimonio) => {
                setEditingSaida(null);
                setPrefillSaidaPatrimonio(patrimonio);
                setActiveSection('saida');
              }}
            />
          )}

          {activeSection === 'orcamentos' && (
            <OrcamentosView
              db={db}
              editingOrcamento={editingOrcamento}
              onSaveOrcamento={handleSaveOrcamento}
              onToggleChecklist={(id, field) => void handleToggleOrcamentoChecklist(id, field)}
              onDeleteOrcamento={(id) => void handleDeleteOrcamento(id)}
              onSelectForEdit={setEditingOrcamento}
              onClearEditing={() => setEditingOrcamento(null)}
            />
          )}

          {activeSection === 'pesquisa' && (
            <GlobalSearchView
              db={db}
              query={globalQuery}
              onChangeQuery={setGlobalQuery}
              onOpenMatch={handleOpenSearchMatch}
            />
          )}

          {activeSection === 'usuarios' && currentUser.role === 'master' && (
            <UsersAdminView
              users={db.users}
              currentUser={currentUser}
              authToken={authToken}
              onNotify={showToast}
              onCreateUser={handleAdminCreateUser}
              onToggleBlockUser={(id) => void handleToggleBlockUser(id)}
              onAdminChangePassword={handleAdminChangePassword}
              onAdminRemovePassword={(id) => void handleAdminRemovePassword(id)}
              onDeleteUser={(id) => void handleDeleteUser(id)}
            />
          )}
        </main>
      </div>

      {toast && (
        <div
          role="status"
          className="no-print fixed bottom-5 right-5 z-50 flex items-center gap-2.5 rounded-lg border border-red-800 bg-red-900 px-4 py-3 text-sm font-medium text-white shadow-lg"
        >
          <CheckCircle2 className="h-4 w-4 text-emerald-300 shrink-0" />
          <span>{toast}</span>
          <button
            type="button"
            onClick={() => setToast(null)}
            aria-label="Fechar aviso"
            className="ml-2 rounded p-0.5 text-red-200 hover:text-white"
          >
            <X className="h-3.5 w-3.5" />
          </button>
        </div>
      )}
    </div>
  );
}
