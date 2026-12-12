import React, { useEffect, useState } from 'react';
import {
  CheckCircle2,
  Clock,
  AlertTriangle,
  Pill,
  Bandage,
  Camera,
  ArrowRight,
  CloudOff,
  Volume2,
  Square,
  BellRing,
  Heart,
  Sun,
  ClipboardCheck,
} from 'lucide-react';
import type { ComputedDoseSlot, FamilyState, PendingSyncAction } from '../types/app';
import {
  diffDaysYmd,
  formatRemainingLabel,
  formatShortDateTime,
  formatTime12h,
  formatYmdSpanish,
  getZonedNow,
} from '../lib/timeClient';

function formatTimeSpoken(hhmm: string): string {
  const [hStr, mStr] = hhmm.split(':');
  const h = Number(hStr);
  const m = Number(mStr);
  if (Number.isNaN(h) || Number.isNaN(m)) return hhmm;

  const minPart = m === 0 ? '' : m === 30 ? ' y media' : ` y ${m}`;
  if (h === 0) return `12${minPart} de la noche`;
  if (h < 12) return `${h}${minPart} de la mañana`;
  if (h === 12) return `12${minPart} del mediodía`;
  if (h <= 18) return `${h - 12}${minPart} de la tarde`;
  return `${h - 12}${minPart} de la noche`;
}

function formatUnitSpoken(unit: string): string {
  const clean = unit.trim().toLowerCase();
  if (clean === 'ml') return 'mililitros';
  if (clean === 'mg') return 'miligramos';
  if (clean === 'cc') return 'centímetros cúbicos';
  return unit;
}

function formatDoseSpoken(dose: string): string {
  return dose.replace('.', ' punto ');
}

interface DashboardTabProps {
  family: FamilyState;
  todaySlots: ComputedDoseSlot[];
  pendingQueue: PendingSyncAction[];
  onRegisterDose: (slot: ComputedDoseSlot) => void;
  onNavigateTab: (tab: 'inicio' | 'medicamentos' | 'curaciones' | 'fotos' | 'historial') => void;
  onQuickPhoto: () => void;
  onQuickCare: () => void;
  onOpenNotifications: () => void;
  onOpenSecretDate: () => void;
}

export const DashboardTab: React.FC<DashboardTabProps> = ({
  family,
  todaySlots,
  pendingQueue,
  onRegisterDose,
  onNavigateTab,
  onQuickPhoto,
  onQuickCare,
  onOpenNotifications,
  onOpenSecretDate,
}) => {
  const tz = family.group.timezone || 'America/Bogota';
  const zonedNow = getZonedNow(tz);

  const activeMeds = family.medications.filter((m) => m.confirmedByParents && m.active);
  const unconfirmedMeds = family.medications.filter((m) => !m.confirmedByParents);
  const maxDuration = family.medications.reduce((acc, m) => Math.max(acc, m.durationDays), 7);
  const elapsedDays = Math.max(
    1,
    diffDaysYmd(family.group.treatmentStartDate, zonedNow.dateStr) + 1,
  );
  const currentDayDisplay = Math.min(elapsedDays, maxDuration);
  const progressPct = Math.min(100, Math.max(5, Math.round((currentDayDisplay / maxDuration) * 100)));

  const administeredToday = todaySlots.filter(
    (s) => s.state === 'administered' || s.state === 'delayed',
  );
  const pendingToday = todaySlots.filter(
    (s) =>
      s.state === 'pending' ||
      s.state === 'due_soon' ||
      s.state === 'overdue' ||
      s.state === 'pending_sync',
  );

  // Next actionable slot (not pending_sync)
  const nextActionSlot =
    pendingToday.find((s) => s.state !== 'pending_sync') || null;

  const orderedSlots = [...pendingToday, ...todaySlots.filter((s) => !pendingToday.includes(s))];

  const careActivity = family.careActivities[0] || null;
  const careDaysRemaining = careActivity
    ? diffDaysYmd(zonedNow.dateStr, careActivity.nextDueDate)
    : null;

  const latestPhoto = family.woundPhotos[0] || null;
  const recentAudit = family.auditLogs.slice(0, 4);

  const [isSpeaking, setIsSpeaking] = useState(false);
  const [speechUnavailable, setSpeechUnavailable] = useState(false);

  useEffect(() => {
    return () => {
      if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
        window.speechSynthesis.cancel();
      }
    };
  }, []);

  const buildPendingSpeechText = () => {
    const childName = family.child.name;

    if (unconfirmedMeds.length > 0 && activeMeds.length === 0) {
      return `Hola. Todavía falta poner los horarios de las medicinas de ${childName}. Toca el botón Poner horarios ahora.`;
    }

    if (todaySlots.length === 0) {
      return `Hola. No hay medicinas programadas para hoy para ${childName}.`;
    }

    if (pendingToday.length === 0) {
      let msg = `¡Muy bien! Todas las medicinas de ${childName} para hoy ya fueron dadas.`;
      if (careActivity && careDaysRemaining !== null && careDaysRemaining <= 0) {
        msg += ' Recuerda que hoy toca la limpieza de la herida.';
      }
      return msg;
    }

    const intro =
      pendingToday.length === 1
        ? `Hola. Para hoy queda pendiente una medicina para ${childName}: `
        : `Hola. Para hoy quedan pendientes ${pendingToday.length} medicinas para ${childName}: `;

    const parts = pendingToday.map((slot, index) => {
      const spokenDose = formatDoseSpoken(slot.medication.dose);
      const spokenUnit = formatUnitSpoken(slot.medication.unit);
      const spokenTime = formatTimeSpoken(slot.scheduledTime);
      const statusHint =
        slot.state === 'overdue'
          ? 'ya pasó la hora, toca dársela ahora'
          : slot.state === 'due_soon'
            ? 'toca pronto'
            : formatRemainingLabel(slot.minutesDelta);
      const prefix = pendingToday.length > 1 ? `${index + 1}. ` : '';
      return `${prefix}${slot.medication.name}, ${spokenDose} ${spokenUnit}, a las ${spokenTime}, ${statusHint}.`;
    });

    let closing = '';
    if (careActivity && careDaysRemaining !== null && careDaysRemaining <= 0) {
      closing = ' Recuerda también que hoy toca la limpieza de la herida.';
    }

    return `${intro}${parts.join(' ')}${closing}`;
  };

  const handleToggleSpeech = () => {
    if (typeof window === 'undefined' || !('speechSynthesis' in window)) {
      setSpeechUnavailable(true);
      return;
    }

    if (isSpeaking) {
      window.speechSynthesis.cancel();
      setIsSpeaking(false);
      return;
    }

    setSpeechUnavailable(false);
    window.speechSynthesis.cancel();

    const utterance = new SpeechSynthesisUtterance(buildPendingSpeechText());
    utterance.lang = 'es-CO';
    utterance.rate = 0.92;
    utterance.pitch = 1;

    const voices = window.speechSynthesis.getVoices();
    const preferredVoice =
      voices.find((v) => v.lang.toLowerCase() === 'es-co') ||
      voices.find((v) => v.lang.toLowerCase() === 'es-419') ||
      voices.find((v) => v.lang.toLowerCase() === 'es-mx') ||
      voices.find((v) => v.lang.toLowerCase() === 'es-us') ||
      voices.find((v) => v.lang.toLowerCase().startsWith('es'));
    if (preferredVoice) {
      utterance.voice = preferredVoice;
    }

    utterance.onend = () => setIsSpeaking(false);
    utterance.onerror = () => setIsSpeaking(false);

    setIsSpeaking(true);
    window.speechSynthesis.speak(utterance);
  };

  const hasAnyMedPlan = activeMeds.length > 0 || unconfirmedMeds.length > 0;

  const treatmentStatusText =
    unconfirmedMeds.length > 0 && activeMeds.length === 0
      ? 'Falta poner los horarios'
      : activeMeds.length === 0
        ? 'Día tranquilo · Sin medicinas activas'
        : pendingToday.some((s) => s.state === 'overdue')
          ? 'Hay una medicina pendiente'
          : 'Todo va al día';

  return (
    <div className="space-y-6">
      {/* Main Hero Card: Clear focal summary */}
      <section className="rounded-3xl bg-white border border-slate-200/80 shadow-xs p-5 sm:p-6">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div>
            <p className="text-sm font-semibold text-[#2478D4]">
              {treatmentStatusText}
            </p>
            <h2 className="font-display text-2xl sm:text-3xl font-semibold text-[#17365C] tracking-tight mt-0.5 [text-wrap:balance]">
              Hola, estamos cuidando de {family.child.name}
            </h2>
            <p className="text-sm text-[#243247]/80 mt-1">
              {hasAnyMedPlan
                ? `Día ${currentDayDisplay} de ${maxDuration} del tratamiento · Toca un botón cuando termines una tarea.`
                : 'Espacio listo y tranquilo · Puedes anotar curaciones, guardar fotos o agregar medicinas cuando lo necesites.'}
            </p>
          </div>
          <div className="flex items-center justify-between sm:justify-end gap-4 shrink-0">
            <button
              type="button"
              onClick={handleToggleSpeech}
              className={`min-h-[48px] px-4 py-2.5 rounded-2xl text-sm font-bold transition-colors flex items-center gap-2 whitespace-nowrap ${
                isSpeaking
                  ? 'bg-[#17365C] text-white hover:bg-[#1e4675]'
                  : 'bg-[#EAF3FF] text-[#17365C] hover:bg-[#dcebff]'
              }`}
              aria-pressed={isSpeaking}
            >
              {isSpeaking ? (
                <>
                  <Square className="w-4 h-4 fill-current text-white" />
                  Detener audio
                </>
              ) : (
                <>
                  <Volume2 className="w-5 h-5 text-[#2478D4]" />
                  Escuchar pendientes
                </>
              )}
            </button>

            {hasAnyMedPlan && (
              <div className="text-right">
                <p className="text-xs text-slate-500">Avance</p>
                <p className="font-mono tabular-nums text-2xl font-bold text-[#17365C]">
                  {progressPct}%
                </p>
              </div>
            )}
          </div>
        </div>

        {speechUnavailable && (
          <p className="mt-3 text-xs text-[#9b6010]">
            Este navegador no permite lectura en voz alta. Prueba abrir la aplicación en Chrome o Safari.
          </p>
        )}

        {hasAnyMedPlan ? (
          <div className="mt-4">
            <div className="h-2.5 w-full rounded-full bg-[#EAF3FF] overflow-hidden">
              <div
                className="h-full rounded-full bg-[#2478D4] transition-all duration-300"
                style={{ width: `${progressPct}%` }}
              />
            </div>
          </div>
        ) : (
          <div className="mt-4 border-t border-slate-100" />
        )}

        {/* Single primary focal action: What needs attention RIGHT NOW */}
        {unconfirmedMeds.length > 0 ? (
          <div className="mt-5 rounded-2xl bg-[#F2A43A]/12 border border-[#F2A43A]/35 p-4 sm:p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <div className="text-[#17365C]">
              <p className="text-base font-bold">
                Paso 1: Poner las horas de las medicinas
              </p>
              <p className="text-sm text-[#243247]/80 mt-1">
                Faltan {unconfirmedMeds.length}{' '}
                {unconfirmedMeds.length === 1 ? 'medicina' : 'medicinas'} por confirmar horario para activar los avisos.
              </p>
            </div>
            <button
              type="button"
              onClick={() => onNavigateTab('medicamentos')}
              className="min-h-[50px] px-5 py-3 rounded-xl bg-[#17365C] text-white text-sm font-bold hover:bg-[#1e4675] transition-colors flex items-center justify-center gap-2 whitespace-nowrap shrink-0"
            >
              Poner horarios ahora
              <ArrowRight className="w-4 h-4" />
            </button>
          </div>
        ) : nextActionSlot ? (
          <div
            className={`mt-5 rounded-2xl border p-4 sm:p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4 ${
              nextActionSlot.state === 'overdue'
                ? 'bg-[#E45858]/8 border-[#E45858]/35'
                : nextActionSlot.state === 'due_soon'
                  ? 'bg-[#F2A43A]/10 border-[#F2A43A]/40'
                  : 'bg-[#EAF3FF]/70 border-[#2478D4]/25'
            }`}
          >
            <div>
              <p
                className={`text-xs font-bold ${
                  nextActionSlot.state === 'overdue'
                    ? 'text-[#E45858]'
                    : nextActionSlot.state === 'due_soon'
                      ? 'text-[#b97316]'
                      : 'text-[#2478D4]'
                }`}
              >
                {nextActionSlot.state === 'overdue'
                  ? 'Toca ahora (atrasada)'
                  : nextActionSlot.state === 'due_soon'
                    ? 'Siguiente medicina (pronto)'
                    : 'Próxima medicina de hoy'}
              </p>
              <h3 className="text-xl font-bold text-[#17365C] mt-0.5">
                {nextActionSlot.medication.dose} {nextActionSlot.medication.unit} de{' '}
                {nextActionSlot.medication.name}
              </h3>
              <p className="text-sm text-[#243247] mt-1 tabular-nums">
                Hora: <strong>{formatTime12h(nextActionSlot.scheduledTime)}</strong> ·{' '}
                {formatRemainingLabel(nextActionSlot.minutesDelta)}
              </p>
            </div>
            <button
              type="button"
              onClick={() => onRegisterDose(nextActionSlot)}
              className={`min-h-[54px] px-6 py-3 rounded-2xl text-white text-base font-bold transition-colors flex items-center justify-center gap-2 whitespace-nowrap shrink-0 shadow-xs ${
                nextActionSlot.state === 'overdue'
                  ? 'bg-[#E45858] hover:bg-[#cf4545]'
                  : 'bg-[#2478D4] hover:bg-[#1c64b5]'
              }`}
            >
              <CheckCircle2 className="w-5 h-5" />
              Ya le di esta medicina
            </button>
          </div>
        ) : todaySlots.length > 0 ? (
          <div className="mt-5 rounded-2xl bg-[#24A56A]/10 border border-[#24A56A]/30 p-4 flex items-center gap-3 text-[#177046]">
            <CheckCircle2 className="w-6 h-6 shrink-0" />
            <div>
              <p className="text-base font-bold">¡Todas las medicinas de hoy están listas!</p>
              <p className="text-sm opacity-90">
                Buen trabajo. Cuando toque la siguiente dosis te avisaremos.
              </p>
            </div>
          </div>
        ) : null}

        {/* Big friendly 1-tap shortcuts for Mom */}
        <div className="mt-5 grid grid-cols-1 sm:grid-cols-2 gap-3">
          <button
            type="button"
            onClick={onQuickPhoto}
            className="min-h-[56px] rounded-2xl bg-[#F7F9FC] hover:bg-[#EAF3FF] border border-slate-200/80 px-4 py-3 text-left flex items-center justify-between gap-3 transition-colors"
          >
            <div className="flex items-center gap-3">
              <div className="w-10 h-10 rounded-xl bg-[#EAF3FF] text-[#2478D4] flex items-center justify-center shrink-0">
                <Camera className="w-5 h-5" />
              </div>
              <div>
                <p className="text-sm font-bold text-[#17365C]">Tomar foto de la herida</p>
                <p className="text-xs text-slate-500">Para guardar cómo va sanando</p>
              </div>
            </div>
            <ArrowRight className="w-4 h-4 text-[#2478D4] shrink-0" />
          </button>

          <button
            type="button"
            onClick={onQuickCare}
            className="min-h-[56px] rounded-2xl bg-[#F7F9FC] hover:bg-[#EAF3FF] border border-slate-200/80 px-4 py-3 text-left flex items-center justify-between gap-3 transition-colors"
          >
            <div className="flex items-center gap-3">
              <div className="w-10 h-10 rounded-xl bg-[#EAF3FF] text-[#2478D4] flex items-center justify-center shrink-0">
                <Bandage className="w-5 h-5" />
              </div>
              <div>
                <p className="text-sm font-bold text-[#17365C]">Anotar curación o vendaje</p>
                <p className="text-xs text-slate-500">
                  {careDaysRemaining === null
                    ? 'Limpieza periódica'
                    : careDaysRemaining <= 0
                      ? 'Toca hoy'
                      : `Faltan ${careDaysRemaining} ${careDaysRemaining === 1 ? 'día' : 'días'}`}
                </p>
              </div>
            </div>
            <ArrowRight className="w-4 h-4 text-[#2478D4] shrink-0" />
          </button>
        </div>
      </section>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* Left/Main Column: Todas las medicinas de hoy */}
        <section className="lg:col-span-7 space-y-3.5">
          <div className="flex items-center justify-between">
            <h3 className="text-lg font-bold text-[#17365C]">Medicinas de hoy</h3>
            <span className="text-sm text-slate-500 tabular-nums font-medium">
              {administeredToday.length} de {todaySlots.length} listas
            </span>
          </div>

          {orderedSlots.length === 0 ? (
            <div className="rounded-3xl bg-white border border-slate-200/80 shadow-xs p-7 sm:p-9 text-center">
              <div
                className={`w-16 h-16 rounded-2xl mx-auto mb-4 flex items-center justify-center ${
                  unconfirmedMeds.length > 0
                    ? 'bg-[#F2A43A]/15 text-[#b97316]'
                    : 'bg-[#EAF3FF] text-[#2478D4]'
                }`}
              >
                {unconfirmedMeds.length > 0 ? (
                  <Clock className="w-8 h-8" />
                ) : activeMeds.length === 0 ? (
                  <Sun className="w-8 h-8" />
                ) : (
                  <Pill className="w-8 h-8" />
                )}
              </div>

              <h4 className="font-display text-xl sm:text-2xl font-semibold text-[#17365C] [text-wrap:balance]">
                {unconfirmedMeds.length > 0
                  ? 'Falta elegir las horas del día'
                  : activeMeds.length === 0
                    ? 'Sin medicinas activas por ahora'
                    : 'Hoy no hay tomas programadas'}
              </h4>

              <p className="text-sm text-[#243247]/75 mt-2 max-w-md mx-auto leading-relaxed">
                {unconfirmedMeds.length > 0
                  ? `Confirma a qué hora toma ${family.child.name} cada medicina para ver aquí los recordatorios del día.`
                  : activeMeds.length === 0
                    ? `Todo está tranquilo para ${family.child.name}. Cuando el pediatra indique una medicina, agrégala para llevar el control juntos.`
                    : `Las medicinas registradas no tienen dosis programadas para esta fecha.`}
              </p>

              <button
                type="button"
                onClick={() => onNavigateTab('medicamentos')}
                className={`mt-5 min-h-[48px] px-6 py-3 rounded-xl text-sm font-bold transition-colors inline-flex items-center justify-center gap-2 whitespace-nowrap ${
                  unconfirmedMeds.length > 0
                    ? 'bg-[#17365C] hover:bg-[#1e4675] text-white'
                    : 'bg-[#2478D4] hover:bg-[#1c64b5] text-white'
                }`}
              >
                <span>
                  {unconfirmedMeds.length > 0
                    ? 'Poner horarios ahora'
                    : activeMeds.length === 0
                      ? 'Agregar medicina'
                      : 'Ver plan de medicinas'}
                </span>
                <ArrowRight className="w-4 h-4" />
              </button>
            </div>
          ) : (
            <div className="space-y-3">
              {orderedSlots.map((slot) => {
                const isDone =
                  slot.state === 'administered' ||
                  slot.state === 'delayed' ||
                  slot.state === 'omitted';
                const isPendingSync = slot.state === 'pending_sync';

                let statusLabel = 'Por dar';
                let statusColor = 'text-[#2478D4]';
                let StatusIcon = Clock;

                if (slot.state === 'administered') {
                  statusLabel = 'Ya tomada';
                  statusColor = 'text-[#24A56A]';
                  StatusIcon = CheckCircle2;
                } else if (slot.state === 'delayed') {
                  statusLabel = 'Tomada un poco tarde';
                  statusColor = 'text-[#24A56A]';
                  StatusIcon = CheckCircle2;
                } else if (slot.state === 'omitted') {
                  statusLabel = 'No se dio';
                  statusColor = 'text-[#E45858]';
                  StatusIcon = AlertTriangle;
                } else if (isPendingSync) {
                  statusLabel = 'Se enviará al volver el internet';
                  statusColor = 'text-[#F2A43A]';
                  StatusIcon = CloudOff;
                } else if (slot.state === 'overdue') {
                  statusLabel = 'Ya pasó la hora';
                  statusColor = 'text-[#E45858]';
                  StatusIcon = AlertTriangle;
                } else if (slot.state === 'due_soon') {
                  statusLabel = 'Toca pronto';
                  statusColor = 'text-[#F2A43A]';
                  StatusIcon = Clock;
                }

                return (
                  <div
                    key={`${slot.medication.id}-${slot.scheduledAt}`}
                    className={`rounded-2xl border p-4 sm:p-5 transition-colors ${
                      isDone
                        ? 'bg-white/80 border-slate-200/70'
                        : slot.state === 'overdue'
                          ? 'bg-white border-[#E45858]/40 shadow-xs'
                          : slot.state === 'due_soon'
                            ? 'bg-white border-[#F2A43A]/45 shadow-xs'
                            : 'bg-white border-slate-200/80 shadow-xs'
                    }`}
                  >
                    <div className="flex items-start justify-between gap-3">
                      <div>
                        <p className="text-xs text-slate-500">
                          {slot.medication.presentation}
                        </p>
                        <h4 className="text-lg font-bold text-[#17365C] mt-0.5">
                          {slot.medication.name}
                        </h4>
                      </div>
                      <div className="text-right shrink-0">
                        <p className="font-mono tabular-nums text-xl font-bold text-[#2478D4]">
                          {slot.medication.dose} {slot.medication.unit}
                        </p>
                      </div>
                    </div>

                    <div className="mt-3 flex flex-wrap items-center gap-x-3 gap-y-1 text-sm text-slate-600">
                      <span className="font-mono tabular-nums font-semibold text-[#17365C]">
                        Hora: {formatTime12h(slot.scheduledTime)}
                      </span>
                      <span aria-hidden="true">·</span>
                      {!isDone && !isPendingSync && (
                        <>
                          <span className="tabular-nums font-medium">
                            {formatRemainingLabel(slot.minutesDelta)}
                          </span>
                          <span aria-hidden="true">·</span>
                        </>
                      )}
                      <span className={`inline-flex items-center gap-1 font-semibold ${statusColor}`}>
                        <StatusIcon className="w-4 h-4" />
                        {statusLabel}
                      </span>
                    </div>

                    {slot.doseLog ? (
                      <div className="mt-3 pt-3 border-t border-slate-100 text-sm text-slate-600 flex flex-wrap items-center justify-between gap-2">
                        <span>
                          La dio <strong className="text-[#17365C]">{slot.doseLog.administeredByName}</strong>
                        </span>
                        {slot.doseLog.administeredAt && (
                          <span className="tabular-nums text-xs text-slate-500">
                            {formatShortDateTime(slot.doseLog.administeredAt, tz)}
                          </span>
                        )}
                      </div>
                    ) : isPendingSync ? (
                      <div className="mt-3 pt-3 border-t border-slate-100 text-xs text-[#9b6010]">
                        Anotado en este celular. Se enviará automáticamente cuando regrese el internet.
                      </div>
                    ) : (
                      <div className="mt-4">
                        <button
                          type="button"
                          onClick={() => onRegisterDose(slot)}
                          className={`w-full min-h-[50px] rounded-xl font-bold text-base transition-colors flex items-center justify-center gap-2 ${
                            slot.state === 'overdue'
                              ? 'bg-[#E45858] hover:bg-[#d14545] text-white'
                              : 'bg-[#2478D4] hover:bg-[#1c64b5] text-white'
                          }`}
                        >
                          Ya le di esta dosis
                        </button>
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          )}
        </section>

        {/* Right Column: Resumen del día + Últimos movimientos */}
        <div className="lg:col-span-5 space-y-6">
          <section className="rounded-3xl bg-white border border-slate-200/80 shadow-xs p-5 space-y-4">
            <h3 className="text-lg font-bold text-[#17365C]">Resumen de hoy</h3>

            <div className="grid grid-cols-2 gap-3">
              <div className="rounded-2xl bg-[#F7F9FC] p-3.5 border border-slate-200/60">
                <p className="text-xs text-slate-500">Ya dadas</p>
                <p
                  className={`font-mono tabular-nums text-2xl font-bold mt-1 ${
                    administeredToday.length > 0 ? 'text-[#24A56A]' : 'text-slate-400'
                  }`}
                >
                  {administeredToday.length}
                </p>
              </div>
              <div className="rounded-2xl bg-[#F7F9FC] p-3.5 border border-slate-200/60">
                <p className="text-xs text-slate-500">Faltan hoy</p>
                <p
                  className={`font-mono tabular-nums text-2xl font-bold mt-1 ${
                    pendingToday.length > 0 ? 'text-[#F2A43A]' : 'text-slate-400'
                  }`}
                >
                  {pendingToday.length}
                </p>
              </div>
            </div>

            {careActivity && (
              <button
                type="button"
                onClick={() => onNavigateTab('curaciones')}
                className="w-full text-left rounded-2xl bg-[#EAF3FF]/60 hover:bg-[#EAF3FF] transition-colors p-4 flex items-center justify-between gap-3"
              >
                <div className="flex items-start gap-3">
                  <div className="w-10 h-10 rounded-xl bg-white flex items-center justify-center text-[#2478D4] shrink-0">
                    <Bandage className="w-5 h-5" />
                  </div>
                  <div>
                    <p className="text-xs font-semibold text-[#2478D4]">Próxima limpieza</p>
                    <p className="text-sm font-bold text-[#17365C] mt-0.5">
                      {formatYmdSpanish(careActivity.nextDueDate)}
                    </p>
                    <p className="text-xs text-slate-600 mt-0.5 tabular-nums">
                      {careDaysRemaining === null
                        ? ''
                        : careDaysRemaining <= 0
                          ? 'Toca hoy'
                          : `Faltan ${careDaysRemaining} ${careDaysRemaining === 1 ? 'día' : 'días'}`}
                    </p>
                  </div>
                </div>
                <ArrowRight className="w-4 h-4 text-[#2478D4] shrink-0" />
              </button>
            )}

            <button
              type="button"
              onClick={() => onNavigateTab('fotos')}
              className="w-full text-left rounded-2xl bg-[#F7F9FC] hover:bg-slate-100/80 transition-colors p-3.5 border border-slate-200/60 flex items-center gap-3.5"
            >
              {latestPhoto ? (
                <img
                  src={latestPhoto.signedUrl}
                  alt="Última fotografía registrada"
                  className="w-14 h-14 rounded-xl object-cover shrink-0 bg-slate-200"
                />
              ) : (
                <div className="w-14 h-14 rounded-xl border border-dashed border-[#2478D4]/30 bg-[#EAF3FF]/60 flex items-center justify-center text-[#2478D4] shrink-0">
                  <Camera className="w-5 h-5" />
                </div>
              )}
              <div className="min-w-0 flex-1">
                <p className="text-sm font-bold text-[#17365C]">Última foto</p>
                {latestPhoto ? (
                  <p className="text-xs text-slate-500 truncate mt-0.5">
                    {formatShortDateTime(latestPhoto.capturedAt, tz)} · {latestPhoto.uploadedByName}
                  </p>
                ) : (
                  <p className="text-xs text-slate-500 mt-0.5">
                    Toca para tomar la primera foto
                  </p>
                )}
              </div>
              <ArrowRight className="w-4 h-4 text-slate-400 shrink-0" />
            </button>

            <button
              type="button"
              onClick={onOpenNotifications}
              className="w-full text-left rounded-2xl bg-[#EAF3FF]/70 hover:bg-[#EAF3FF] transition-colors p-3.5 border border-[#2478D4]/20 flex items-center justify-between gap-3 min-h-[56px]"
            >
              <div className="flex items-center gap-3 min-w-0">
                <div className="w-10 h-10 rounded-xl bg-white flex items-center justify-center text-[#2478D4] shrink-0">
                  <BellRing className="w-5 h-5" />
                </div>
                <div className="min-w-0">
                  <p className="text-sm font-bold text-[#17365C]">Personalizar avisos</p>
                  <p className="text-xs text-slate-600 truncate">
                    {family.hasPushSubscription
                      ? 'Medicinas y curaciones activos en este celular'
                      : 'Toca para elegir horarios de aviso'}
                  </p>
                </div>
              </div>
              <ArrowRight className="w-4 h-4 text-[#2478D4] shrink-0" />
            </button>

            {pendingQueue.length > 0 && (
              <div className="rounded-2xl bg-[#F2A43A]/15 border border-[#F2A43A]/40 p-3.5 text-xs text-[#8a5209]">
                Hay <strong>{pendingQueue.length}</strong> registro(s) guardados sin internet esperando señal.
              </div>
            )}
          </section>

          {/* Últimos movimientos */}
          <section className="rounded-3xl bg-white border border-slate-200/80 shadow-xs p-5">
            <div className="flex items-center justify-between mb-3.5">
              <h3 className="text-lg font-bold text-[#17365C]">Lo último que se hizo</h3>
              <button
                type="button"
                onClick={() => onNavigateTab('historial')}
                className="text-xs font-semibold text-[#2478D4] hover:underline min-h-[40px] px-2"
              >
                Ver todo
              </button>
            </div>

            {recentAudit.length === 0 ? (
              <div className="rounded-2xl bg-[#F7F9FC] border border-slate-200/60 p-5 text-center space-y-2">
                <div className="w-11 h-11 rounded-2xl bg-[#EAF3FF] text-[#2478D4] mx-auto flex items-center justify-center">
                  <ClipboardCheck className="w-5 h-5" />
                </div>
                <p className="text-sm font-bold text-[#17365C]">
                  Sin movimientos por ahora
                </p>
                <p className="text-xs text-slate-500 leading-relaxed max-w-xs mx-auto">
                  Cada dosis, curación o foto que guarden papá o mamá aparecerá aquí al instante.
                </p>
              </div>
            ) : (
              <div className="divide-y divide-slate-100">
                {recentAudit.map((item) => (
                  <div key={item.id} className="py-3 first:pt-0 last:pb-0">
                    <p className="text-sm text-[#243247] leading-snug">{item.description}</p>
                    <p className="text-xs text-slate-400 mt-1 tabular-nums">
                      {item.userName} · {formatShortDateTime(item.createdAt, tz)}
                    </p>
                  </div>
                ))}
              </div>
            )}
          </section>
        </div>
      </div>

      {/* Discreet Secret Trigger */}
      <div className="pt-2 flex justify-center">
        <button
          type="button"
          onClick={onOpenSecretDate}
          className="min-h-[44px] px-4 rounded-xl text-xs font-medium text-slate-400 hover:text-[#E45858] hover:bg-[#FFF0F2]/70 transition-colors flex items-center gap-1.5"
          aria-label="Abrir mensaje secreto"
        >
          <Heart className="w-3.5 h-3.5 text-[#E45858]/70" />
          <span>Un secreto para Mamá</span>
        </button>
      </div>
    </div>
  );
};
