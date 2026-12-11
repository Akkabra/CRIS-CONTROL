import React, { useEffect, useState } from 'react';
import { Bandage, CalendarCheck, CheckCircle2, Clock, X } from 'lucide-react';
import type { FamilyState, PendingSyncAction } from '../types/app';
import {
  diffDaysYmd,
  formatShortDateTime,
  formatYmdSpanish,
  getZonedNow,
} from '../lib/timeClient';
import { CameraCaptureWidget, type CapturedImageResult } from './CameraCaptureWidget';

interface CareTabProps {
  family: FamilyState;
  caregiverName: string;
  pendingQueue: PendingSyncAction[];
  onRegisterCare: (params: {
    careActivityId: number;
    observations: string;
    photo?: CapturedImageResult | null;
  }) => Promise<void>;
  openModalSignal?: number;
}

export const CareTab: React.FC<CareTabProps> = ({
  family,
  caregiverName,
  pendingQueue,
  onRegisterCare,
  openModalSignal = 0,
}) => {
  const tz = family.group.timezone || 'America/Bogota';
  const zonedNow = getZonedNow(tz);
  const activity = family.careActivities[0] || null;

  const [modalOpen, setModalOpen] = useState(false);
  const [observations, setObservations] = useState('');
  const [capturedPhoto, setCapturedPhoto] = useState<CapturedImageResult | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (openModalSignal > 0) {
      setError(null);
      setModalOpen(true);
    }
  }, [openModalSignal]);

  if (!activity) {
    return (
      <div className="rounded-3xl bg-white border border-slate-200/80 p-6 text-center text-sm text-slate-500">
        No hay actividades de curación configuradas.
      </div>
    );
  }

  const daysRemaining = diffDaysYmd(zonedNow.dateStr, activity.nextDueDate);
  const hasPendingOfflineCare = pendingQueue.some((q) => q.type === 'register_care');

  let statusText = 'Programada';
  let statusColor = 'text-[#2478D4]';
  if (hasPendingOfflineCare) {
    statusText = 'Pendiente de sincronización';
    statusColor = 'text-[#F2A43A]';
  } else if (daysRemaining < 0) {
    statusText = 'Pendiente (atrasada)';
    statusColor = 'text-[#E45858]';
  } else if (daysRemaining === 0) {
    statusText = 'Próxima · Toca hoy';
    statusColor = 'text-[#F2A43A]';
  } else if (
    activity.lastCompletedAt &&
    diffDaysYmd(
      getZonedNow(tz).dateStr,
      new Date(activity.lastCompletedAt).toISOString().slice(0, 10),
    ) === 0
  ) {
    statusText = 'Realizada';
    statusColor = 'text-[#24A56A]';
  }

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setSubmitting(true);
    try {
      await onRegisterCare({
        careActivityId: activity.id,
        observations,
        photo: capturedPhoto,
      });
      setModalOpen(false);
      setObservations('');
      setCapturedPhoto(null);
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'No se pudo registrar la limpieza.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="space-y-6">
      <div>
        <h2 className="text-xl font-bold text-[#17365C]">Curaciones de {family.child.name}</h2>
        <p className="text-sm text-slate-500 mt-0.5">
          Limpieza y cambio de vendaje cada {activity.frequencyDays} días
        </p>
      </div>

      <section className="rounded-3xl bg-white border border-slate-200/80 shadow-xs p-5 sm:p-6">
        <div className="flex items-start justify-between gap-4">
          <div className="flex items-start gap-3.5">
            <div className="w-12 h-12 rounded-2xl bg-[#EAF3FF] flex items-center justify-center text-[#2478D4] shrink-0">
              <Bandage className="w-6 h-6" />
            </div>
            <div>
              <p className={`text-sm font-semibold ${statusColor}`}>{statusText}</p>
              <h3 className="text-lg font-bold text-[#17365C] mt-0.5">{activity.activityType}</h3>
              <p className="text-xs text-slate-500 mt-1">
                Cada {activity.frequencyDays} días · Empezó el {formatYmdSpanish(activity.startDate)}
              </p>
            </div>
          </div>
        </div>

        <div className="mt-5 grid grid-cols-1 sm:grid-cols-3 gap-3">
          <div className="rounded-2xl bg-[#F7F9FC] p-4 border border-slate-200/60">
            <p className="text-xs text-slate-500">Última limpieza</p>
            <p className="text-sm font-bold text-[#17365C] mt-1">
              {activity.lastCompletedAt
                ? formatShortDateTime(activity.lastCompletedAt, tz)
                : 'Todavía ninguna'}
            </p>
          </div>
          <div className="rounded-2xl bg-[#EAF3FF]/60 p-4 border border-[#2478D4]/15">
            <p className="text-xs text-[#2478D4] font-medium">Próxima limpieza</p>
            <p className="text-sm font-bold text-[#17365C] mt-1">
              {formatYmdSpanish(activity.nextDueDate)}
            </p>
          </div>
          <div className="rounded-2xl bg-[#F7F9FC] p-4 border border-slate-200/60">
            <p className="text-xs text-slate-500">Cuándo toca</p>
            <p className="font-mono tabular-nums text-xl font-bold text-[#17365C] mt-0.5">
              {daysRemaining <= 0 ? (daysRemaining === 0 ? 'Hoy' : `${Math.abs(daysRemaining)} d atraso`) : `En ${daysRemaining} días`}
            </p>
          </div>
        </div>

        <div className="mt-5">
          <button
            type="button"
            onClick={() => {
              setModalOpen(true);
              setError(null);
            }}
            className="w-full min-h-[54px] rounded-2xl bg-[#2478D4] text-white font-bold text-base hover:bg-[#1c64b5] transition-colors flex items-center justify-center gap-2 shadow-xs"
          >
            <CalendarCheck className="w-5 h-5" />
            Ya hice la limpieza de hoy
          </button>
        </div>
      </section>

      <section className="rounded-3xl bg-white border border-slate-200/80 shadow-xs p-5">
        <h3 className="text-base font-bold text-[#17365C] mb-3">Historial de curaciones</h3>
        {family.careLogs.length === 0 ? (
          <div className="py-6 text-center text-xs text-slate-500">
            <Clock className="w-7 h-7 text-slate-300 mx-auto mb-2" />
            Aún no se han registrado curaciones. La próxima fecha se recalculará automáticamente al confirmar la primera limpieza.
          </div>
        ) : (
          <div className="divide-y divide-slate-100">
            {family.careLogs.map((log, idx) => {
              const cleaningNumber = family.careLogs.length - idx;
              const linkedPhotos = family.woundPhotos.filter((p) => p.careLogId === log.id);
              return (
                <div key={log.id} className="py-4 first:pt-0 last:pb-0">
                  <div className="flex items-start justify-between gap-3">
                    <div>
                      <p className="text-sm font-bold text-[#17365C] inline-flex items-center gap-1.5">
                        <CheckCircle2 className="w-4 h-4 text-[#24A56A]" />
                        Curación #{cleaningNumber}
                      </p>
                      <p className="text-xs text-slate-500 mt-0.5 tabular-nums">
                        {formatShortDateTime(log.completedAt, tz)} · Responsable: {log.completedByName}
                      </p>
                      {log.observations && (
                        <p className="text-sm text-[#243247] mt-2">{log.observations}</p>
                      )}
                    </div>
                  </div>
                  {linkedPhotos.length > 0 && (
                    <div className="mt-3 flex gap-2 overflow-x-auto">
                      {linkedPhotos.map((p) => (
                        <img
                          key={p.id}
                          src={p.signedUrl}
                          alt={`Foto curación ${cleaningNumber}`}
                          className="w-20 h-20 rounded-xl object-cover border border-slate-200 shrink-0"
                        />
                      ))}
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        )}
      </section>

      {modalOpen && (
        <div className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-[#17365C]/45 backdrop-blur-xs p-0 sm:p-4">
          <div className="w-full max-w-lg rounded-t-3xl sm:rounded-3xl bg-white p-6 shadow-xl max-h-[92vh] overflow-y-auto">
            <div className="w-10 h-1.5 bg-slate-200 rounded-full mx-auto mb-4 sm:hidden" />
            <div className="flex items-start justify-between gap-3 mb-4">
              <div>
                <h3 className="text-lg font-bold text-[#17365C]">Registrar limpieza y vendaje</h3>
                <p className="text-xs text-slate-500 mt-0.5">
                  Cuidador responsable: <strong className="text-[#17365C]">{caregiverName}</strong>
                </p>
              </div>
              <button
                type="button"
                onClick={() => setModalOpen(false)}
                className="min-h-[44px] min-w-[44px] flex items-center justify-center rounded-xl text-slate-400 hover:bg-slate-100"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleSubmit} className="space-y-4">
              <div className="rounded-xl bg-[#EAF3FF] px-3.5 py-2.5 text-xs text-[#17365C]">
                Al confirmar, la siguiente limpieza se programará automáticamente para dentro de{' '}
                <strong>{activity.frequencyDays} días</strong>.
              </div>

              <div>
                <label className="block text-xs font-semibold text-[#17365C] mb-1">
                  Observaciones de la curación
                </label>
                <textarea
                  rows={3}
                  value={observations}
                  onChange={(e) => setObservations(e.target.value)}
                  placeholder="Ej: Limpieza realizada con solución salina y cambio de gasa estéril."
                  className="w-full p-3 rounded-xl border border-slate-200 bg-[#F7F9FC] text-sm"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-[#17365C] mb-1.5">
                  Fotografía opcional de esta curación
                </label>
                <CameraCaptureWidget
                  onCaptured={setCapturedPhoto}
                  capturedPreview={capturedPhoto?.previewUrl || null}
                  onClear={() => setCapturedPhoto(null)}
                />
              </div>

              {error && (
                <div className="rounded-xl bg-[#E45858]/10 border border-[#E45858]/25 px-3.5 py-2.5 text-xs text-[#9e2a2a]">
                  {error}
                </div>
              )}

              <div className="grid grid-cols-2 gap-3 pt-2">
                <button
                  type="button"
                  onClick={() => setModalOpen(false)}
                  className="min-h-[48px] rounded-xl border border-slate-200 text-sm font-semibold text-slate-700"
                >
                  Cancelar
                </button>
                <button
                  type="submit"
                  disabled={submitting}
                  className="min-h-[48px] rounded-xl bg-[#24A56A] text-white text-sm font-semibold hover:bg-[#1e8e5a] disabled:opacity-60"
                >
                  {submitting ? 'Guardando...' : 'Confirmar limpieza'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
