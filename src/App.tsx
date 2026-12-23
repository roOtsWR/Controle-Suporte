import React, { useEffect, useMemo, useRef, useState } from 'react';
import { onAuthStateChanged, signInWithPopup, signOut, User } from 'firebase/auth';
import { CheckCircle2, X } from 'lucide-react';
import { AssistenciasView } from './components/AssistenciasView';
import { AuthGate } from './components/AuthGate';
import { DashboardView } from './components/DashboardView';
import { DevolucaoView } from './components/DevolucaoView';
import { EntradaView } from './components/EntradaView';
import { GlobalSearchView } from './components/GlobalSearchView';
import { getTourStorageKey, OnboardingTour } from './components/OnboardingTour';
import { OrcamentosView } from './components/OrcamentosView';
import { PrefillProtocoloItem, ProtocoloEnvioView } from './components/ProtocoloEnvioView';
import { SaidaView } from './components/SaidaView';
import { Sidebar } from './components/Sidebar';
import { TopBar } from './components/TopBar';
import { UsersAdminView } from './components/UsersAdminView';
import { STATUS_LABELS } from './constants/catalogs';
import {
  auth,
  googleProvider,
  isMasterGoogleUser,
  isVerifiedGoogleUser,
} from './firebase';
import {
  checkIsUserBlocked,
  CollaboratorProfileDoc,
  deleteAssistenciaCloud,
  deleteCollaboratorProfile,
  deleteDevolucaoCloud,
  deleteEntradaCloud,
  deleteEtiquetaPrintLogCloud,
  deleteOrcamentoCloud,
  deleteProtocoloEnvioCloud,
  deleteSaidaCloud,
  saveAssistenciaCloud,
  saveDevolucaoCloud,
  saveDevolucoesBatchCloud,
  saveEntradaCloud,
  saveEntradasBatchCloud,
  saveEtiquetasPrintLogCloud,
  saveOrcamentoCloud,
  saveProtocoloEnvioCloud,
  saveSaidaCloud,
  setCollaboratorBlocked,
  subscribeToCloudCollections,
  toggleOrcamentoChecklistCloud,
  uploadFullDatabaseToCloud,
  upsertCollaboratorProfile,
} from './services/firestoreSync';
import { EtiquetaItem } from './services/pimaco6180';
import { EMPTY_DATABASE, getEntradaStatus } from './services/storage';
import { useThemeMode } from './services/theme';
import {
  AppDatabase,
  AppSection,
  AppUser,
  AssistenciaRecord,
  DevolucaoMaterial,
  EntradaMaterial,
  EtiquetaPrintAcao,
  EtiquetaPrintMotivo,
  GlobalSearchMatch,
  OrcamentoRecord,
  ProtocoloEnvioRecord,
  SaidaMaterial,
} from './types/inventory';

function mapCollaboratorsToUsers(
  collaborators: CollaboratorProfileDoc[],
  blockedIds: Set<string>
): AppUser[] {
  return collaborators.map((c) => ({
    id: c.id,
    username: c.displayName || 'Colaborador',
    passwordHash: '',
    role: c.role === 'master' ? 'master' : 'user',
    blocked: c.role === 'master' ? false : blockedIds.has(c.id),
    passwordResetRequired: false,
    createdAt: c.createdAt,
    lastLoginAt: c.lastLoginAt,
  }));
}

export default function App() {
  const [db, setDb] = useState<AppDatabase>({ ...EMPTY_DATABASE, users: [] });
  const [collaborators, setCollaborators] = useState<CollaboratorProfileDoc[]>([]);
  const [blockedIds, setBlockedIds] = useState<Set<string>>(() => new Set());

  const [firebaseUser, setFirebaseUser] = useState<User | null>(null);
  const [authReady, setAuthReady] = useState(false);
  const [syncReady, setSyncReady] = useState(false);
  const [authError, setAuthError] = useState('');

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
  const [prefillOrcamentoAssistencia, setPrefillOrcamentoAssistencia] =
    useState<AssistenciaRecord | null>(null);
  const [prefillProtocoloItem, setPrefillProtocoloItem] =
    useState<PrefillProtocoloItem | null>(null);

  const [tourOpen, setTourOpen] = useState(false);
  const [tourStepIndex, setTourStepIndex] = useState(0);
  const autoTourCheckedUserRef = useRef<string | null>(null);

  const [toast, setToast] = useState<string | null>(null);
  const toastTimerRef = useRef<number | null>(null);

  const showToast = (message: string) => {
    setToast(message);
    if (toastTimerRef.current !== null) {
      window.clearTimeout(toastTimerRef.current);
    }
    toastTimerRef.current = window.setTimeout(() => {
      setToast((prev) => (prev === message ? null : prev));
    }, 3800);
  };

  useEffect(() => {
    return () => {
      if (toastTimerRef.current !== null) {
        window.clearTimeout(toastTimerRef.current);
      }
    };
  }, []);

  useEffect(() => {
    if (activeSection !== 'orcamentos' && prefillOrcamentoAssistencia) {
      setPrefillOrcamentoAssistencia(null);
    }
    if (activeSection !== 'assistencias' && prefillAssistenciaPatrimonio) {
      setPrefillAssistenciaPatrimonio('');
    }
    if (activeSection !== 'saida' && prefillSaidaPatrimonio) {
      setPrefillSaidaPatrimonio('');
    }
    if (activeSection !== 'protocoloEnvio' && prefillProtocoloItem) {
      setPrefillProtocoloItem(null);
    }
  }, [
    activeSection,
    prefillOrcamentoAssistencia,
    prefillAssistenciaPatrimonio,
    prefillSaidaPatrimonio,
    prefillProtocoloItem,
  ]);

  // Auth readiness & profile sync
  useEffect(() => {
    let active = true;
    const unsub = onAuthStateChanged(auth, (user) => {
      void (async () => {
        if (!active) return;

        if (!user) {
          setFirebaseUser(null);
          setCollaborators([]);
          setBlockedIds(new Set());
          setDb({ ...EMPTY_DATABASE, users: [] });
          setSyncReady(false);
          setAuthReady(true);
          return;
        }

        if (!isVerifiedGoogleUser(user)) {
          setAuthError('Sua conta Google precisa ter um e-mail verificado para acessar o aplicativo.');
          await signOut(auth);
          setFirebaseUser(null);
          setAuthReady(true);
          return;
        }

        try {
          const blocked = await checkIsUserBlocked(user);
          if (!active) return;
          if (blocked) {
            setAuthError('Seu acesso foi bloqueado pelo administrador Master.');
            await signOut(auth);
            setFirebaseUser(null);
            setAuthReady(true);
            return;
          }

          await upsertCollaboratorProfile(user);
          if (!active) return;

          setAuthError('');
          setFirebaseUser(user);
          setAuthReady(true);
        } catch (err) {
          if (!active) return;
          console.error('Erro ao validar sessão Google:', err);
          setAuthError(
            'Não foi possível validar sua conta no banco de dados. Tente novamente em instantes.'
          );
          await signOut(auth);
          setFirebaseUser(null);
          setAuthReady(true);
        }
      })();
    });

    return () => {
      active = false;
      unsub();
    };
  }, []);

  const isMaster = useMemo(() => isMasterGoogleUser(firebaseUser), [firebaseUser]);

  const currentUser: AppUser | null = useMemo(() => {
    if (!firebaseUser) return null;
    const displayName =
      firebaseUser.displayName?.trim() || firebaseUser.email?.split('@')[0] || 'Colaborador';
    return {
      id: firebaseUser.uid,
      username: displayName,
      passwordHash: '',
      role: isMaster ? 'master' : 'user',
      blocked: false,
      passwordResetRequired: false,
      createdAt: firebaseUser.metadata.creationTime || new Date().toISOString(),
      lastLoginAt: firebaseUser.metadata.lastSignInTime || new Date().toISOString(),
    };
  }, [firebaseUser, isMaster]);

  // Keep db.users synchronized with collaborators + blockedIds
  useEffect(() => {
    setDb((prev) => ({
      ...prev,
      users: mapCollaboratorsToUsers(collaborators, blockedIds),
    }));
  }, [collaborators, blockedIds]);

  // Real-time Firestore subscriptions across all collaborators
  useEffect(() => {
    if (!authReady || !firebaseUser) return;

    const unsubscribe = subscribeToCloudCollections({
      currentUid: firebaseUser.uid,
      isMaster,
      onData: (partial) => {
        if (partial.collaborators) {
          setCollaborators(partial.collaborators);
        }
        if (partial.blockedIds) {
          setBlockedIds(partial.blockedIds);
        }
        setDb((prev) => ({
          ...prev,
          ...(partial.entradas !== undefined ? { entradas: partial.entradas } : {}),
          ...(partial.devolucoes !== undefined ? { devolucoes: partial.devolucoes } : {}),
          ...(partial.saidas !== undefined ? { saidas: partial.saidas } : {}),
          ...(partial.protocolosEnvio !== undefined
            ? { protocolosEnvio: partial.protocolosEnvio }
            : {}),
          ...(partial.assistencias !== undefined ? { assistencias: partial.assistencias } : {}),
          ...(partial.orcamentos !== undefined ? { orcamentos: partial.orcamentos } : {}),
          ...(partial.historico !== undefined ? { historico: partial.historico } : {}),
          ...(partial.etiquetasImpressas !== undefined
            ? { etiquetasImpressas: partial.etiquetasImpressas }
            : {}),
        }));
      },
      onBlockedSelf: () => {
        setAuthError('Seu acesso foi bloqueado pelo administrador Master.');
        void signOut(auth);
      },
      onRemoteUpdate: (msg) => {
        showToast(msg);
      },
      onReady: () => {
        setSyncReady(true);
      },
    });

    return unsubscribe;
  }, [authReady, firebaseUser?.uid, isMaster]);

  useEffect(() => {
    if (activeSection === 'usuarios' && !isMaster) {
      setActiveSection('dashboard');
    }
  }, [activeSection, isMaster]);

  // Auto-open guided tour on first access for the logged-in user
  useEffect(() => {
    if (!authReady || !syncReady || !currentUser) return;
    if (autoTourCheckedUserRef.current === currentUser.id) return;
    autoTourCheckedUserRef.current = currentUser.id;
    try {
      const seen = window.localStorage.getItem(getTourStorageKey(currentUser.id));
      if (seen !== '1') {
        setTourStepIndex(0);
        setTourOpen(true);
      }
    } catch {
      // Ignore storage access restrictions
    }
  }, [authReady, syncReady, currentUser?.id]);

  const handleCloseTour = () => {
    setTourOpen(false);
    if (currentUser) {
      try {
        window.localStorage.setItem(getTourStorageKey(currentUser.id), '1');
      } catch {
        // Ignore storage access restrictions
      }
    }
  };

  const handleOpenTour = () => {
    const sectionStepMap: Partial<Record<AppSection, number>> = {
      dashboard: 0,
      entrada: 2,
      devolucao: 3,
      assistencias: 4,
      orcamentos: 5,
      saida: 6,
      protocoloEnvio: 7,
      pesquisa: 8,
    };
    const initialIdx = sectionStepMap[activeSection] ?? 0;
    setTourStepIndex(initialIdx);
    setTourOpen(true);
  };

  const handleGoogleSignIn = async (): Promise<{ ok: boolean; error?: string }> => {
    setAuthError('');
    try {
      const cred = await signInWithPopup(auth, googleProvider);
      if (!isVerifiedGoogleUser(cred.user)) {
        await signOut(auth);
        return {
          ok: false,
          error: 'A conta Google selecionada não possui e-mail verificado.',
        };
      }
      const blocked = await checkIsUserBlocked(cred.user);
      if (blocked) {
        await signOut(auth);
        return {
          ok: false,
          error: 'Seu acesso foi bloqueado pelo administrador Master.',
        };
      }
      const name = cred.user.displayName?.trim() || cred.user.email?.split('@')[0] || 'Colaborador';
      showToast(`Bem-vindo, ${name}! Seus dados estão sincronizados na nuvem.`);
      return { ok: true };
    } catch (err) {
      const code = (err as { code?: string })?.code || '';
      if (code === 'auth/popup-closed-by-user' || code === 'auth/cancelled-popup-request') {
        return { ok: false, error: 'Login cancelado. Clique em "Entrar com Google" para tentar novamente.' };
      }
      if (code === 'auth/popup-blocked') {
        return {
          ok: false,
          error: 'O navegador bloqueou a janela de login do Google. Permita pop-ups para este site e tente novamente.',
        };
      }
      console.error('Erro no login Google:', err);
      return { ok: false, error: 'Não foi possível entrar com o Google. Tente novamente.' };
    }
  };

  const handleLogout = async () => {
    autoTourCheckedUserRef.current = null;
    setTourOpen(false);
    setEditingEntrada(null);
    setEditingDevolucao(null);
    setEditingSaida(null);
    setEditingProtocoloEnvio(null);
    setEditingAssistencia(null);
    setEditingOrcamento(null);
    setActiveSection('dashboard');
    await signOut(auth);
  };

  const handleToggleBlockUser = async (userId: string) => {
    if (!currentUser || !isMaster) return;
    const target = db.users.find((u) => u.id === userId);
    if (!target || target.role === 'master') return;

    const nextBlocked = !target.blocked;
    await setCollaboratorBlocked(userId, nextBlocked, currentUser.id);
    showToast(
      nextBlocked
        ? `Colaborador ${target.username} bloqueado.`
        : `Colaborador ${target.username} desbloqueado.`
    );
  };

  const handleDeleteUser = async (userId: string) => {
    if (!isMaster) return;
    const target = db.users.find((u) => u.id === userId);
    if (!target || target.role === 'master') return;
    await deleteCollaboratorProfile(userId);
    showToast(`Perfil de ${target.username} removido da lista.`);
  };

  const handleSaveEntrada = async (
    data: Omit<EntradaMaterial, 'id' | 'createdAt' | 'updatedAt'> & {
      confirmComputerReassignment?: boolean;
    },
    editingId?: string
  ): Promise<{ ok: boolean; error?: string }> => {
    if (!currentUser) return { ok: false, error: 'Sessão expirada.' };
    const editingTarget = editingId
      ? db.entradas.find((e) => e.id === editingId) ?? editingEntrada
      : null;

    const res = await saveEntradaCloud(
      db,
      data,
      currentUser.username,
      currentUser.id,
      editingTarget
    );
    if (!res.ok) return res;

    if (editingId) {
      setEditingEntrada(null);
      showToast('Entrada de material atualizada na nuvem.');
    } else {
      showToast('Entrada de material salva e compartilhada em tempo real.');
    }
    return { ok: true };
  };

  const handleSaveEntradasBatch = async (
    items: (Omit<EntradaMaterial, 'id' | 'createdAt' | 'updatedAt'> & {
      confirmComputerReassignment?: boolean;
    })[]
  ): Promise<{ ok: boolean; error?: string }> => {
    if (!currentUser) return { ok: false, error: 'Sessão expirada.' };
    const res = await saveEntradasBatchCloud(db, items, currentUser.username, currentUser.id);
    if (!res.ok) return res;

    const proto = items[0]?.protocoloEntrada || '';
    showToast(
      `${items.length} ${items.length === 1 ? 'item salvo' : 'itens salvos'} no protocolo ${proto} e compartilhados em tempo real.`
    );
    return { ok: true };
  };

  const handleDeleteEntrada = async (id: string) => {
    if (!currentUser) return;
    const target = db.entradas.find((e) => e.id === id);
    if (!target) return;
    await deleteEntradaCloud(target, currentUser.username, currentUser.id);
    if (editingEntrada?.id === id) setEditingEntrada(null);
    showToast('Registro de entrada excluído.');
  };

  const handleSaveDevolucao = async (
    data: Omit<DevolucaoMaterial, 'id' | 'createdAt' | 'updatedAt'>,
    editingId?: string
  ): Promise<{ ok: boolean; error?: string }> => {
    if (!currentUser) return { ok: false, error: 'Sessão expirada.' };
    const editingTarget = editingId
      ? db.devolucoes.find((d) => d.id === editingId) ?? editingDevolucao
      : null;

    const res = await saveDevolucaoCloud(
      db,
      data,
      currentUser.username,
      currentUser.id,
      editingTarget
    );
    if (!res.ok) return res;

    if (editingId) {
      setEditingDevolucao(null);
      showToast('Devolução atualizada na nuvem.');
    } else {
      showToast('Devolução salva e compartilhada em tempo real.');
    }
    return { ok: true };
  };

  const handleSaveDevolucoesBatch = async (
    items: Omit<DevolucaoMaterial, 'id' | 'createdAt' | 'updatedAt'>[]
  ): Promise<{ ok: boolean; error?: string }> => {
    if (!currentUser) return { ok: false, error: 'Sessão expirada.' };
    const res = await saveDevolucoesBatchCloud(db, items, currentUser.username, currentUser.id);
    if (!res.ok) return res;

    const proto = items[0]?.protocoloDevolucao || '';
    showToast(
      `${items.length} ${items.length === 1 ? 'item salvo' : 'itens salvos'} na devolução ${proto} e compartilhados em tempo real.`
    );
    return { ok: true };
  };

  const handleDeleteDevolucao = async (id: string) => {
    if (!currentUser) return;
    const target = db.devolucoes.find((d) => d.id === id);
    if (!target) return;
    await deleteDevolucaoCloud(target, currentUser.username, currentUser.id);
    if (editingDevolucao?.id === id) setEditingDevolucao(null);
    showToast('Registro de devolução excluído.');
  };

  const handleSaveSaida = async (
    data: Omit<SaidaMaterial, 'id' | 'createdAt' | 'updatedAt'>,
    editingId?: string
  ): Promise<{ ok: boolean; error?: string }> => {
    if (!currentUser) return { ok: false, error: 'Sessão expirada.' };
    const editingTarget = editingId
      ? db.saidas.find((s) => s.id === editingId) ?? editingSaida
      : null;

    const res = await saveSaidaCloud(data, currentUser.username, currentUser.id, editingTarget);
    if (!res.ok) return res;

    if (editingId) {
      setEditingSaida(null);
      showToast('Saída de material atualizada.');
    } else {
      setPrefillSaidaPatrimonio('');
      showToast('Saída salva! Status atualizado para Concluído para toda a equipe.');
    }
    return { ok: true };
  };

  const handleDeleteSaida = async (id: string) => {
    if (!currentUser) return;
    const target = db.saidas.find((s) => s.id === id);
    if (!target) return;
    await deleteSaidaCloud(target, currentUser.username, currentUser.id);
    if (editingSaida?.id === id) setEditingSaida(null);
    showToast('Registro de saída excluído.');
  };

  const handleLogEtiquetasPrinted = async (
    items: EtiquetaItem[],
    acao: EtiquetaPrintAcao,
    motivo: EtiquetaPrintMotivo
  ) => {
    if (!currentUser || items.length === 0) return;
    await saveEtiquetasPrintLogCloud(items, acao, motivo, currentUser.username, currentUser.id);
  };

  const handleDeleteEtiquetaLog = async (id: string) => {
    if (!currentUser || !isMaster) return;
    await deleteEtiquetaPrintLogCloud(id);
    showToast('Registro de impressão removido.');
  };

  const handleSaveProtocoloEnvio = async (
    data: Omit<ProtocoloEnvioRecord, 'id' | 'createdAt' | 'updatedAt'>,
    editingId?: string
  ): Promise<{ ok: boolean; error?: string }> => {
    if (!currentUser) return { ok: false, error: 'Sessão expirada.' };
    const editingTarget = editingId
      ? db.protocolosEnvio.find((p) => p.id === editingId) ?? editingProtocoloEnvio
      : null;

    const res = await saveProtocoloEnvioCloud(
      db,
      data,
      currentUser.username,
      currentUser.id,
      editingTarget
    );
    if (!res.ok) return res;

    if (editingId) {
      setEditingProtocoloEnvio(null);
      showToast('Protocolo de envio atualizado na nuvem.');
    } else {
      showToast('Protocolo de envio salvo e compartilhado em tempo real.');
    }
    return { ok: true };
  };

  const handleDeleteProtocoloEnvio = async (id: string) => {
    if (!currentUser) return;
    const target = db.protocolosEnvio.find((p) => p.id === id);
    if (!target) return;
    await deleteProtocoloEnvioCloud(target, currentUser.username, currentUser.id);
    if (editingProtocoloEnvio?.id === id) setEditingProtocoloEnvio(null);
    showToast('Protocolo de envio excluído.');
  };

  const handleSaveAssistencia = async (
    data: Omit<AssistenciaRecord, 'id' | 'createdAt' | 'updatedAt'>,
    editingId?: string
  ): Promise<{ ok: boolean; error?: string }> => {
    if (!currentUser) return { ok: false, error: 'Sessão expirada.' };
    const editingTarget = editingId
      ? db.assistencias.find((a) => a.id === editingId) ?? editingAssistencia
      : null;

    const res = await saveAssistenciaCloud(
      data,
      currentUser.username,
      currentUser.id,
      editingTarget
    );
    if (!res.ok) return res;

    if (editingId) {
      setEditingAssistencia(null);
      showToast('Assistência atualizada na nuvem.');
    } else {
      setPrefillAssistenciaPatrimonio('');
      showToast('Assistência salva! Status atualizado para toda a equipe.');
    }
    return { ok: true };
  };

  const handleDeleteAssistencia = async (id: string) => {
    if (!currentUser) return;
    const target = db.assistencias.find((a) => a.id === id);
    if (!target) return;
    await deleteAssistenciaCloud(target, currentUser.username, currentUser.id);
    if (editingAssistencia?.id === id) setEditingAssistencia(null);
    showToast('Registro de assistência excluído.');
  };

  const handleSaveOrcamento = async (
    data: Omit<OrcamentoRecord, 'id' | 'createdAt' | 'updatedAt'>,
    editingId?: string
  ): Promise<{ ok: boolean; error?: string; syncedAssistencia?: boolean }> => {
    if (!currentUser) return { ok: false, error: 'Sessão expirada.' };
    const editingTarget = editingId
      ? db.orcamentos.find((o) => o.id === editingId) ?? editingOrcamento
      : null;

    const res = await saveOrcamentoCloud(
      db,
      data,
      currentUser.username,
      currentUser.id,
      editingTarget
    );
    if (!res.ok) return res;

    if (editingId) {
      setEditingOrcamento(null);
      showToast(
        res.syncedAssistencia
          ? 'Orçamento atualizado e OS/Valor sincronizados na Assistência.'
          : 'Orçamento atualizado.'
      );
    } else {
      showToast(
        res.syncedAssistencia
          ? 'Orçamento cadastrado e OS/Valor preenchidos automaticamente na Assistência.'
          : 'Orçamento cadastrado e compartilhado em tempo real.'
      );
    }
    return res;
  };

  const handleToggleOrcamentoChecklist = async (
    id: string,
    field: 'enviadoEmail' | 'autorizadoRegional' | 'autorizadoFornecedor'
  ) => {
    if (!currentUser) return;
    const target = db.orcamentos.find((o) => o.id === id);
    if (!target) return;
    await toggleOrcamentoChecklistCloud(target, field, currentUser.username, currentUser.id);
  };

  const handleDeleteOrcamento = async (id: string) => {
    if (!currentUser) return;
    const target = db.orcamentos.find((o) => o.id === id);
    if (!target) return;
    await deleteOrcamentoCloud(target, currentUser.username, currentUser.id);
    if (editingOrcamento?.id === id) setEditingOrcamento(null);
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
    if (!currentUser || !isMaster) return;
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
    if (!currentUser || !isMaster) return;
    const reader = new FileReader();
    reader.onload = async () => {
      try {
        const parsed = JSON.parse(String(reader.result)) as Partial<AppDatabase>;
        if (!Array.isArray(parsed.entradas)) {
          showToast('Arquivo de backup inválido.');
          return;
        }
        await uploadFullDatabaseToCloud(parsed, currentUser.id);
        showToast('Backup restaurado no banco compartilhado na nuvem.');
      } catch {
        showToast('Não foi possível restaurar o arquivo JSON.');
      }
    };
    reader.readAsText(file);
  };

  const handleExportCSV = () => {
    if (!currentUser || !isMaster) return;
    const headers = [
      'Patrimonio',
      'Numero de Serie',
      'Nome do Computador',
      'Protocolo Entrada',
      'Data de Entrada',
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
        e.numeroSerie || '',
        e.nomeComputador || '',
        e.protocoloEntrada,
        e.dataEntrada || e.createdAt.slice(0, 10),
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
        d.numeroSerie || '',
        '',
        d.protocoloDevolucao,
        d.createdAt.slice(0, 10),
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
    showToast('Planilha CSV de Entradas e Devoluções baixada com sucesso.');
  };

  const handleExportOrcamentosCSV = () => {
    if (!currentUser || !isMaster) return;
    const headers = [
      'Data',
      'Tipo de Ordem',
      'Numero Ordem',
      'Cotacao',
      'Unidade',
      'CNPJ',
      'Setor',
      'Fornecedor',
      'Solicitante',
      'Responsavel',
      'Patrimonio',
      'Numero de Serie',
      'Itens',
      'Frete',
      'Valor Total',
      'Status Atual',
      'Enviado Email',
      'Autorizado Regional',
      'Autorizado Fornecedor',
      'Criado Por',
      'Editado Por',
    ];
    const escapeCSV = (v: string) => `"${(v || '').replace(/"/g, '""')}"`;
    const rows = db.orcamentos.map((o) => {
      const statusAtual = o.autorizadoFornecedor
        ? 'Autorizado'
        : o.autorizadoRegional
          ? 'Liberar Fornecedor'
          : o.enviadoEmail
            ? 'Aguardando Regional'
            : 'Aguardando Envio';
      const itensResumo =
        o.itens && o.itens.length > 0
          ? o.itens
              .map(
                (it, idx) =>
                  `${idx + 1}. ${it.quantidade || '1'}x ${it.descricao || '—'}${it.subtotal ? ` (${it.subtotal})` : ''}`
              )
              .join(' | ')
          : o.descricao || '';
      return [
        o.data,
        o.tipoOrdem || 'Ordem de Serviço',
        o.ordemServico,
        o.cotacaoNumero,
        o.unidade || '',
        o.cnpj || '',
        o.setor || '',
        o.fornecedor,
        o.solicitante || '',
        o.responsavel || '',
        o.patrimonio || '',
        o.numeroSerie || '',
        itensResumo,
        o.frete || '',
        o.valor,
        statusAtual,
        o.enviadoEmail ? 'Sim' : 'Não',
        o.autorizadoRegional ? 'Sim' : 'Não',
        o.autorizadoFornecedor ? 'Sim' : 'Não',
        o.createdBy || '',
        o.updatedBy || '',
      ];
    });
    const csvContent =
      '\uFEFF' + [headers, ...rows].map((row) => row.map(escapeCSV).join(';')).join('\n');
    const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `orcamentos-antares-${new Date().toISOString().slice(0, 10)}.csv`;
    a.click();
    URL.revokeObjectURL(url);
    showToast('Planilha CSV de Orçamentos baixada com sucesso.');
  };

  const handleExportAssistenciasCSV = () => {
    if (!currentUser || !isMaster) return;
    const headers = [
      'Patrimonio',
      'Numero de Serie',
      'Equipamento',
      'Unidade',
      'Setor',
      'Data Envio',
      'Assistencia Tecnica',
      'Ordem de Servico',
      'Valor Servico',
      'Descricao Servico',
      'Data Autorizacao',
      'Data Recebimento',
      'Situacao Conserto',
      'Situacao Servico',
      'Criado Por',
      'Editado Por',
    ];
    const escapeCSV = (v: string) => `"${(v || '').replace(/"/g, '""')}"`;
    const rows = db.assistencias.map((a) => [
      a.patrimonio,
      a.numeroSerie || '',
      a.equipamento,
      a.unidade,
      a.setor,
      a.dataEnvio,
      a.assistenciaTecnica,
      a.ordemServico,
      a.valorServico,
      a.descricaoServico,
      a.dataAutorizacao,
      a.dataRecebimento,
      a.situacaoConserto,
      a.situacaoServico,
      a.createdBy || '',
      a.updatedBy || '',
    ]);
    const csvContent =
      '\uFEFF' + [headers, ...rows].map((row) => row.map(escapeCSV).join(';')).join('\n');
    const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `assistencias-antares-${new Date().toISOString().slice(0, 10)}.csv`;
    a.click();
    URL.revokeObjectURL(url);
    showToast('Planilha CSV de Assistências baixada com sucesso.');
  };

  if (!authReady || (firebaseUser && !syncReady)) {
    return (
      <div className="min-h-screen bg-slate-200 dark:bg-neutral-950 flex items-center justify-center px-4">
        <div className="text-center space-y-2">
          <div className="mx-auto h-8 w-8 animate-spin rounded-full border-2 border-salta-700 border-t-transparent" />
          <p className="text-xs font-medium text-slate-600 dark:text-neutral-400">
            Conectando ao banco de dados na nuvem...
          </p>
        </div>
      </div>
    );
  }

  if (!currentUser || !firebaseUser) {
    return (
      <>
        <AuthGate
          themeMode={themeMode}
          onChangeThemeMode={setThemeMode}
          externalError={authError}
          onGoogleSignIn={handleGoogleSignIn}
        />
        {toast && (
          <div
            role="status"
            className="no-print fixed bottom-5 right-5 z-50 flex items-center gap-2.5 rounded-lg border border-salta-800 bg-salta-900 px-4 py-3 text-sm font-medium text-white shadow-lg"
          >
            <CheckCircle2 className="h-4 w-4 text-salta-mint shrink-0" />
            <span>{toast}</span>
            <button
              type="button"
              onClick={() => setToast(null)}
              aria-label="Fechar aviso"
              className="ml-2 rounded p-0.5 text-salta-200 hover:text-white"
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
        onLogout={() => void handleLogout()}
        mobileOpen={mobileMenuOpen}
        onCloseMobile={() => setMobileMenuOpen(false)}
        onExportJSON={handleExportJSON}
        onImportJSON={handleImportJSON}
        onExportCSV={handleExportCSV}
        onExportOrcamentosCSV={handleExportOrcamentosCSV}
        onExportAssistenciasCSV={handleExportAssistenciasCSV}
      />

      <div className="flex-1 flex flex-col min-w-0 print:block">
        <TopBar
          activeSection={activeSection}
          globalQuery={globalQuery}
          onChangeGlobalQuery={setGlobalQuery}
          onOpenSearch={() => setActiveSection('pesquisa')}
          onOpenMobileMenu={() => setMobileMenuOpen(true)}
          onNewEntrada={() => {
            setEditingEntrada(null);
            setActiveSection('entrada');
          }}
          themeMode={themeMode}
          onChangeThemeMode={setThemeMode}
          onOpenTour={handleOpenTour}
        />

        <main className="flex-1 px-4 py-6 sm:px-6 lg:px-8 max-w-[1440px] w-full mx-auto print:p-0 print:max-w-none">
          {activeSection === 'dashboard' && (
            <DashboardView
              db={db}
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
              isMaster={isMaster}
              onSaveSaida={handleSaveSaida}
              onDeleteSaida={(id) => void handleDeleteSaida(id)}
              onSelectForEdit={setEditingSaida}
              onClearEditing={() => setEditingSaida(null)}
              onLogEtiquetasPrinted={handleLogEtiquetasPrinted}
              onDeleteEtiquetaLog={(id) => void handleDeleteEtiquetaLog(id)}
              onNotify={showToast}
              onSendToProtocolo={(saida) => {
                setEditingProtocoloEnvio(null);
                setPrefillProtocoloItem({
                  material: saida.equipamento,
                  configuracao: saida.descricao,
                  servicoExecutado: saida.servicoExecutado,
                  numeroPatrimonio: saida.patrimonio || saida.numeroSerie || '',
                  sedeDestino: saida.unidade,
                });
                setActiveSection('protocoloEnvio');
              }}
            />
          )}

          {activeSection === 'protocoloEnvio' && (
            <ProtocoloEnvioView
              db={db}
              currentUser={currentUser}
              editingProtocolo={editingProtocoloEnvio}
              prefillItem={prefillProtocoloItem}
              onClearPrefillItem={() => setPrefillProtocoloItem(null)}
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
              onSendToOrcamento={(assistencia) => {
                setEditingOrcamento(null);
                setPrefillOrcamentoAssistencia(assistencia);
                setActiveSection('orcamentos');
              }}
            />
          )}

          {activeSection === 'orcamentos' && (
            <OrcamentosView
              db={db}
              currentUser={currentUser}
              editingOrcamento={editingOrcamento}
              prefillAssistencia={prefillOrcamentoAssistencia}
              onClearPrefillAssistencia={() => setPrefillOrcamentoAssistencia(null)}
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

          {activeSection === 'usuarios' && isMaster && (
            <UsersAdminView
              users={db.users}
              currentUser={currentUser}
              onToggleBlockUser={(id) => void handleToggleBlockUser(id)}
              onDeleteUser={(id) => void handleDeleteUser(id)}
            />
          )}
        </main>
      </div>

      <OnboardingTour
        open={tourOpen}
        stepIndex={tourStepIndex}
        isMaster={isMaster}
        onChangeStepIndex={setTourStepIndex}
        onNavigateSection={setActiveSection}
        onClose={handleCloseTour}
      />

      {toast && (
        <div
          role="status"
          className="no-print fixed bottom-5 right-5 z-50 flex items-center gap-2.5 rounded-lg border border-salta-800 bg-salta-900 px-4 py-3 text-sm font-medium text-white shadow-lg"
        >
          <CheckCircle2 className="h-4 w-4 text-salta-mint shrink-0" />
          <span>{toast}</span>
          <button
            type="button"
            onClick={() => setToast(null)}
            aria-label="Fechar aviso"
            className="ml-2 rounded p-0.5 text-salta-200 hover:text-white"
          >
            <X className="h-3.5 w-3.5" />
          </button>
        </div>
      )}
    </div>
  );
}
