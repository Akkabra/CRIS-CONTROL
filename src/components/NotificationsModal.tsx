import React, { useState } from 'react';
import {
  Bell,
  BellRing,
  Bandage,
  Pill,
  Send,
  CheckCircle2,
  X,
} from 'lucide-react';
import type { FamilyState, Profile } from '../types/app';
import { authFetch } from '../lib/firebase';
import {
  getBrowserPushPermission,
  isPushSupported,
  subscribeToWebPush,
  triggerPushTest,
  unsubscribeFromWebPush,
} from '../lib/pushClient';

interface NotificationsModalProps {
  profile: Profile;
  family: FamilyState;
  onRefresh: () => Promise<void>;
  onClose: () => void;
}

export const NotificationsModal: React.FC<NotificationsModalProps> = ({
  profile,
  family,
  onRefresh,
  onClose,
}) => {
  const [medEnabled, setMedEnabled] = useState(profile.medNotificationsEnabled ?? true);
  const [careEnabled, setCareEnabled] = useState(profile.careNotificationsEnabled ?? true);
  const [overdueMinutes, setOverdueMinutes] = useState(profile.overdueReminderMinutes || 15);
  const [careReminderHour, setCareReminderHour] = useState(profile.careReminderHour ?? 8);

  const [pushLoading, setPushLoading] = useState(false);
  const [pushStatus, setPushStatus] = useState<string | null>(null);
  const [testingPush, setTestingPush] = useState(false);
  const [saving, setSaving] = useState(false);
  const [saveMessage, setSaveMessage] = useState<string | null>(null);
  const [saveError, setSaveError] = useState<string | null>(null);

  const [permission, setPermission] = useState(() => getBrowserPushPermission());

  const handleEnablePush = async () => {
    setPushLoading(true);
    setPushStatus(null);
    try {
      const result = await subscribeToWebPush();
      setPermission(getBrowserPushPermission());
      if (result.ok) {
        setPushStatus('Listo. Este navegador ya puede recibir alertas instantáneas incluso en segundo plano.');
        await onRefresh();
      } else {
        setPushStatus(result.reason || 'No se pudieron activar los avisos en este navegador.');
      }
    } catch {
      setPermission(getBrowserPushPermission());
      setPushStatus('No pudimos activar los avisos. Revisa los permisos del navegador.');
    } finally {
      setPushLoading(false);
    }
  };

  const handleDisablePush = async () => {
    setPushLoading(true);
    setPushStatus(null);
    try {
      await unsubscribeFromWebPush();
      setPermission(getBrowserPushPermission());
      setPushStatus('Avisos apagados en este navegador.');
      await onRefresh();
    } finally {
      setPushLoading(false);
    }
  };

  const handleTestPush = async () => {
    setTestingPush(true);
    setPushStatus(null);
    try {
      const result = await triggerPushTest(family.child.name);
      setPermission(getBrowserPushPermission());
      setPushStatus(result.message);
      if (result.needsRefresh) {
        await onRefresh();
      }
    } catch {
      setPushStatus('No se pudo enviar el aviso de prueba.');
    } finally {
      setTestingPush(false);
    }
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    setSaveMessage(null);
    setSaveError(null);
    try {
      const anyEnabled = medEnabled || careEnabled;
      const res = await authFetch('/api/settings', {
        method: 'PUT',
        body: JSON.stringify({
          notificationsEnabled: anyEnabled,
          medNotificationsEnabled: medEnabled,
          careNotificationsEnabled: careEnabled,
          overdueReminderMinutes: overdueMinutes,
          careReminderHour,
        }),
      });
      if (!res.ok) throw new Error('Error al guardar');
      await onRefresh();
      setSaveMessage('Preferencias de avisos guardadas.');
    } catch {
      setSaveError('No se pudieron guardar tus cambios. Intenta de nuevo.');
    } finally {
      setSaving(false);
    }
  };

  const careHourOptions = [
    { value: 7, label: '7:00 de la mañana' },
    { value: 8, label: '8:00 de la mañana' },
    { value: 9, label: '9:00 de la mañana' },
    { value: 10, label: '10:00 de la mañana' },
    { value: 12, label: '12:00 del mediodía' },
    { value: 16, label: '4:00 de la tarde' },
    { value: 18, label: '6:00 de la tarde' },
  ];

  return (
    <div
      className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-[#17365C]/45 backdrop-blur-xs p-0 sm:p-4"
      onClick={onClose}
    >
      <div
        className="w-full max-w-lg rounded-t-3xl sm:rounded-3xl bg-white shadow-xl border border-slate-200/80 max-h-[92vh] flex flex-col"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="w-10 h-1.5 bg-slate-200 rounded-full mx-auto mt-3 sm:hidden shrink-0" />
        <div className="px-5 py-4 border-b border-slate-100 flex items-center justify-between shrink-0">
          <div className="flex items-center gap-2.5">
            <div className="w-10 h-10 rounded-2xl bg-[#EAF3FF] text-[#2478D4] flex items-center justify-center shrink-0">
              <BellRing className="w-5 h-5" />
            </div>
            <div>
              <h2 className="text-lg font-bold text-[#17365C]">Avisos de {family.child.name}</h2>
              <p className="text-xs text-slate-500">
                Personaliza cómo te recordamos medicinas y curaciones
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="min-h-[44px] min-w-[44px] rounded-xl flex items-center justify-center text-slate-400 hover:bg-slate-100"
            aria-label="Cerrar panel de avisos"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <form onSubmit={handleSave} className="p-5 sm:p-6 overflow-y-auto space-y-5">
          {/* 1. Permiso en este celular */}
          <section className="rounded-2xl bg-[#EAF3FF]/75 border border-[#2478D4]/20 p-4 space-y-3">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <Bell className="w-4 h-4 text-[#2478D4]" />
                <p className="text-sm font-bold text-[#17365C]">Avisos en este celular</p>
              </div>
              <span
                className={`text-xs font-semibold ${
                  permission === 'denied'
                    ? 'text-[#E45858]'
                    : family.hasPushSubscription && permission === 'granted'
                      ? 'text-[#24A56A]'
                      : 'text-[#b97316]'
                }`}
              >
                {permission === 'denied'
                  ? 'Bloqueados'
                  : family.hasPushSubscription && permission === 'granted'
                    ? 'Activados'
                    : 'Sin activar'}
              </span>
            </div>

            <p className="text-xs text-[#243247]/85 leading-relaxed">
              Si papá o mamá marca que ya le dio una medicina, el aviso pendiente se cancela solo para no repetir.
            </p>

            <div className="flex flex-wrap gap-2">
              {family.hasPushSubscription ? (
                <button
                  type="button"
                  disabled={pushLoading}
                  onClick={handleDisablePush}
                  className="min-h-[44px] px-4 rounded-xl bg-white border border-slate-200 text-xs font-semibold text-[#17365C]"
                >
                  Apagar en este celular
                </button>
              ) : (
                <button
                  type="button"
                  disabled={pushLoading || !isPushSupported()}
                  onClick={handleEnablePush}
                  className="min-h-[48px] px-4 rounded-xl bg-[#2478D4] text-white text-sm font-bold hover:bg-[#1c64b5] disabled:opacity-50"
                >
                  {pushLoading ? 'Activando...' : 'Activar avisos en este celular'}
                </button>
              )}

              <button
                type="button"
                disabled={testingPush}
                onClick={handleTestPush}
                className="min-h-[44px] px-4 rounded-xl bg-white border border-[#2478D4]/30 text-xs font-bold text-[#2478D4] hover:bg-white/90 flex items-center gap-1.5 disabled:opacity-60"
              >
                <Send className="w-3.5 h-3.5" />
                {testingPush ? 'Enviando...' : 'Probar aviso ahora'}
              </button>
            </div>

            {!isPushSupported() && (
              <p className="text-xs text-[#9b6010]">
                En iPhone primero guarda la app en tu pantalla de inicio (Compartir → Agregar a inicio) para recibir avisos.
              </p>
            )}

            {pushStatus && (
              <p className="text-xs font-semibold text-[#17365C] bg-white/80 rounded-xl px-3 py-2">
                {pushStatus}
              </p>
            )}
          </section>

          {/* 2. Avisos de medicinas */}
          <section className="rounded-2xl bg-[#F7F9FC] border border-slate-200/80 p-4 space-y-3">
            <label className="flex items-start justify-between gap-3 cursor-pointer">
              <div className="flex items-start gap-3">
                <div className="w-9 h-9 rounded-xl bg-white border border-slate-200/80 flex items-center justify-center text-[#2478D4] shrink-0 mt-0.5">
                  <Pill className="w-4 h-4" />
                </div>
                <div>
                  <p className="text-sm font-bold text-[#17365C]">Avisos de medicinas</p>
                  <p className="text-xs text-slate-500 mt-0.5">
                    Sonar a la hora exacta de cada jarabe o medicina
                  </p>
                </div>
              </div>
              <input
                type="checkbox"
                checked={medEnabled}
                onChange={(e) => setMedEnabled(e.target.checked)}
                className="w-5 h-5 mt-1 accent-[#2478D4] shrink-0"
              />
            </label>

            {medEnabled && (
              <div className="pt-2 border-t border-slate-200/70">
                <label className="block text-xs font-semibold text-[#17365C] mb-1.5">
                  Si pasa la hora y nadie la ha marcado, volver a avisar:
                </label>
                <select
                  value={overdueMinutes}
                  onChange={(e) => setOverdueMinutes(Number(e.target.value))}
                  className="w-full min-h-[46px] px-3 rounded-xl border border-slate-200 bg-white text-sm text-[#17365C]"
                >
                  <option value={10}>10 minutos después</option>
                  <option value={15}>15 minutos después</option>
                  <option value={30}>30 minutos después</option>
                  <option value={45}>45 minutos después</option>
                  <option value={60}>1 hora después</option>
                </select>
              </div>
            )}
          </section>

          {/* 3. Avisos de curaciones */}
          <section className="rounded-2xl bg-[#F7F9FC] border border-slate-200/80 p-4 space-y-3">
            <label className="flex items-start justify-between gap-3 cursor-pointer">
              <div className="flex items-start gap-3">
                <div className="w-9 h-9 rounded-xl bg-white border border-slate-200/80 flex items-center justify-center text-[#2478D4] shrink-0 mt-0.5">
                  <Bandage className="w-4 h-4" />
                </div>
                <div>
                  <p className="text-sm font-bold text-[#17365C]">Avisos de curaciones</p>
                  <p className="text-xs text-slate-500 mt-0.5">
                    Recordarte el día que toca limpiar la herida y cambiar vendaje
                  </p>
                </div>
              </div>
              <input
                type="checkbox"
                checked={careEnabled}
                onChange={(e) => setCareEnabled(e.target.checked)}
                className="w-5 h-5 mt-1 accent-[#2478D4] shrink-0"
              />
            </label>

            {careEnabled && (
              <div className="pt-2 border-t border-slate-200/70">
                <label className="block text-xs font-semibold text-[#17365C] mb-1.5">
                  ¿A qué hora prefieres el aviso de curación?
                </label>
                <select
                  value={careReminderHour}
                  onChange={(e) => setCareReminderHour(Number(e.target.value))}
                  className="w-full min-h-[46px] px-3 rounded-xl border border-slate-200 bg-white text-sm text-[#17365C]"
                >
                  {careHourOptions.map((opt) => (
                    <option key={opt.value} value={opt.value}>
                      {opt.label}
                    </option>
                  ))}
                </select>
              </div>
            )}
          </section>

          {saveMessage && (
            <div className="rounded-xl bg-[#24A56A]/10 border border-[#24A56A]/30 px-3.5 py-2.5 text-xs font-semibold text-[#177046] flex items-center gap-2">
              <CheckCircle2 className="w-4 h-4 shrink-0" />
              {saveMessage}
            </div>
          )}

          {saveError && (
            <div className="rounded-xl bg-[#E45858]/10 border border-[#E45858]/25 px-3.5 py-2.5 text-xs text-[#9e2a2a]">
              {saveError}
            </div>
          )}

          <div className="grid grid-cols-2 gap-3 pt-1">
            <button
              type="button"
              onClick={onClose}
              className="min-h-[50px] rounded-xl border border-slate-200 text-sm font-semibold text-slate-700"
            >
              Cerrar
            </button>
            <button
              type="submit"
              disabled={saving}
              className="min-h-[50px] rounded-xl bg-[#2478D4] text-white text-sm font-bold hover:bg-[#1c64b5] disabled:opacity-60"
            >
              {saving ? 'Guardando...' : 'Guardar avisos'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};
