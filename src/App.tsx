import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { onAuthStateChanged, type User } from 'firebase/auth';
import {
  Home,
  Pill,
  Bandage,
  Camera,
  History,
  Settings,
  Wifi,
  WifiOff,
  Bell,
  BellRing,
  X,
} from 'lucide-react';
import {
  auth,
  authFetch,
  consumeGoogleRedirectResult,
  logOut,
  wasGoogleRedirectPending,
  type MappedGoogleAuthError,
} from './lib/firebase';
import type {
  BootstrapResponse,
  ComputedDoseSlot,
  PendingSyncAction,
} from './types/app';
import {
  computeTodayDoseSlots,
  formatFriendlyDate,
  getZonedNow,
} from './lib/timeClient';
import {
  enqueuePendingAction,
  loadCachedBootstrap,
  loadPendingQueue,
  saveCachedBootstrap,
  savePendingQueue,
} from './lib/offlineCache';
import { BrandGlassesMark } from './components/BrandLogo';
import { PWAInstallButton } from './components/PWAInstallButton';
import { LandingPage } from './components/LandingPage';
import { FamilyOnboarding } from './components/FamilyOnboarding';
import { DashboardTab } from './components/DashboardTab';
import { MedicationsTab } from './components/MedicationsTab';
import { CareTab } from './components/CareTab';
import { PhotosTab } from './components/PhotosTab';
import { HistoryTab } from './components/HistoryTab';
import { SettingsModal } from './components/SettingsModal';
import { NotificationsModal } from './components/NotificationsModal';
import { SecretDateModal } from './components/SecretDateModal';
import { DoseConfirmModal } from './components/DoseConfirmModal';
import type { CapturedImageResult } from './components/CameraCaptureWidget';

type ActiveTab = 'inicio' | 'medicamentos' | 'curaciones' | 'fotos' | 'historial';

export default function App() {
  const [firebaseUser, setFirebaseUser] = useState<User | null>(null);
  const [authReady, setAuthReady] = useState(false);
  const [completingRedirect] = useState(() => wasGoogleRedirectPending());
  const [redirectError, setRedirectError] = useState<MappedGoogleAuthError | null>(null);

  const [state, setState] = useState<BootstrapResponse | null>(null);
  const [loadingData, setLoadingData] = useState(false);
  const [loadError, setLoadError] = useState<string | null>(null);

  const [activeTab, setActiveTab] = useState<ActiveTab>(() => {
    const tabParam = new URLSearchParams(window.location.search).get('tab');
    if (
      tabParam === 'medicamentos' ||
      tabParam === 'curaciones' ||
      tabParam === 'fotos' ||
      tabParam === 'historial'
    ) {
      return tabParam;
    }
    return 'inicio';
  });
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [secretDateOpen, setSecretDateOpen] = useState(false);
  const [showLandingPreview, setShowLandingPreview] = useState(() => {
    const params = new URLSearchParams(window.location.search);
    return params.get('portada') === '1' || window.location.hash === '#portada';
  });
  const [notificationsOpen, setNotificationsOpen] = useState(() => {
    const params = new URLSearchParams(window.location.search);
    return params.get('panel') === 'notificaciones' || window.location.hash === '#avisos';
  });
  const [confirmSlot, setConfirmSlot] = useState<ComputedDoseSlot | null>(null);
  const [photoUploadSignal, setPhotoUploadSignal] = useState(0);
  const [careModalSignal, setCareModalSignal] = useState(0);

  const [isOnline, setIsOnline] = useState(
    typeof navigator !== 'undefined' ? navigator.onLine : true,
  );
  const [wsConnected, setWsConnected] = useState(false);
  const [pendingQueue, setPendingQueue] = useState<PendingSyncAction[]>([]);
  const [liveAlert, setLiveAlert] = useState<{ title: string; body: string } | null>(null);
  const [nowTick, setNowTick] = useState(0);

  const wsRef = useRef<WebSocket | null>(null);
  const myRoleRef = useRef<string | null>(null);
  myRoleRef.current = state?.family?.myRole ?? null;

  const pendingInviteToken = useMemo(() => {
    const params = new URLSearchParams(window.location.search);
    return params.get('invite');
  }, []);

  // Auth + Google redirect listener (wait for both before rendering Landing/Auth)
  useEffect(() => {
    let active = true;
    let authStateSettled = false;
    let redirectSettled = false;

    const markReadyIfSettled = () => {
      if (active && authStateSettled && redirectSettled) {
        setAuthReady(true);
      }
    };

    const applyAuthenticatedUser = (user: User | null) => {
      setFirebaseUser(user);
      if (!user) {
        setState(null);
        setPendingQueue([]);
        setWsConnected(false);
      } else {
        setRedirectError(null);
        if (!navigator.onLine) {
          const cached = loadCachedBootstrap(user.uid);
          if (cached) setState(cached);
        }
        setPendingQueue(loadPendingQueue(user.uid));
      }
    };

    void consumeGoogleRedirectResult().then((outcome) => {
      if (!active) return;
      redirectSettled = true;
      if (outcome.credential?.user) {
        applyAuthenticatedUser(outcome.credential.user);
      } else if (outcome.error && !auth.currentUser) {
        setRedirectError(outcome.error);
      }
      markReadyIfSettled();
    });

    const unsub = onAuthStateChanged(auth, (user) => {
      if (!active) return;
      authStateSettled = true;
      applyAuthenticatedUser(user);
      markReadyIfSettled();
    });

    return () => {
      active = false;
      unsub();
    };
  }, []);

  // Online / Offline listeners
  useEffect(() => {
    const onOnline = () => setIsOnline(true);
    const onOffline = () => setIsOnline(false);
    window.addEventListener('online', onOnline);
    window.addEventListener('offline', onOffline);
    return () => {
      window.removeEventListener('online', onOnline);
      window.removeEventListener('offline', onOffline);
    };
  }, []);

  // Minute tick so remaining times stay accurate without relying on timers for notifications
  useEffect(() => {
    const timer = setInterval(() => setNowTick((t) => t + 1), 30000);
    return () => clearInterval(timer);
  }, []);

  const clearCacheAndReload = useCallback(async () => {
    try {
      if ('serviceWorker' in navigator) {
        const regs = await navigator.serviceWorker.getRegistrations();
        await Promise.all(regs.map((reg) => reg.unregister()));
      }
      if ('caches' in window) {
        const keys = await caches.keys();
        await Promise.all(keys.map((key) => caches.delete(key)));
      }
    } catch {
      // ignore cache cleanup failures
    }
    window.location.reload();
  }, []);

  const fetchBootstrap = useCallback(async () => {
    const user = auth.currentUser;
    if (!user) return;
    setLoadingData(true);
    setLoadError(null);

    const retryDelays = [700, 1500];
    let lastErrorMessage = 'No pudimos conectar con el servidor. Toca Reintentar en unos segundos.';
    let swResetAttempted = false;
    let shouldAllowOfflineCache = !navigator.onLine;

    try {
      for (let attempt = 0; attempt <= retryDelays.length; attempt++) {
        try {
          const res = await authFetch('/api/bootstrap');
          if (res.ok) {
            const data = (await res.json()) as BootstrapResponse;
            setState(data);
            saveCachedBootstrap(user.uid, data);

            if (pendingInviteToken && data.family) {
              window.history.replaceState({}, '', '/');
            }
            return;
          }

          shouldAllowOfflineCache = false;
          const errData = (await res.json().catch(() => ({}))) as { error?: string };
          if (res.status >= 500 && attempt < retryDelays.length) {
            await new Promise((r) => window.setTimeout(r, retryDelays[attempt]));
            continue;
          }

          if (res.status === 404 && !swResetAttempted) {
            swResetAttempted = true;
            const healthRes = await fetch('/api/health', { cache: 'no-store' }).catch(() => null);
            if (healthRes?.ok && 'serviceWorker' in navigator) {
              const regs = await navigator.serviceWorker.getRegistrations().catch(() => []);
              if (regs.length > 0) {
                await Promise.all(regs.map((reg) => reg.unregister().catch(() => false)));
                continue;
              }
            }
            if (!healthRes || healthRes.status === 404) {
              lastErrorMessage = `El servidor de datos no respondió en este enlace (${window.location.host}). Abre la vista previa directa o vuelve a publicar la app para activar el servidor.`;
              break;
            }
          }

          if (res.status === 401) {
            lastErrorMessage =
              errData.error || 'Tu sesión venció. Cierra sesión y vuelve a entrar con Google.';
          } else if (res.status >= 500) {
            lastErrorMessage =
              errData.error ||
              'El servidor está terminando de iniciar. Toca Reintentar en un momento.';
          } else {
            lastErrorMessage =
              errData.error || `No se pudo cargar la información (código ${res.status}).`;
          }
          break;
        } catch (err: unknown) {
          shouldAllowOfflineCache = true;
          if (attempt < retryDelays.length && navigator.onLine) {
            await new Promise((r) => window.setTimeout(r, retryDelays[attempt]));
            continue;
          }
          lastErrorMessage =
            err instanceof Error && err.message && !err.message.includes('Failed to fetch')
              ? err.message
              : 'Error de conexión al cargar los datos. Revisa tu internet e intenta de nuevo.';
        }
      }

      if (shouldAllowOfflineCache) {
        const cached = loadCachedBootstrap(user.uid);
        if (cached) {
          setState(cached);
          return;
        }
      }
      setLoadError(lastErrorMessage);
    } finally {
      setLoadingData(false);
    }
  }, [pendingInviteToken]);

  const flushSyncQueue = useCallback(async () => {
    const user = auth.currentUser;
    if (!user || !navigator.onLine) return;
    const queue = loadPendingQueue(user.uid);
    if (queue.length === 0) return;

    const remaining: PendingSyncAction[] = [];
    for (const item of queue) {
      try {
        const res = await authFetch(item.endpoint, {
          method: 'POST',
          body: JSON.stringify(item.payload),
        });
        // 409 Conflict means the other parent already recorded this dose -> safe to drop from queue
        if (!res.ok && res.status !== 409 && res.status >= 500) {
          remaining.push(item);
        }
      } catch {
        remaining.push(item);
      }
    }
    savePendingQueue(user.uid, remaining);
    setPendingQueue(remaining);
    await fetchBootstrap();
  }, [fetchBootstrap]);

  useEffect(() => {
    if (firebaseUser) {
      void fetchBootstrap();
    }
  }, [firebaseUser, fetchBootstrap]);

  useEffect(() => {
    if (firebaseUser && isOnline && pendingQueue.length > 0) {
      void flushSyncQueue();
    }
  }, [firebaseUser, isOnline, pendingQueue.length, flushSyncQueue]);

  // WebSocket real-time synchronization with automatic polling fallback for serverless hosts
  useEffect(() => {
    if (!firebaseUser || !state?.family || !isOnline) {
      wsRef.current?.close();
      wsRef.current = null;
      setWsConnected(false);
      return;
    }

    let cancelled = false;
    let reconnectTimer: number | undefined;
    let pollTimer: number | undefined;
    let consecutiveFailures = 0;

    const startPollingFallback = () => {
      if (pollTimer) return;
      pollTimer = window.setInterval(() => {
        if (!cancelled && navigator.onLine && document.visibilityState === 'visible') {
          void fetchBootstrap();
        }
      }, 25000);
    };

    const connectWs = async () => {
      try {
        const token = await firebaseUser.getIdToken();
        if (cancelled) return;
        const protocol = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
        const ws = new WebSocket(`${protocol}//${window.location.host}/ws`);
        wsRef.current = ws;
        let opened = false;

        ws.onopen = () => {
          opened = true;
          consecutiveFailures = 0;
          if (pollTimer) {
            window.clearInterval(pollTimer);
            pollTimer = undefined;
          }
          ws.send(JSON.stringify({ type: 'auth', token }));
        };

        ws.onmessage = (ev) => {
          try {
            const msg = JSON.parse(ev.data) as {
              event: string;
              payload?: { title?: string; body?: string; targetRole?: string };
            };
            if (msg.event === 'auth:ready') {
              setWsConnected(true);
            } else if (msg.event === 'family:updated') {
              void fetchBootstrap();
            } else if (msg.event === 'reminder:alert' && msg.payload?.title) {
              if (
                msg.payload.targetRole &&
                myRoleRef.current &&
                msg.payload.targetRole !== myRoleRef.current
              ) {
                return;
              }
              setLiveAlert({
                title: msg.payload.title,
                body: msg.payload.body || '',
              });
            }
          } catch {
            // ignore malformed frame
          }
        };

        ws.onclose = () => {
          setWsConnected(false);
          if (cancelled || !navigator.onLine) return;
          if (!opened) {
            consecutiveFailures += 1;
          }
          if (consecutiveFailures >= 2) {
            startPollingFallback();
            return;
          }
          reconnectTimer = window.setTimeout(connectWs, 4000);
        };
      } catch {
        setWsConnected(false);
        startPollingFallback();
      }
    };

    void connectWs();

    const handleVisibility = () => {
      if (document.visibilityState === 'visible' && navigator.onLine) {
        void fetchBootstrap();
      }
    };
    document.addEventListener('visibilitychange', handleVisibility);

    return () => {
      cancelled = true;
      if (reconnectTimer) window.clearTimeout(reconnectTimer);
      if (pollTimer) window.clearInterval(pollTimer);
      document.removeEventListener('visibilitychange', handleVisibility);
      wsRef.current?.close();
      wsRef.current = null;
    };
  }, [firebaseUser, state?.family?.group.id, isOnline, fetchBootstrap]);

  const todaySlots = useMemo(() => {
    void nowTick;
    if (!state?.family) return [];
    return computeTodayDoseSlots(
      state.family.medications,
      state.family.doseLogs,
      pendingQueue,
      state.family.group.timezone || 'America/Bogota',
    );
  }, [state?.family, pendingQueue, nowTick]);

  const handleConfirmDose = async ({
    status,
    notes,
  }: {
    status: 'administered' | 'omitted' | 'delayed';
    notes: string;
  }) => {
    if (!confirmSlot || !firebaseUser) return;
    const payload = {
      medicationId: confirmSlot.medication.id,
      scheduledAt: confirmSlot.scheduledAt,
      status,
      notes,
      administeredAtIso: new Date().toISOString(),
    };

    if (!navigator.onLine) {
      const nextQueue = enqueuePendingAction(firebaseUser.uid, {
        type: 'register_dose',
        endpoint: '/api/doses/register',
        payload,
        label: `${confirmSlot.medication.name} (${confirmSlot.scheduledTime})`,
      });
      setPendingQueue(nextQueue);
      return;
    }

    const res = await authFetch('/api/doses/register', {
      method: 'POST',
      body: JSON.stringify(payload),
    });
    const data = await res.json();
    if (!res.ok) {
      if (res.status === 409) {
        await fetchBootstrap();
      }
      throw new Error(data.error || 'No se pudo registrar la dosis.');
    }
    await fetchBootstrap();
  };

  const handleRegisterCare = async (params: {
    careActivityId: number;
    observations: string;
    photo?: CapturedImageResult | null;
  }) => {
    if (!firebaseUser) return;
    const payload = {
      careActivityId: params.careActivityId,
      completedAtIso: new Date().toISOString(),
      observations: params.observations,
      photoDataBase64: params.photo?.dataBase64,
      photoMimeType: params.photo?.mimeType,
      photoNotes: params.observations,
    };

    if (!navigator.onLine && !params.photo) {
      const nextQueue = enqueuePendingAction(firebaseUser.uid, {
        type: 'register_care',
        endpoint: '/api/care/register',
        payload,
        label: 'Registro de curación',
      });
      setPendingQueue(nextQueue);
      return;
    }

    const res = await authFetch('/api/care/register', {
      method: 'POST',
      body: JSON.stringify(payload),
    });
    const data = await res.json();
    if (!res.ok) {
      throw new Error(data.error || 'No se pudo guardar la curación.');
    }
    await fetchBootstrap();
  };

  if (!authReady) {
    return (
      <div className="min-h-screen bg-[#F7F9FC] flex items-center justify-center p-6">
        <div className="flex flex-col items-center gap-3 text-center">
          <BrandGlassesMark className="h-12 w-auto" />
          <p className="text-sm font-medium text-[#17365C]">
            {completingRedirect
              ? 'Completando inicio de sesión con Google...'
              : 'Cargando Cris Control...'}
          </p>
        </div>
      </div>
    );
  }

  if (!firebaseUser) {
    return (
      <LandingPage
        pendingInviteToken={pendingInviteToken}
        initialGoogleError={redirectError}
      />
    );
  }

  if (showLandingPreview) {
    return (
      <LandingPage
        pendingInviteToken={null}
        isAuthenticated
        childName={state?.family?.child.name || 'Cristopher'}
        onReturnToApp={() => setShowLandingPreview(false)}
      />
    );
  }

  if (!state && loadingData) {
    return (
      <div className="min-h-screen bg-[#F7F9FC] flex items-center justify-center p-6">
        <div className="flex flex-col items-center gap-3 text-center">
          <BrandGlassesMark className="h-12 w-auto" />
          <p className="text-sm font-medium text-[#17365C]">Sincronizando datos de Cristopher...</p>
        </div>
      </div>
    );
  }

  if (loadError && !state) {
    return (
      <div className="min-h-screen bg-[#F7F9FC] flex items-center justify-center p-6">
        <div className="max-w-md w-full rounded-3xl bg-white p-6 border border-slate-200 text-center space-y-4">
          <BrandGlassesMark className="h-10 w-auto mx-auto" />
          <p className="text-sm text-[#E45858] font-medium leading-relaxed">{loadError}</p>
          <div className="flex flex-col sm:flex-row items-center justify-center gap-2.5">
            <button
              type="button"
              onClick={() => void fetchBootstrap()}
              className="w-full sm:w-auto min-h-[46px] px-5 rounded-xl bg-[#2478D4] text-white text-sm font-semibold hover:bg-[#1c64b5] transition-colors"
            >
              Reintentar
            </button>
            <button
              type="button"
              onClick={() => void clearCacheAndReload()}
              className="w-full sm:w-auto min-h-[46px] px-4 rounded-xl bg-[#EAF3FF] text-[#17365C] text-sm font-semibold hover:bg-[#dcebff] transition-colors"
            >
              Recargar app
            </button>
            <button
              type="button"
              onClick={() => void logOut()}
              className="w-full sm:w-auto min-h-[46px] px-5 rounded-xl border border-slate-200 text-slate-600 text-sm font-semibold hover:bg-slate-50 transition-colors"
            >
              Cerrar sesión
            </button>
          </div>
        </div>
      </div>
    );
  }

  if (state && !state.family) {
    return (
      <FamilyOnboarding
        defaultName={state.profile.fullName}
        initialInviteToken={pendingInviteToken}
        pendingInvitations={state.pendingInvitations || []}
        onCompleted={fetchBootstrap}
      />
    );
  }

  if (!state || !state.family) {
    return null;
  }

  const { profile, family } = state;
  const tz = family.group.timezone || 'America/Bogota';
  const todayFriendly = formatFriendlyDate(new Date(), tz);
  const zonedNow = getZonedNow(tz);

  const navItems: Array<{ id: ActiveTab; label: string; icon: React.ComponentType<{ className?: string }> }> = [
    { id: 'inicio', label: 'Hoy', icon: Home },
    { id: 'medicamentos', label: 'Medicinas', icon: Pill },
    { id: 'curaciones', label: 'Curación', icon: Bandage },
    { id: 'fotos', label: 'Fotos', icon: Camera },
    { id: 'historial', label: 'Historial', icon: History },
  ];

  const connectionText = !isOnline
    ? 'Sin internet · Guardando en este celular'
    : pendingQueue.length > 0
      ? `Enviando (${pendingQueue.length})`
      : wsConnected
        ? 'Conectado con la familia'
        : 'Conectado';

  return (
    <div className="min-h-screen bg-[#F7F9FC] text-[#243247] pb-24 md:pb-10">
      {/* Compact Sticky Top Header */}
      <header className="sticky top-0 z-30 bg-white/95 backdrop-blur-md border-b border-slate-200/80">
        <div className="max-w-6xl mx-auto px-4 h-14 flex items-center justify-between gap-3">
          <div className="flex items-center gap-2.5 min-w-0">
            <BrandGlassesMark className="h-7 w-auto shrink-0" />
            <div className="min-w-0">
              <p className="text-sm font-bold text-[#17365C] truncate">
                Cuidado de {family.child.name}
              </p>
              <p className="text-[11px] text-slate-500 truncate capitalize">
                {todayFriendly} · {zonedNow.timeStr}
              </p>
            </div>
          </div>

          {/* Desktop inline navigation */}
          <nav className="hidden md:flex items-center gap-1">
            {navItems.map((item) => {
              const Icon = item.icon;
              const isActive = activeTab === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => setActiveTab(item.id)}
                  className={`min-h-[40px] px-3.5 py-1.5 rounded-xl text-xs font-semibold flex items-center gap-1.5 whitespace-nowrap shrink-0 transition-colors ${
                    isActive
                      ? 'bg-[#EAF3FF] text-[#2478D4]'
                      : 'text-slate-600 hover:text-[#17365C] hover:bg-slate-100/70'
                  }`}
                >
                  <Icon className="w-4 h-4" />
                  {item.label}
                </button>
              );
            })}
          </nav>

          <div className="flex items-center gap-2 shrink-0">
            <div
              className={`hidden sm:flex items-center gap-1.5 text-[11px] font-medium ${
                isOnline ? 'text-[#24A56A]' : 'text-[#F2A43A]'
              }`}
              title={connectionText}
            >
              {isOnline ? <Wifi className="w-3.5 h-3.5" /> : <WifiOff className="w-3.5 h-3.5" />}
              <span className="whitespace-nowrap">{isOnline ? 'Conectado' : 'Sin internet'}</span>
            </div>

            <div className="hidden sm:block">
              <PWAInstallButton variant="compact" />
            </div>

            <button
              type="button"
              onClick={() => setNotificationsOpen(true)}
              className="min-h-[44px] px-3 rounded-xl bg-[#EAF3FF]/70 hover:bg-[#EAF3FF] text-[#17365C] flex items-center justify-center gap-1.5 transition-colors whitespace-nowrap shrink-0"
              aria-label="Personalizar avisos de medicinas y curaciones"
            >
              <Bell className="w-4 h-4 text-[#2478D4]" />
              <span className="text-xs font-semibold">Avisos</span>
            </button>

            <button
              type="button"
              onClick={() => setSettingsOpen(true)}
              className="min-h-[44px] px-3 rounded-xl bg-[#EAF3FF]/70 hover:bg-[#EAF3FF] text-[#17365C] flex items-center justify-center gap-1.5 transition-colors whitespace-nowrap shrink-0"
              aria-label="Ajustes e invitaciones"
            >
              <Settings className="w-4 h-4 text-[#2478D4]" />
              <span className="text-xs font-semibold">Ajustes</span>
            </button>
          </div>
        </div>
      </header>

      {/* Offline / Pending Sync Banner (non-sticky so sticky cap stays <= 15%) */}
      {(!isOnline || pendingQueue.length > 0) && (
        <div className="max-w-6xl mx-auto px-4 pt-3">
          <div className="rounded-2xl bg-[#F2A43A]/15 border border-[#F2A43A]/40 px-4 py-3 text-sm text-[#8a5209] flex items-center justify-between gap-3">
            <span>
              {!isOnline
                ? 'No tienes internet ahora. Puedes seguir viendo y anotando todo; se guardará en cuanto vuelva la señal.'
                : `Falta enviar ${pendingQueue.length} registro(s) guardado(s) sin internet.`}
            </span>
            {isOnline && (
              <button
                type="button"
                onClick={() => void flushSyncQueue()}
                className="min-h-[40px] px-3 rounded-xl bg-white/80 font-bold text-xs shrink-0"
              >
                Enviar ahora
              </button>
            )}
          </div>
        </div>
      )}

      {/* Live Reminder Toast */}
      {liveAlert && (
        <div className="max-w-6xl mx-auto px-4 pt-3">
          <div className="rounded-2xl bg-[#EAF3FF] border border-[#2478D4]/30 px-4 py-3 flex items-start justify-between gap-3">
            <div className="flex items-start gap-2.5">
              <BellRing className="w-5 h-5 text-[#2478D4] shrink-0 mt-0.5" />
              <div className="text-sm text-[#17365C]">
                <p className="font-bold">{liveAlert.title}</p>
                <p className="whitespace-pre-line mt-0.5 text-xs text-[#243247]">{liveAlert.body}</p>
              </div>
            </div>
            <button
              type="button"
              onClick={() => setLiveAlert(null)}
              className="min-h-[40px] min-w-[40px] flex items-center justify-center text-slate-500"
              aria-label="Cerrar aviso"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>
      )}

      {/* Main Content */}
      <main className="max-w-6xl mx-auto px-4 py-5 sm:py-6">
        {activeTab === 'inicio' && (
          <DashboardTab
            family={family}
            todaySlots={todaySlots}
            pendingQueue={pendingQueue}
            onRegisterDose={(slot) => setConfirmSlot(slot)}
            onNavigateTab={setActiveTab}
            onQuickPhoto={() => {
              setActiveTab('fotos');
              setPhotoUploadSignal((n) => n + 1);
            }}
            onQuickCare={() => {
              setActiveTab('curaciones');
              setCareModalSignal((n) => n + 1);
            }}
            onOpenNotifications={() => setNotificationsOpen(true)}
            onOpenSecretDate={() => setSecretDateOpen(true)}
          />
        )}
        {activeTab === 'medicamentos' && (
          <MedicationsTab
            family={family}
            todaySlots={todaySlots}
            onRefresh={fetchBootstrap}
            onRegisterDose={(slot) => setConfirmSlot(slot)}
          />
        )}
        {activeTab === 'curaciones' && (
          <CareTab
            family={family}
            caregiverName={profile.fullName}
            pendingQueue={pendingQueue}
            onRegisterCare={handleRegisterCare}
            openModalSignal={careModalSignal}
          />
        )}
        {activeTab === 'fotos' && (
          <PhotosTab
            family={family}
            onRefresh={fetchBootstrap}
            openUploadSignal={photoUploadSignal}
          />
        )}
        {activeTab === 'historial' && <HistoryTab family={family} />}
      </main>

      {/* Mobile Bottom Navigation Bar (5 exact destinations) */}
      <nav
        aria-label="Navegación principal"
        className="md:hidden fixed bottom-0 left-0 right-0 z-40 bg-white/95 backdrop-blur-md border-t border-slate-200/80 pb-safe"
      >
        <div className="grid grid-cols-5 h-16 items-center px-1">
          {navItems.map((item) => {
            const Icon = item.icon;
            const isActive = activeTab === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => setActiveTab(item.id)}
                className={`min-h-[48px] mx-0.5 rounded-xl flex flex-col items-center justify-center gap-0.5 transition-colors ${
                  isActive ? 'bg-[#EAF3FF] text-[#2478D4]' : 'text-slate-500'
                }`}
              >
                <Icon className="w-5 h-5" />
                <span className="text-[11px] font-semibold tracking-tight whitespace-nowrap">
                  {item.label}
                </span>
              </button>
            );
          })}
        </div>
      </nav>

      {/* Modals */}
      {confirmSlot && (
        <DoseConfirmModal
          slot={confirmSlot}
          caregiverName={profile.fullName}
          onConfirm={handleConfirmDose}
          onClose={() => setConfirmSlot(null)}
        />
      )}

      {settingsOpen && (
        <SettingsModal
          profile={profile}
          family={family}
          isOnline={isOnline}
          pendingQueue={pendingQueue}
          onSyncNow={flushSyncQueue}
          onRefresh={fetchBootstrap}
          onOpenNotifications={() => setNotificationsOpen(true)}
          onOpenLanding={() => setShowLandingPreview(true)}
          onClose={() => setSettingsOpen(false)}
        />
      )}

      {notificationsOpen && (
        <NotificationsModal
          profile={profile}
          family={family}
          onRefresh={fetchBootstrap}
          onClose={() => setNotificationsOpen(false)}
        />
      )}

      {secretDateOpen && (
        <SecretDateModal
          profile={profile}
          family={family}
          onRefresh={fetchBootstrap}
          onGoToPhotos={() => setActiveTab('fotos')}
          onClose={() => setSecretDateOpen(false)}
        />
      )}
    </div>
  );
}
