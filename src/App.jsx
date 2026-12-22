import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { supabase } from "./supabase";

import Login from "./pages/Login";
import Home from "./pages/Home";
import Radar from "./pages/Radar";
import RadarImovirtual from "./pages/RadarImovirtual";
import AdministracaoDocumentacao from "./pages/AdministracaoDocumentacao";
import Forbidden from "./pages/Forbidden";
import Fluxo from "./pages/Fluxo";
import Dashboard from "./pages/Dashboard";
import LeadsPorTipo from "./pages/LeadsPorTipo";
import LeadsAcompanhamento from "./pages/LeadsAcompanhamento";
import MensagensPadrao from "./pages/MensagensPadrao";
import Servicos from "./pages/Servicos";
import RelatoriosEscalasServico from "./pages/RelatoriosEscalasServico";
import Plantoes from "./pages/Plantoes";
import CalculadoraComissoes from "./pages/CalculadoraComissoes";
import EstoqueNaoPublicitado from "./EstoqueNaoPublicitado";
import FichaLead from "./FichaLead";
import Usuarios from "./pages/Usuarios";
import Logs from "./pages/Logs";
import EmpresasAdmin from "./pages/EmpresasAdmin";
import Marketing from "./pages/Marketing";

import Sidebar from "./components/Sidebar";
import Layout from "./components/Layout";
import {
  authorizeProtectedView,
  isProtectedView,
  getRequiredPermission,
  loadAuthorizationProfileByAuthUserId,
  normalizePermissions,
  reconcilePendingActivation,
  registerUserSession,
  startSessionActivityTracking,
  updateSessionActivity,
  getLastActivityTimestamp,
  expireSessionOnTimeout,
  resolveTransactionalAuthContext,
} from "./modules/auth/services";
import { AuthProvider } from "./modules/auth/context";
import { TenantProvider } from "./modules/tenant";
import { registrarAcessoNegado, registrarLogout, registrarNavegacao } from "./modules/audit/services";
import FeedbackHost from "./components/ui/FeedbackHost";
import { notifyError, notifyInfo } from "./components/ui/feedbackBus";
import { NavigationGuard } from "./shared/navigation";
import useVersionUpdateChecker from "./modules/version/useVersionUpdateChecker";
import { buildCurrentUserWithEmpresa } from "./utils/empresaScope";

/*Pauground Test*/
//import WorkspacePlayground from "./pages/WorkspacePlayground";

const ACTIVE_SESSION_TENANT_KEY = "osflow_active_session_empresa_id";
const ACTIVE_VIEW_STORAGE_KEY = "osflow_active_view";
const COCKPIT_VIEW = "home";
const IDLE_TIMEOUT_MS = 15 * 60 * 1000;
const IDLE_CHECK_INTERVAL_MS = 30 * 1000;
const RESTORABLE_VIEWS = new Set([
  "home",
  "radar",
  "radar_imovirtual",
  "admin_documentacao",
  "empresas_admin",
  "forbidden",
  "fluxo",
  "cadastro",
  "dashboard",
  "quente",
  "morno",
  "frio",
  "leads_acompanhamento",
  "mensagens",
  "servicos",
  "plantoes",
  "relatorios",
  "estoque_np",
  "marketing",
  "usuarios",
  "logs"
]);

function getInitialView() {
  if (typeof window === "undefined") return COCKPIT_VIEW;

  const storedView = window.sessionStorage.getItem(ACTIVE_VIEW_STORAGE_KEY);
  return RESTORABLE_VIEWS.has(storedView) ? storedView : COCKPIT_VIEW;
}

function getPasswordRecoveryUrlContext() {
  return resolveTransactionalAuthContext();
}

export default function App() {
  useVersionUpdateChecker();

  const recoveryUrlContext = useMemo(getPasswordRecoveryUrlContext, []);
  const [isPasswordRecoveryMode, setIsPasswordRecoveryMode] = useState(recoveryUrlContext.isRecovery);
  const [isPasswordActivationMode, setIsPasswordActivationMode] = useState(recoveryUrlContext.isActivation);
  const [recoveryUserId, setRecoveryUserId] = useState(null);
  const [recoveryReady, setRecoveryReady] = useState(false);
  const [recoveryError, setRecoveryError] = useState(null);
  const [user, setUser] = useState(null);
  const [perfil, setPerfil] = useState(null);
  const [authReady, setAuthReady] = useState(false);
  const [authzReady, setAuthzReady] = useState(false);
  const [view, setView] = useState(getInitialView);
  //const [view, setView] = useState("workspace_playground");
  const [sidebarCollapsed, setSidebarCollapsed] = useState(false);
  const [leadSelecionadoId, setLeadSelecionadoId] = useState(null);
  const [radarSelectionRequest, setRadarSelectionRequest] = useState(null);
  const [viewAnteriorFicha, setViewAnteriorFicha] = useState("fluxo");
  const [logsModo, setLogsModo] = useState("geral");
  const [docSelecionado, setDocSelecionado] = useState("arquitetura");
  const [imovelSelectionRequest, setImovelSelectionRequest] = useState(null);
  const [userSelectionRequest, setUserSelectionRequest] = useState(null);
  const [forbiddenState, setForbiddenState] = useState({ requestedView: null, requiredPermission: null });
  const isManualLogoutRef = useRef(false);
  const latestUserRef = useRef(null);
  const latestPerfilRef = useRef(null);
  const sessionInitializedRef = useRef(false);
  const sessionInitializedUserRef = useRef(null);
  
  const hydrationInFlightRef = useRef(null);
  const sessionRegistrationInFlightRef = useRef(null);
  const activityTrackingStartedRef = useRef(false);
  const bootstrapInFlightRef = useRef(false);
  const navigationGuardRef = useRef(null);
  const recoveryPendingRef = useRef(recoveryUrlContext.isRecovery);
  const recoveryModeRef = useRef(recoveryUrlContext.isRecovery);
  const recoveryUserIdRef = useRef(null);
  const recoveryResolvedRef = useRef(false);
  const recoveryEventPromiseRef = useRef(null);
  const recoveryEventResolveRef = useRef(null);

  if (recoveryPendingRef.current && !recoveryEventPromiseRef.current) {
    recoveryEventPromiseRef.current = new Promise((resolve) => {
      recoveryEventResolveRef.current = resolve;
    });
  }

  const requestNavigation = useCallback((navigate, origin = "App") => {
    if (navigationGuardRef.current) {
      navigationGuardRef.current.requestNavigation(navigate, origin);
      return;
    }

    navigate?.();
  }, []);

  const entrarNoCockpit = useCallback((origin) => {
    requestNavigation(() => {
      setLeadSelecionadoId(null);
      setView(COCKPIT_VIEW);
    }, origin);
  }, [requestNavigation]);



  useEffect(() => {
    latestUserRef.current = user;
  }, [user]);

  useEffect(() => {
    latestPerfilRef.current = perfil;
  }, [perfil]);

  useEffect(() => {
    if (typeof window === "undefined") return;

    window.sessionStorage.setItem(ACTIVE_VIEW_STORAGE_KEY, view);
  }, [view]);

  useEffect(() => {
    if (!user) return;

    const intervalId = window.setInterval(async () => {
      console.log("[TIMEOUT][1] Tick");

      console.log("[TIMEOUT][CHECK]", {
        now: Date.now(),
        lastActivity: getLastActivityTimestamp(),
        diff: Date.now() - getLastActivityTimestamp(),
        timeout: IDLE_TIMEOUT_MS,
      });
      if (!sessionInitializedRef.current || !latestUserRef.current) return;

      const lastActivity = getLastActivityTimestamp();
      if (!lastActivity || Date.now() - lastActivity <= IDLE_TIMEOUT_MS) return;

      console.log("[TIMEOUT][2] Expired");
      window.clearInterval(intervalId);

      const actorId = latestUserRef.current?.perfil_id || latestUserRef.current?.id || null;

      console.log("[TIMEOUT][3] Before expireSessionOnTimeout");
      await expireSessionOnTimeout();
      console.log("[TIMEOUT][4] After expireSessionOnTimeout");

      if (actorId) {
        const empresaId = user?.empresa_id || perfil?.empresa_id || user?.user_metadata?.empresa_id || null;
        await registrarNavegacao({
          userId: actorId,
          empresaId,
          acao: "SESSION_TIMEOUT",
          detalhes: "Sessão terminada automaticamente por inatividade."
        });
      }

      notifyInfo("A sua sessão expirou por inatividade.");
      isManualLogoutRef.current = true;

      sessionInitializedRef.current = false;
      sessionInitializedUserRef.current = null;
      activityTrackingStartedRef.current = false;
      sessionRegistrationInFlightRef.current = null;
      hydrationInFlightRef.current = null;

      console.log("[TIMEOUT][5] Before signOut");
      await supabase.auth.signOut();
      console.log("[TIMEOUT][6] After signOut");
    }, IDLE_CHECK_INTERVAL_MS);

    return () => window.clearInterval(intervalId);
  }, [user, perfil?.empresa_id]);

  function reportAuthError(error, origem) {
    console.error(`[${origem}]`, error);
  }



  

  const serializePermissions = useCallback((permissoes) => {
    try {
      return JSON.stringify(permissoes || {});
    } catch (_error) {
      return "{}";
    }
  }, []);

  const isSameUserSession = useCallback((a, b) => {
    if (!a || !b) return false;

    return (
      a.id === b.id &&
      a.auth_user_id === b.auth_user_id &&
      a.perfil_id === b.perfil_id &&
      a.email === b.email &&
      a.expires_at === b.expires_at &&
      (a.user_metadata?.empresa_id || null) === (b.user_metadata?.empresa_id || null) &&
      serializePermissions(a.user_metadata?.permissoes) === serializePermissions(b.user_metadata?.permissoes)
    );
  }, [serializePermissions]);

  const isSameProfile = useCallback((a, b) => {
    if (!a || !b) return false;

    return (
      (a.id || null) === (b.id || null) &&
      (a.auth_user_id || null) === (b.auth_user_id || null) &&
      (a.email || null) === (b.email || null) &&
      (a.empresa_id || null) === (b.empresa_id || null) &&
      (a.ativo ?? true) === (b.ativo ?? true) &&
      serializePermissions(a.permissoes) === serializePermissions(b.permissoes)
    );
  }, [serializePermissions]);

  const montarUsuarioSessao = useCallback((authUser, perfilAtual, expiresAt = null) => {
    const empresaId = perfilAtual?.empresa_id || authUser.user_metadata?.empresa_id || null;

    return {
      id: authUser.id,
      auth_user_id: authUser.id,
      perfil_id: perfilAtual?.id || null,
      empresa_id: empresaId,
      email: authUser.email,
      expires_at: expiresAt,
      user_metadata: {
        nome: perfilAtual?.nome || authUser.user_metadata?.nome || authUser.user_metadata?.full_name || authUser.user_metadata?.name || "",
        apelido: perfilAtual?.apelido || authUser.user_metadata?.apelido || "",
        username: perfilAtual?.username || authUser.user_metadata?.username || authUser.email || "",
        telefone: perfilAtual?.telefone || authUser.user_metadata?.telefone || "",
        perfil: authUser.user_metadata?.perfil || "",
        empresa_id: empresaId,
        permissoes: perfilAtual?.permissoes || authUser.user_metadata?.permissoes || {}
      }
    };
  }, []);

  const restoreEmpresaIdFromStorage = useCallback(() => {
    if (typeof window === "undefined") return null;

    const stored = window.localStorage.getItem(ACTIVE_SESSION_TENANT_KEY);
    const normalized = String(stored || "").trim();
    return normalized || null;
  }, []);

  const reconcilePendingActivationFromSession = useCallback(async (authSession, origem) => {
    const authUser = authSession?.user || null;
    
    if (!authUser?.id) return;

    try {
      const { data: profile, error } = await loadAuthorizationProfileByAuthUserId(authUser);

      if (error || !profile) {
        if (error) {
          reportAuthError(error, `App.${origem}.loadAuthorizationProfileByAuthUserId`);
        }
        return;
      }

      const activationReconciliation = await reconcilePendingActivation(authUser, profile);
      if (activationReconciliation.error) {
        reportAuthError(activationReconciliation.error, `App.${origem}.reconcilePendingActivation`);
      }
    } catch (error) {
      reportAuthError(error, `App.${origem}`);
    }
  }, []);

  const hydrateSessionFromAuth = useCallback(async (authSession, { notifyOnExpired = false } = {}) => {
    const authUser = authSession?.user || null;

    if (!authUser?.id) {
      setUser(null);
      setPerfil(null);
      setAuthzReady(true);
      return { ok: false, reason: "missing_auth_user" };
    }

    setAuthzReady(false);

    try {
      const { data: perfilAtual, error } =
        await loadAuthorizationProfileByAuthUserId(authUser);

      if (error) {
        reportAuthError(error, "App.hydrateSessionFromAuth.loadAuthorizationProfileByAuthUserId");
      }

      if (!perfilAtual) {
        await supabase.auth.signOut();
        setUser(null);
        setPerfil(null);
        if (notifyOnExpired) {
          notifyInfo("Sessão expirada. Faça login novamente.");
        }
        return { ok: false, reason: "missing_profile" };
      }

      const activationReconciliation = await reconcilePendingActivation(authUser, perfilAtual);
      if (activationReconciliation.error) {
        reportAuthError(activationReconciliation.error, "App.hydrateSessionFromAuth.reconcilePendingActivation");
      }

      const perfilResolvido = activationReconciliation.data || perfilAtual;

      if (perfilResolvido.ativo === false) {
        await supabase.auth.signOut();
        setUser(null);
        setPerfil(null);
        notifyError("Utilizador inativo. Contacte um administrador.");
        return { ok: false, reason: "inactive_user" };
      }

      if (perfilResolvido?.empresa_id && typeof window !== "undefined") {
        window.localStorage.setItem(ACTIVE_SESSION_TENANT_KEY, String(perfilResolvido.empresa_id));
      }

      const nextPerfil = { ...perfilResolvido, permissoes: perfilResolvido.permissoes || {} };
      const nextUser = montarUsuarioSessao(authUser, perfilResolvido, authSession?.expires_at || null);
      const profileChanged = !isSameProfile(latestPerfilRef.current, nextPerfil);
      const userChanged = !isSameUserSession(latestUserRef.current, nextUser);

      if (profileChanged) {
        setPerfil(nextPerfil);
      }

      if (userChanged) {
        setUser(nextUser);
      }

      const sessionUserId = authUser.id;
      const sessionEmpresaId = perfilResolvido.empresa_id || null;

      if (
        sessionInitializedRef.current
        && sessionInitializedUserRef.current
        && String(sessionInitializedUserRef.current) === String(authUser.id)
      ) {
        await updateSessionActivity({
          userId: sessionUserId,
          empresaId: sessionEmpresaId,
        });

        if (!activityTrackingStartedRef.current) {
          activityTrackingStartedRef.current = true;
          startSessionActivityTracking({
            userId: sessionUserId,
          });
        }
        return { ok: true, reused: true };
      }

      if (!sessionRegistrationInFlightRef.current) {
        sessionRegistrationInFlightRef.current = (async () => {
          // Evita dupla criação de sessão quando bootstrap/getSession e
          // onAuthStateChange disparam quase ao mesmo tempo.

          const activityResult = await updateSessionActivity({
            userId: sessionUserId,
            empresaId: sessionEmpresaId,
          });

          if (!activityResult.ok) {
            await registerUserSession({
              userId: sessionUserId,
              empresaId: sessionEmpresaId,
              userAgent:
                typeof navigator !== "undefined"
                  ? navigator.userAgent
                  : null,
            });
          }

          sessionInitializedRef.current = true;
          sessionInitializedUserRef.current = authUser.id;

          if (!activityTrackingStartedRef.current) {
            activityTrackingStartedRef.current = true;

            startSessionActivityTracking({
              userId: sessionUserId,
            });
          }

          return { ok: true };
        })().finally(() => {
          sessionRegistrationInFlightRef.current = null;
        });
      }

      await sessionRegistrationInFlightRef.current;

      return { ok: true };
    } catch (error) {
      reportAuthError(error, "App.hydrateSessionFromAuth");

      const previousUser = latestUserRef.current;
      const previousProfile = latestPerfilRef.current;
      const fallbackPermissions = normalizePermissions({
        ...(previousProfile?.permissoes || {}),
        ...(previousUser?.user_metadata?.permissoes || {}),
        ...(authUser.user_metadata?.permissoes || {})
      });

      const fallbackPerfil = {
        ...(previousProfile || {}),
        empresa_id: authUser.user_metadata?.empresa_id || null,
        permissoes: fallbackPermissions
      };
      const fallbackUser = montarUsuarioSessao(authUser, fallbackPerfil, authSession?.expires_at || null);

      setUser((prev) => (prev ? (isSameUserSession(prev, fallbackUser) ? prev : fallbackUser) : fallbackUser));
      setPerfil((prev) => (prev ? (isSameProfile(prev, fallbackPerfil) ? prev : fallbackPerfil) : fallbackPerfil));
      return { ok: true, warning: "authz_timeout" };
    } finally {
      setAuthzReady(true);
    }
  }, [isSameProfile, isSameUserSession, montarUsuarioSessao]);

  useEffect(() => {
    let isMounted = true;

    async function resolveRecoverySession() {
      const { code, accessToken, refreshToken } = recoveryUrlContext;

      if (code) {
        const { data, error } = await supabase.auth.exchangeCodeForSession(code);
        if (error || !data?.session?.user?.id) {
          throw error || new Error("Sessão de recuperação inválida ou expirada.");
        }
        return data.session;
      }

      if (accessToken && refreshToken) {
        const { data, error } = await supabase.auth.setSession({
          access_token: accessToken,
          refresh_token: refreshToken
        });
        if (error || !data?.session?.user?.id) {
          throw error || new Error("Token de recuperação inválido ou expirado.");
        }
        return data.session;
      }

      if (recoveryResolvedRef.current && recoveryUserIdRef.current) {
        const { data, error } = await supabase.auth.getSession();
        if (error || data?.session?.user?.id !== recoveryUserIdRef.current) {
          throw error || new Error("Sessão de recuperação não corresponde ao link recebido.");
        }
        return data.session;
      }

      const recoveryEventSession = await Promise.race([
        recoveryEventPromiseRef.current,
        new Promise((resolve) => window.setTimeout(() => resolve(null), 3000))
      ]);
      if (recoveryEventSession?.user?.id) {
        return recoveryEventSession;
      }

      throw new Error("Não foi possível estabelecer uma sessão de recuperação segura.");
    }

    async function bootstrapAuthSession() {
      bootstrapInFlightRef.current = true;
      try {
        const shouldPrioritizeRecovery = recoveryPendingRef.current || recoveryUrlContext.isRecovery;
        if (shouldPrioritizeRecovery) {
          recoveryPendingRef.current = true;
          recoveryModeRef.current = true;
          const recoverySession = await resolveRecoverySession();
          const nextRecoveryUserId = recoverySession.user.id;
          recoveryUserIdRef.current = nextRecoveryUserId;
          recoveryResolvedRef.current = true;
          recoveryModeRef.current = true;
          setRecoveryUserId(nextRecoveryUserId);
          setRecoveryReady(true);
          setRecoveryError(null);
          setIsPasswordRecoveryMode(true);
          setIsPasswordActivationMode(recoveryUrlContext.isActivation);
          setUser(null);
          setPerfil(null);
          setAuthzReady(true);
          return;
        }

        const { data, error } = await supabase.auth.getSession();
        if (!isMounted) return;

        if (error) {
          reportAuthError(error, "App.bootstrapAuthSession.getSession");
          notifyError("Erro de comunicação ao validar a sessão.");
          setAuthzReady(true);
          return;
        }

        if (data?.session?.user) {

          const restoredEmpresaId = restoreEmpresaIdFromStorage();
          const bootstrapProfile = restoredEmpresaId ? { empresa_id: restoredEmpresaId } : null;
          const nextUser = montarUsuarioSessao(data.session.user, bootstrapProfile, data.session?.expires_at || null);
          setUser((prev) => (isSameUserSession(prev, nextUser) ? prev : nextUser));
          if (!hydrationInFlightRef.current) {
              hydrationInFlightRef.current = hydrateSessionFromAuth(data.session, {
              notifyOnExpired: true
            });
          }

          try {
              await hydrationInFlightRef.current;
          } finally {
              hydrationInFlightRef.current = null;
          }
        } else {
          setAuthzReady(true);
        }
      } catch (error) {
        if (!isMounted) return;

        reportAuthError(error, "App.bootstrapAuthSession");
        if (recoveryPendingRef.current) {
          recoveryModeRef.current = true;
          setRecoveryReady(false);
          setRecoveryError(error?.message || "O link de recuperação é inválido ou expirou.");
          setIsPasswordRecoveryMode(true);
          setIsPasswordActivationMode(recoveryUrlContext.isActivation);
          setUser(null);
          setPerfil(null);
          setAuthzReady(true);
        } else {
          notifyError("Erro interno ao recuperar a sessão.");
        }
        setAuthzReady(true);
      } finally {
        bootstrapInFlightRef.current = false;
        if (isMounted) {
          setAuthReady(true);
        }
      }
    }

    const { data: listener } = supabase.auth.onAuthStateChange((event, session) => {
      if (!isMounted) return;

      if (event === "PASSWORD_RECOVERY") {
        const nextRecoveryUserId = session?.user?.id || null;
        if (!nextRecoveryUserId) {
          setRecoveryReady(false);
          setRecoveryError("Não foi possível validar a sessão de recuperação.");
          return;
        }

        recoveryPendingRef.current = true;
        recoveryModeRef.current = true;
        recoveryResolvedRef.current = true;
        recoveryUserIdRef.current = nextRecoveryUserId;
        recoveryEventResolveRef.current?.(session);
        recoveryEventResolveRef.current = null;
        setRecoveryUserId(nextRecoveryUserId);
        setRecoveryReady(true);
        setRecoveryError(null);
        setIsPasswordRecoveryMode(true);
        setIsPasswordActivationMode(recoveryUrlContext.isActivation);
        setUser(null);
        setPerfil(null);
        setAuthzReady(true);
        return;
      }

      if (event === "SIGNED_OUT") {
        sessionInitializedRef.current = false;
        sessionInitializedUserRef.current = null;

        activityTrackingStartedRef.current = false;
        sessionRegistrationInFlightRef.current = null;
        hydrationInFlightRef.current = null;

        setUser(null);
        setPerfil(null);
        setAuthzReady(true);

        if (isManualLogoutRef.current) {
          isManualLogoutRef.current = false;
          return;
        }

        notifyInfo("Sessão expirada. Faça login novamente.");
        return;
      }

      if (event === "SIGNED_IN") {
        // Só navega para o cockpit num login genuíno; ignora revalidações de token/foco.
        if (recoveryPendingRef.current || recoveryModeRef.current || recoveryUrlContext.isRecovery) {
          setUser(null);
          setPerfil(null);
          setAuthzReady(true);
          return;
        }

        const isSessionRestore =
          bootstrapInFlightRef.current ||
          (sessionInitializedRef.current && sessionInitializedUserRef.current === session?.user?.id);
        if (!isSessionRestore) {
          entrarNoCockpit("nova sessão");
        }
      }

      if (!session?.user) {
          sessionInitializedRef.current = false;
          sessionInitializedUserRef.current = null;

          activityTrackingStartedRef.current = false;
          sessionRegistrationInFlightRef.current = null;
          hydrationInFlightRef.current = null;

          setAuthzReady(true);
          return;
      }

      if (recoveryPendingRef.current || recoveryModeRef.current || recoveryUrlContext.isRecovery) {
        setUser(null);
        setPerfil(null);
        setAuthzReady(true);
        return;
      }

      if (event === "SIGNED_IN" && bootstrapInFlightRef.current) {
        return;
      }

      if (
        event === "SIGNED_IN" &&
        sessionInitializedRef.current &&
        sessionInitializedUserRef.current === session.user.id
      ) {
        return;
      }

      const restoredEmpresaId = restoreEmpresaIdFromStorage();
      const bootstrapProfile = restoredEmpresaId
        ? { empresa_id: restoredEmpresaId }
        : null;

      const nextUser = montarUsuarioSessao(
        session.user,
        bootstrapProfile,
        session?.expires_at || null
      );

      setUser((prev) =>
        isSameUserSession(prev, nextUser) ? prev : nextUser
      );

      // Não executar operações assíncronas do Supabase diretamente
      // dentro de onAuthStateChange. O callback do GoTrue deve terminar
      // primeiro para libertar o auth-token lock.
      window.setTimeout(() => {
        if (!isMounted) return;

        if (!hydrationInFlightRef.current) {
          hydrationInFlightRef.current = hydrateSessionFromAuth(session, {
            notifyOnExpired: event !== "SIGNED_IN"
          });
        }

        hydrationInFlightRef.current.finally(() => {
          if (isMounted) {
            hydrationInFlightRef.current = null;
          }
        });
      }, 0);
    });

    bootstrapAuthSession();

    return () => {
      isMounted = false;
      listener?.subscription?.unsubscribe?.();
    };
  }, [entrarNoCockpit, hydrateSessionFromAuth, isSameUserSession, montarUsuarioSessao, recoveryUrlContext, reconcilePendingActivationFromSession, restoreEmpresaIdFromStorage]);

  function getHeaderContextTitle() {
    if (leadSelecionadoId) return "Leads";

    const titles = {
      home: "Cockpit",
      radar: "Radar",
      radar_imovirtual: "Radar",
      fluxo: "Leads",
      dashboard: "Administração",
      quente: "Leads",
      morno: "Leads",
      frio: "Leads",
      leads_acompanhamento: "Leads",
      estoque_np: "Imóveis",
      marketing: "Marketing",
      admin_documentacao: "Documentos",
      empresas_admin: "Administração",
      mensagens: "Mensagens",
      servicos: "Serviços",
      plantoes: "Plantões",
      relatorios: "Relatórios",
      comissoes: "Comissões",
      usuarios: "Administração",
      logs: "Auditoria",
      forbidden: "Acesso"
    };

    return titles[view] || "Cockpit";
  }

  async function executarLogout() {
    isManualLogoutRef.current = true;

    try {
      await registrarLogout({
        userId: user?.perfil_id || user?.id || null,
        empresaId: perfil?.empresa_id || user?.user_metadata?.empresa_id || null,
        modulo: "auth",
        entidade: "usuarios",
        entidadeId: user?.perfil_id || user?.id || null,
        metadata: {
          email: user?.email || null
        }
      });
    } catch (error) {
      reportAuthError(error, "App.logout.registrarLogout");
      await supabase.auth.signOut();
      notifyError("Erro de comunicação no logout. Sessão local encerrada.");
    } finally {
      if (typeof window !== "undefined") {
        window.localStorage.removeItem(ACTIVE_SESSION_TENANT_KEY);
      }

      sessionInitializedRef.current = false;
      sessionInitializedUserRef.current = null;

      activityTrackingStartedRef.current = false;
      sessionRegistrationInFlightRef.current = null;
      hydrationInFlightRef.current = null;

      setUser(null);
      setPerfil(null);
      setAuthzReady(true);
    }
  }

  function logout() {
    requestNavigation(() => executarLogout(), "logout");
  }

  function abrirFichaLead(id) {
    requestNavigation(() => {
      setLeadSelecionadoId(id);
      setRadarSelectionRequest(null);
      setViewAnteriorFicha(view);
      registrarLog("abrir_ficha_lead", `Abriu Lead: ${id}`);
    }, "abrirFichaLead");
  }

  async function abrirResultadoPesquisaCockpit(result) {
    requestNavigation(() => executarResultadoPesquisaCockpit(result), "pesquisa global");
  }

  async function executarResultadoPesquisaCockpit(result) {
    if (!result?.targetId || !result?.targetType) {
      return;
    }

    if (result.targetType === "lead") {
      setLeadSelecionadoId(result.targetId);
      setViewAnteriorFicha(view);
      await registrarLog("pesquisa_global", `Abriu ${result.type}: ${result.title}`);
      return;
    }

    if (result.targetType === "imovel") {
      const authorization = authorizeProtectedView("estoque_np", createAuthorizationContext());
      if (!authorization.allowed) {
        await handleForbiddenAccess("estoque_np", authorization.requiredPermission, authorization.reason);
        return;
      }

      setImovelSelectionRequest({ id: result.targetId, nonce: Date.now() });
      setLeadSelecionadoId(null);
      setView("estoque_np");
      await registrarLog("pesquisa_global", `Abriu Imóvel: ${result.title}`);
      return;
    }

    if (result.targetType === "user") {
      const authorization = authorizeProtectedView("usuarios", createAuthorizationContext());
      if (!authorization.allowed) {
        await handleForbiddenAccess("usuarios", authorization.requiredPermission, authorization.reason);
        return;
      }

      setUserSelectionRequest({ id: result.targetId, nonce: Date.now() });
      setLeadSelecionadoId(null);
      setView("usuarios");
      await registrarLog("pesquisa_global", `Abriu Utilizador: ${result.title}`);
    }
  }

  function executarMudancaView(nextView) {
    setLeadSelecionadoId(null);
    setRadarSelectionRequest(null);

    if (nextView === "forbidden") {
      setView("forbidden");
      return;
    }

    if (isProtectedView(nextView)) {
      if (!authzReady) {
        return;
      }

      const authorization = authorizeProtectedView(nextView, createAuthorizationContext());

      if (!authorization.allowed) {
        handleForbiddenAccess(nextView, authorization.requiredPermission, authorization.reason);
        return;
      }
    }

    const docsMap = {
      admin_docs_arquitetura: "arquitetura",
      admin_docs_banco_dados: "banco_dados",
      admin_docs_roadmap: "roadmap",
      admin_docs_saas: "saas",
      admin_docs_seguranca: "seguranca",
      admin_docs_changelog: "changelog"
    };

    if (docsMap[nextView]) {
      setDocSelecionado(docsMap[nextView]);
      setView("admin_documentacao");
      registrarLog("navegacao", `Acedeu a documentos (${docsMap[nextView]})`);
      return;
    }

    setView(nextView);
    registrarLog("navegacao", `Acedeu a ${nextView}`);
  }

  function mudarView(nextView) {
    requestNavigation(() => executarMudancaView(nextView), "mudança de menu");
  }

  async function handleForbiddenAccess(requestedView, requiredPermission, reason) {
    setForbiddenState({
      requestedView,
      requiredPermission: requiredPermission || getRequiredPermission(requestedView)
    });
    setView("forbidden");
    await registrarAcessoNegado({
      userId: user?.perfil_id || user?.id || null,
      empresaId: perfil?.empresa_id || user?.user_metadata?.empresa_id || null,
      modulo: "authz",
      entidade: "rota",
      entidadeId: requestedView,
      metadata: {
        requiredPermission: requiredPermission || null,
        reason: reason || null
      }
    });
  }

  function createAuthorizationContext() {
    const mergedPermissions = normalizePermissions({
      ...(user?.user_metadata?.permissoes || {}),
      ...(perfil?.permissoes || {})
    });

    const effectivePerfil = {
      ...(perfil || {}),
      empresa_id: perfil?.empresa_id || user?.user_metadata?.empresa_id || null,
      permissoes: mergedPermissions
    };

    return {
      user,
      perfil: effectivePerfil,
      activeCompanyId: perfil?.empresa_id || user?.user_metadata?.empresa_id || null,
      session: {
        expiresAt: user?.expires_at || null
      }
    };
  }

  function canAccessView(viewKey) {
    if (!authReady || !authzReady) return true;
    return authorizeProtectedView(viewKey, createAuthorizationContext()).allowed;
  }

  const authContextValue = useMemo(() => ({
    user,
    perfil,
    activeCompanyId: perfil?.empresa_id || user?.user_metadata?.empresa_id || null,
    session: {
      expiresAt: user?.expires_at || null
    }
  }), [perfil, user]);

  function abrirLogs(modo) {
    requestNavigation(() => executarAberturaLogs(modo), "abrir logs");
  }

  function executarAberturaLogs(modo) {
    if (!authzReady) return;

    const authorization = authorizeProtectedView("logs", createAuthorizationContext());
    if (!authorization.allowed) {
      handleForbiddenAccess("logs", authorization.requiredPermission, authorization.reason);
      return;
    }

    setLogsModo(modo);
    setView("logs");
    registrarLog("navegacao", `Acedeu a auditoria (${modo === "utilizadores" ? "por utilizador" : "geral"})`);
  }

  async function registrarLog(acao, detalhes) {
    const actorId = user?.perfil_id || user?.id || null;
    const empresaId = user?.empresa_id || perfil?.empresa_id || user?.user_metadata?.empresa_id || null;
    if (!actorId) return;
    await registrarNavegacao({
      userId: actorId,
      empresaId,
      acao,
      detalhes
    });
  }

  function voltarDaFicha() {
    requestNavigation(() => {
      setLeadSelecionadoId(null);
      setRadarSelectionRequest(null);
      setView(viewAnteriorFicha);
    }, "voltar da ficha");
  }

  async function handleLogin(usuario) {
    // Um novo login inicia sempre no Cockpit. A vista persistida é usada
    // exclusivamente para restaurar a rota durante um refresh da sessão ativa.
    entrarNoCockpit("login");

    if (usuario?.id) {
      setUser((prev) => (isSameUserSession(prev, usuario) ? prev : usuario));
    }

    if (usuario?.user_metadata?.permissoes && typeof usuario.user_metadata.permissoes === "object") {
      const nextPerfil = {
        empresa_id: usuario.empresa_id || usuario.user_metadata?.empresa_id || null,
        permissoes: normalizePermissions(usuario.user_metadata.permissoes)
      };

      setPerfil((prev) => (prev ? (isSameProfile(prev, nextPerfil) ? prev : nextPerfil) : nextPerfil));
    }

    setAuthzReady(false);

    try {
      const { data, error } = await supabase.auth.getSession();

      console.log("[BOOTSTRAP] getSession", {
        hasSession: !!data?.session,
        userId: data?.session?.user?.id ?? null,
        error
      });

      if (error) {
        reportAuthError(error, "App.handleLogin.getSession");
        notifyError("Erro de comunicação ao inicializar sessão autenticada.");
        return;
      }

      if (!data?.session?.user) {
        notifyError("Sessão autenticada não encontrada. Faça login novamente.");
        return;
      }

      if (!hydrationInFlightRef.current) {
        hydrationInFlightRef.current = hydrateSessionFromAuth(data.session, { notifyOnExpired: false });
      }
      try {
        await hydrationInFlightRef.current;
      } finally {
        hydrationInFlightRef.current = null;
      }

    } finally {
      setAuthReady(true);
    }
  }


  const currentUserWithTenant = useMemo(() => buildCurrentUserWithEmpresa(user, perfil), [user, perfil]);

  if (!authReady || !user) {
    return (
      <>
        <Login
          onLogin={handleLogin}
          passwordRecoveryMode={isPasswordRecoveryMode}
          passwordRecoveryUserId={recoveryUserId}
          passwordRecoveryReady={recoveryReady}
          passwordRecoveryActivation={isPasswordActivationMode}
          passwordRecoveryError={recoveryError}
          onPasswordRecoveryComplete={() => {
            setIsPasswordRecoveryMode(false);
            setUser(null);
            setPerfil(null);
            setAuthzReady(true);
            if (typeof window !== "undefined") {
              window.history.replaceState(null, document.title, "/");
              window.location.replace("/");
            }
          }}
        />
        <FeedbackHost />
      </>
    );
  }

  function RelatoriosOperacao() {
    return (
      <div style={{ display: "grid", gap: "16px" }}>
        <div style={{ display: "grid", gap: "4px" }}>
          <h2 style={{ margin: 0 }}>Relatórios — Serviço e Plantão</h2>
          <p style={{ margin: 0, color: "var(--os-color-text-light)" }}>Histórico operacional das semanas e distribuição por comercial.</p>
        </div>
        <RelatoriosEscalasServico />
      </div>
    );
  }

  const screens = {
    home: canAccessView("home") ? <Home user={user} onOpenSearchResult={abrirResultadoPesquisaCockpit} onOpenLead={abrirFichaLead} onNavigate={mudarView} /> : <Forbidden requestedView="home" requiredPermission={getRequiredPermission("home")} />,
    radar: canAccessView("radar") ? <Radar selectionRequest={radarSelectionRequest} /> : <Forbidden requestedView="radar" requiredPermission={getRequiredPermission("radar")} />,
    radar_imovirtual: canAccessView("radar_imovirtual") ? <RadarImovirtual /> : <Forbidden requestedView="radar_imovirtual" requiredPermission={getRequiredPermission("radar_imovirtual")} />,
    admin_documentacao: canAccessView("admin_documentacao") ? <AdministracaoDocumentacao selectedDoc={docSelecionado} /> : <Forbidden requestedView="admin_documentacao" requiredPermission={getRequiredPermission("admin_documentacao")} />,
    empresas_admin: canAccessView("empresas_admin") ? <EmpresasAdmin /> : <Forbidden requestedView="empresas_admin" requiredPermission={getRequiredPermission("empresas_admin")} />,
    forbidden: <Forbidden requestedView={forbiddenState.requestedView} requiredPermission={forbiddenState.requiredPermission} />,
    fluxo: canAccessView("fluxo") ? <Fluxo user={user} onAbrirLead={abrirFichaLead} /> : <Forbidden requestedView="fluxo" requiredPermission={getRequiredPermission("fluxo")} />,
    cadastro: canAccessView("cadastro") ? <FichaLead mode="create" user={user} voltar={() => mudarView("dashboard")} onCreated={abrirFichaLead} /> : <Forbidden requestedView="cadastro" requiredPermission={getRequiredPermission("cadastro")} />,
    dashboard: canAccessView("dashboard") ? <Dashboard user={user} onAbrirLead={abrirFichaLead} /> : <Forbidden requestedView="dashboard" requiredPermission={getRequiredPermission("dashboard")} />,
    quente: canAccessView("quente") ? <LeadsPorTipo tipo="quente" user={user} onAbrirLead={abrirFichaLead} onVoltarLead={voltarDaFicha} /> : <Forbidden requestedView="quente" requiredPermission={getRequiredPermission("quente")} />,
    morno: canAccessView("morno") ? <LeadsPorTipo tipo="morno" user={user} onAbrirLead={abrirFichaLead} onVoltarLead={voltarDaFicha} /> : <Forbidden requestedView="morno" requiredPermission={getRequiredPermission("morno")} />,
    frio: canAccessView("frio") ? <LeadsPorTipo tipo="frio" user={user} onAbrirLead={abrirFichaLead} onVoltarLead={voltarDaFicha} /> : <Forbidden requestedView="frio" requiredPermission={getRequiredPermission("frio")} />,
    leads_acompanhamento: canAccessView("leads_acompanhamento") ? <LeadsAcompanhamento user={user} onAbrirLead={abrirFichaLead} /> : <Forbidden requestedView="leads_acompanhamento" requiredPermission={getRequiredPermission("leads_acompanhamento")} />,
    mensagens: canAccessView("mensagens") ? <MensagensPadrao /> : <Forbidden requestedView="mensagens" requiredPermission={getRequiredPermission("mensagens")} />,
    servicos: canAccessView("servicos") ? <Servicos /> : <Forbidden requestedView="servicos" requiredPermission={getRequiredPermission("servicos")} />,
    plantoes: canAccessView("plantoes") ? <Plantoes /> : <Forbidden requestedView="plantoes" requiredPermission={getRequiredPermission("plantoes")} />,
    relatorios: canAccessView("servicos") || canAccessView("plantoes") ? <RelatoriosOperacao /> : <Forbidden requestedView="relatorios" requiredPermission={getRequiredPermission("servicos")} />,
    comissoes: canAccessView("comissoes") ? <CalculadoraComissoes /> : <Forbidden requestedView="comissoes" requiredPermission={getRequiredPermission("comissoes")} />,
    estoque_np: canAccessView("estoque_np") ? <EstoqueNaoPublicitado selectionRequest={imovelSelectionRequest} defaultSection="imoveis" /> : <Forbidden requestedView="estoque_np" requiredPermission={getRequiredPermission("estoque_np")} />,
    estoque_np_empreendimentos: canAccessView("estoque_np_empreendimentos") ? <EstoqueNaoPublicitado selectionRequest={imovelSelectionRequest} defaultSection="clientes" /> : <Forbidden requestedView="estoque_np_empreendimentos" requiredPermission={getRequiredPermission("estoque_np_empreendimentos")} />,
    marketing: canAccessView("marketing") ? <Marketing /> : <Forbidden requestedView="marketing" requiredPermission={getRequiredPermission("marketing")} />,
    usuarios: canAccessView("usuarios") ? <Usuarios currentUser={currentUserWithTenant} selectionRequest={userSelectionRequest} /> : <Forbidden requestedView="usuarios" requiredPermission={getRequiredPermission("usuarios")} />,
    logs: canAccessView("logs") ? <Logs modo={logsModo} onModoChange={setLogsModo} currentUser={currentUserWithTenant} /> : <Forbidden requestedView="logs" requiredPermission={getRequiredPermission("logs")} />,
  
    //workspace_playground: <WorkspacePlayground />,
  };

  const authenticatedFooter = (
    <div
      style={{
        display: "flex",
        alignItems: "center",
        justifyContent: "space-between",
        gap: "12px",
        flexWrap: "wrap"
      }}
    >
      <div style={{ display: "flex", alignItems: "center", gap: "8px", flexWrap: "wrap" }}>
        <span style={{ fontWeight: 600, letterSpacing: "0.02em" }}>OSFlow v1.0</span>
        <span aria-hidden="true" style={{ opacity: 0.6 }}>•</span>
        <span>© 2026 OSFlow — Plataforma proprietária.</span>
        <span>Todos os direitos reservados.</span>
      </div>

      <nav aria-label="Links legais" style={{ display: "flex", alignItems: "center", gap: "12px", opacity: 0.72 }}>
        <a href="/termos" style={{ color: "inherit", textDecoration: "none" }}>Termos de Utilização</a>
        <span aria-hidden="true" style={{ opacity: 0.7 }}>|</span>
        <a href="/privacidade" style={{ color: "inherit", textDecoration: "none" }}>Política de Privacidade</a>
        <span aria-hidden="true" style={{ opacity: 0.7 }}>|</span>
        <a href="/eliminacao-de-dados" style={{ color: "inherit", textDecoration: "none" }}>Eliminação de Dados</a>
      </nav>
    </div>
  );

  return (
    <NavigationGuard ref={navigationGuardRef}>
      <AuthProvider value={authContextValue}>
        <TenantProvider currentUser={currentUserWithTenant}>
      <Layout
        collapsed={sidebarCollapsed}
        header={
          <div style={{ display: "flex", alignItems: "center", gap: "12px", fontWeight: 600 }}>
            <span style={{ color: "var(--os-color-accent)", fontSize: "16px" }}>OSFlow</span>
            <span style={{ color: "var(--os-color-text-light)", opacity: 0.85, fontSize: "13px" }}>/ {getHeaderContextTitle()}</span>
            <span style={{ color: "var(--os-color-text-light)", opacity: 0.92, fontSize: "14px" }}>Fluxo inteligente | Resultados reais</span>
          </div>
        }
        footer={authenticatedFooter}
        sidebar={
          <Sidebar
            initialActiveView={view}
            setView={mudarView}
            logout={logout}
            collapsed={sidebarCollapsed}
            onToggle={() => setSidebarCollapsed((value) => !value)}
            perfil={perfil}
            onSelectLogsView={abrirLogs}
          />
        }
      >
        {leadSelecionadoId ? (
          <FichaLead leadId={leadSelecionadoId} user={user} voltar={voltarDaFicha} />
        ) : (
          screens[view]
        )}
      </Layout>
      <FeedbackHost />
        </TenantProvider>
      </AuthProvider>
    </NavigationGuard>
  );
}
