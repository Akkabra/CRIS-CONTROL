import React, { useState } from 'react';
import {
  CheckCircle2,
  Clock,
  Edit3,
  Plus,
  ShieldAlert,
  X,
  MessageSquarePlus,
} from 'lucide-react';
import type { ComputedDoseSlot, DoseLog, FamilyState, Medication } from '../types/app';
import { authFetch } from '../lib/firebase';
import {
  formatTime12h,
  formatYmdSpanish,
  getZonedNow,
} from '../lib/timeClient';

interface MedicationsTabProps {
  family: FamilyState;
  todaySlots: ComputedDoseSlot[];
  onRefresh: () => Promise<void>;
  onRegisterDose: (slot: ComputedDoseSlot) => void;
}

export const MedicationsTab: React.FC<MedicationsTabProps> = ({
  family,
  todaySlots,
  onRefresh,
  onRegisterDose,
}) => {
  const tz = family.group.timezone || 'America/Bogota';
  const todayYmd = getZonedNow(tz).dateStr;

  const [editingMed, setEditingMed] = useState<Medication | null>(null);
  const [creatingNew, setCreatingNew] = useState(false);

  // Form state for editing/creating
  const [name, setName] = useState('');
  const [presentation, setPresentation] = useState('');
  const [dose, setDose] = useState('');
  const [unit, setUnit] = useState('ml');
  const [durationDays, setDurationDays] = useState(7);
  const [startDate, setStartDate] = useState(todayYmd);
  const [instructions, setInstructions] = useState('');
  const [times, setTimes] = useState<string[]>(['08:00', '20:00']);
  const [active, setActive] = useState(true);
  const [confirmEditChecked, setConfirmEditChecked] = useState(false);
  const [saving, setSaving] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);

  // Annotation modal
  const [annotatingLog, setAnnotatingLog] = useState<DoseLog | null>(null);
  const [annotationText, setAnnotationText] = useState('');

  const openEditModal = (med: Medication) => {
    setEditingMed(med);
    setCreatingNew(false);
    setName(med.name);
    setPresentation(med.presentation);
    setDose(med.dose);
    setUnit(med.unit);
    setDurationDays(med.durationDays);
    setStartDate(med.startDate);
    setInstructions(med.instructions);
    const existingTimes = med.schedules.map((s) => s.scheduledTime);
    if (existingTimes.length > 0) {
      setTimes(existingTimes);
    } else {
      setTimes(Array.from({ length: Math.max(1, med.frequency) }, () => '08:00'));
    }
    setActive(med.confirmedByParents ? med.active : true);
    setConfirmEditChecked(false);
    setFormError(null);
  };

  const openNewModal = () => {
    setEditingMed(null);
    setCreatingNew(true);
    setName('');
    setPresentation('Jarabe');
    setDose('');
    setUnit('ml');
    setDurationDays(5);
    setStartDate(todayYmd);
    setInstructions('');
    setTimes(['08:00', '20:00']);
    setActive(true);
    setConfirmEditChecked(true);
    setFormError(null);
  };

  const handleTimeCountChange = (count: number) => {
    const safeCount = Math.max(1, Math.min(6, count));
    setTimes((prev) => {
      if (prev.length === safeCount) return prev;
      if (prev.length > safeCount) return prev.slice(0, safeCount);
      return [...prev, ...Array.from({ length: safeCount - prev.length }, () => '12:00')];
    });
  };

  const handleSaveMedication = async (e: React.FormEvent) => {
    e.preventDefault();
    setFormError(null);
    if (!name.trim() || !dose.trim()) {
      setFormError('Completa el nombre y la dosis del medicamento.');
      return;
    }
    if (!confirmEditChecked) {
      setFormError('Marca la casilla de confirmación de fórmula médica antes de guardar.');
      return;
    }

    setSaving(true);
    try {
      const endpoint = creatingNew ? '/api/medications' : `/api/medications/${editingMed!.id}`;
      const method = creatingNew ? 'POST' : 'PUT';
      const res = await authFetch(endpoint, {
        method,
        body: JSON.stringify({
          name: name.trim(),
          presentation: presentation.trim(),
          dose: dose.trim(),
          unit: unit.trim(),
          frequency: times.length,
          durationDays,
          startDate,
          instructions: instructions.trim(),
          scheduledTimes: times,
          active,
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'No se pudo guardar el medicamento.');
      setEditingMed(null);
      setCreatingNew(false);
      await onRefresh();
    } catch (err: unknown) {
      setFormError(err instanceof Error ? err.message : 'Error al guardar.');
    } finally {
      setSaving(false);
    }
  };

  const handleSaveAnnotation = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!annotatingLog || !annotationText.trim()) return;
    setSaving(true);
    try {
      const res = await authFetch(`/api/doses/${annotatingLog.id}/annotate`, {
        method: 'POST',
        body: JSON.stringify({ correctionNote: annotationText.trim() }),
      });
      if (res.ok) {
        setAnnotatingLog(null);
        setAnnotationText('');
        await onRefresh();
      }
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between gap-3">
        <div>
          <h2 className="text-xl font-bold text-[#17365C]">Medicinas de {family.child.name}</h2>
          <p className="text-sm text-slate-500 mt-0.5">
            Aquí ves todas las medicinas y sus horarios
          </p>
        </div>
        <button
          type="button"
          onClick={openNewModal}
          className="min-h-[46px] px-4 py-2 rounded-xl bg-[#2478D4] text-white text-sm font-bold hover:bg-[#1c64b5] transition-colors flex items-center gap-1.5 whitespace-nowrap shrink-0"
        >
          <Plus className="w-4 h-4" />
          Agregar
        </button>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        {family.medications.map((med) => {
          const needsConfirmation = !med.confirmedByParents;
          const medTodaySlots = todaySlots.filter((s) => s.medication.id === med.id);

          return (
            <article
              key={med.id}
              className={`rounded-3xl bg-white border p-5 shadow-xs flex flex-col justify-between ${
                needsConfirmation ? 'border-[#F2A43A]/60' : 'border-slate-200/80'
              }`}
            >
              <div>
                <div className="flex items-start justify-between gap-3">
                  <div>
                    <p className="text-xs text-slate-500">
                      {med.presentation} · {med.frequency} veces al día · {med.durationDays} días
                    </p>
                    <h3 className="text-lg font-bold text-[#17365C] mt-0.5">{med.name}</h3>
                  </div>
                  <p className="font-mono tabular-nums text-lg font-bold text-[#2478D4] shrink-0">
                    {med.dose} {med.unit}
                  </p>
                </div>

                {needsConfirmation ? (
                  <div className="mt-4 rounded-2xl bg-[#F2A43A]/12 border border-[#F2A43A]/35 p-3.5 text-sm text-[#8a5209] flex items-start gap-2.5">
                    <ShieldAlert className="w-5 h-5 shrink-0 mt-0.5 text-[#F2A43A]" />
                    <div>
                      <p className="font-bold">Falta poner las horas</p>
                      <p className="text-xs mt-0.5">
                        Toca el botón azul de abajo para elegir a qué horas se toma esta medicina.
                      </p>
                    </div>
                  </div>
                ) : (
                  <div className="mt-4 space-y-2 text-sm text-slate-600">
                    <div className="flex items-center justify-between">
                      <span>Estado</span>
                      <span className={`font-semibold ${med.active ? 'text-[#24A56A]' : 'text-slate-500'}`}>
                        {med.active ? 'Activa' : 'Terminada / Pausada'}
                      </span>
                    </div>
                    <div className="flex items-center justify-between">
                      <span>Fechas</span>
                      <span className="tabular-nums text-xs">
                        {formatYmdSpanish(med.startDate)} – {formatYmdSpanish(med.endDate)}
                      </span>
                    </div>
                    <div className="flex items-center justify-between gap-2">
                      <span>Horas</span>
                      <span className="font-mono tabular-nums font-semibold text-[#17365C] text-xs text-right">
                        {med.schedules.map((s) => formatTime12h(s.scheduledTime)).join(' · ')}
                      </span>
                    </div>
                  </div>
                )}

                {med.instructions && (
                  <p className="mt-3 text-xs text-slate-600 bg-[#F7F9FC] rounded-xl p-3">
                    {med.instructions}
                  </p>
                )}

                {medTodaySlots.length > 0 && (
                  <div className="mt-4 pt-3 border-t border-slate-100 space-y-2">
                    <p className="text-xs font-semibold text-[#17365C]">Tomas de hoy</p>
                    {medTodaySlots.map((slot) => (
                      <div
                        key={slot.scheduledAt}
                        className="flex items-center justify-between gap-2 text-xs bg-[#F7F9FC] rounded-xl px-3 py-2"
                      >
                        <div className="flex items-center gap-2">
                          <span className="font-mono tabular-nums font-semibold text-[#17365C]">
                            {formatTime12h(slot.scheduledTime)}
                          </span>
                          {slot.doseLog ? (
                            <span className="text-[#24A56A] font-medium inline-flex items-center gap-1">
                              <CheckCircle2 className="w-3.5 h-3.5" />
                              {slot.doseLog.administeredByName}
                            </span>
                          ) : (
                            <span className="text-slate-500 inline-flex items-center gap-1">
                              <Clock className="w-3.5 h-3.5" />
                              Por dar
                            </span>
                          )}
                        </div>
                        {slot.doseLog ? (
                          <button
                            type="button"
                            onClick={() => {
                              setAnnotatingLog(slot.doseLog);
                              setAnnotationText('');
                            }}
                            className="min-h-[38px] px-2.5 rounded-lg text-[#2478D4] hover:bg-[#EAF3FF] font-semibold inline-flex items-center gap-1"
                          >
                            <MessageSquarePlus className="w-3.5 h-3.5" />
                            Nota
                          </button>
                        ) : (
                          <button
                            type="button"
                            onClick={() => onRegisterDose(slot)}
                            className="min-h-[40px] px-3.5 rounded-lg bg-[#2478D4] text-white font-semibold hover:bg-[#1c64b5]"
                          >
                            Ya la di
                          </button>
                        )}
                      </div>
                    ))}
                  </div>
                )}
              </div>

              <div className="mt-5 pt-3 border-t border-slate-100">
                <button
                  type="button"
                  onClick={() => openEditModal(med)}
                  className={`w-full min-h-[48px] rounded-xl font-bold text-sm flex items-center justify-center gap-2 transition-colors ${
                    needsConfirmation
                      ? 'bg-[#2478D4] text-white hover:bg-[#1c64b5]'
                      : 'bg-[#EAF3FF] text-[#17365C] hover:bg-[#dcebff]'
                  }`}
                >
                  <Edit3 className="w-4 h-4" />
                  {needsConfirmation ? 'Poner horarios de esta medicina' : 'Cambiar dosis u horarios'}
                </button>
              </div>
            </article>
          );
        })}
      </div>

      {/* Logged dose correction notes section */}
      {family.doseLogs.length > 0 && (
        <section className="rounded-3xl bg-white border border-slate-200/80 shadow-xs p-5">
          <h3 className="text-base font-bold text-[#17365C] mb-1">Últimas dosis registradas</h3>
          <p className="text-xs text-slate-500 mb-4">
            Los registros médicos no se eliminan. Si necesitas corregir o aclarar algo, agrega una anotación trazable.
          </p>
          <div className="divide-y divide-slate-100">
            {family.doseLogs.slice(0, 10).map((log) => {
              const med = family.medications.find((m) => m.id === log.medicationId);
              return (
                <div key={log.id} className="py-3 flex items-start justify-between gap-3">
                  <div>
                    <p className="text-sm font-semibold text-[#17365C]">
                      {med?.name || 'Medicamento'} · {med?.dose} {med?.unit}
                    </p>
                    <p className="text-xs text-slate-500 mt-0.5 tabular-nums">
                      Hora: {formatTime12h(log.scheduledAt.slice(11, 16))} ({formatYmdSpanish(log.scheduledAt.slice(0, 10))}) ·{' '}
                      {log.status === 'administered'
                        ? 'Ya tomada'
                        : log.status === 'delayed'
                          ? 'Tomada un poco tarde'
                          : 'No se dio'}{' '}
                      ({log.administeredByName})
                    </p>
                    {log.notes && (
                      <p className="text-xs text-slate-600 mt-1">Nota: {log.notes}</p>
                    )}
                    {log.correctionNote && (
                      <pre className="mt-1.5 text-[11px] font-sans whitespace-pre-wrap text-[#17365C] bg-[#EAF3FF] rounded-lg px-2.5 py-1.5">
                        {log.correctionNote}
                      </pre>
                    )}
                  </div>
                  <button
                    type="button"
                    onClick={() => {
                      setAnnotatingLog(log);
                      setAnnotationText('');
                    }}
                    className="min-h-[42px] px-3 rounded-xl border border-slate-200 text-xs font-semibold text-[#17365C] hover:bg-slate-50 shrink-0"
                  >
                    Agregar nota
                  </button>
                </div>
              );
            })}
          </div>
        </section>
      )}

      {/* Edit / Create Medication Modal */}
      {(editingMed || creatingNew) && (
        <div className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-[#17365C]/45 backdrop-blur-xs p-0 sm:p-4">
          <div className="w-full max-w-lg rounded-t-3xl sm:rounded-3xl bg-white p-6 shadow-xl border border-slate-200/80 max-h-[92vh] overflow-y-auto">
            <div className="flex items-start justify-between gap-3 mb-4">
              <div>
                <h3 className="text-lg font-bold text-[#17365C]">
                  {creatingNew ? 'Agregar medicamento' : `Configurar ${editingMed?.name}`}
                </h3>
                <p className="text-xs text-slate-500 mt-0.5">
                  Las dosis ya registradas anteriormente se mantienen intactas.
                </p>
              </div>
              <button
                type="button"
                onClick={() => {
                  setEditingMed(null);
                  setCreatingNew(false);
                }}
                className="min-h-[44px] min-w-[44px] flex items-center justify-center rounded-xl text-slate-400 hover:bg-slate-100"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleSaveMedication} className="space-y-4">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-[#17365C] mb-1">Nombre</label>
                  <input
                    type="text"
                    value={name}
                    onChange={(e) => setName(e.target.value)}
                    className="w-full min-h-[44px] px-3 rounded-xl border border-slate-200 bg-[#F7F9FC] text-sm"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-[#17365C] mb-1">Presentación</label>
                  <input
                    type="text"
                    value={presentation}
                    onChange={(e) => setPresentation(e.target.value)}
                    className="w-full min-h-[44px] px-3 rounded-xl border border-slate-200 bg-[#F7F9FC] text-sm"
                  />
                </div>
              </div>

              <div className="grid grid-cols-3 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-[#17365C] mb-1">Dosis</label>
                  <input
                    type="text"
                    value={dose}
                    onChange={(e) => setDose(e.target.value)}
                    className="w-full min-h-[44px] px-3 rounded-xl border border-slate-200 bg-[#F7F9FC] text-sm font-mono"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-[#17365C] mb-1">Unidad</label>
                  <input
                    type="text"
                    value={unit}
                    onChange={(e) => setUnit(e.target.value)}
                    className="w-full min-h-[44px] px-3 rounded-xl border border-slate-200 bg-[#F7F9FC] text-sm"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-[#17365C] mb-1">Duración (días)</label>
                  <input
                    type="number"
                    min={1}
                    max={60}
                    value={durationDays}
                    onChange={(e) => setDurationDays(Number(e.target.value) || 1)}
                    className="w-full min-h-[44px] px-3 rounded-xl border border-slate-200 bg-[#F7F9FC] text-sm font-mono"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-[#17365C] mb-1">Fecha de inicio</label>
                  <input
                    type="date"
                    value={startDate}
                    onChange={(e) => setStartDate(e.target.value)}
                    className="w-full min-h-[44px] px-3 rounded-xl border border-slate-200 bg-[#F7F9FC] text-sm"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-[#17365C] mb-1">
                    Tomas al día
                  </label>
                  <select
                    value={times.length}
                    onChange={(e) => handleTimeCountChange(Number(e.target.value))}
                    className="w-full min-h-[44px] px-3 rounded-xl border border-slate-200 bg-[#F7F9FC] text-sm"
                  >
                    {[1, 2, 3, 4, 5, 6].map((n) => (
                      <option key={n} value={n}>
                        {n} {n === 1 ? 'vez al día' : 'veces al día'}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold text-[#17365C] mb-1.5">
                  Horas exactas indicadas por el médico
                </label>
                <div className="grid grid-cols-2 sm:grid-cols-3 gap-2.5">
                  {times.map((t, idx) => (
                    <div key={idx}>
                      <span className="text-[11px] text-slate-500">Toma {idx + 1}</span>
                      <input
                        type="time"
                        value={t}
                        onChange={(e) => {
                          const next = [...times];
                          next[idx] = e.target.value;
                          setTimes(next);
                        }}
                        className="w-full min-h-[44px] px-3 rounded-xl border border-slate-200 bg-[#F7F9FC] text-sm font-mono"
                      />
                    </div>
                  ))}
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold text-[#17365C] mb-1">
                  Instrucciones adicionales
                </label>
                <input
                  type="text"
                  value={instructions}
                  onChange={(e) => setInstructions(e.target.value)}
                  placeholder="Ej: Administrar después de comer"
                  className="w-full min-h-[44px] px-3 rounded-xl border border-slate-200 bg-[#F7F9FC] text-sm"
                />
              </div>

              {!creatingNew && (
                <label className="flex items-center gap-3 text-sm text-[#17365C] cursor-pointer py-1">
                  <input
                    type="checkbox"
                    checked={active}
                    onChange={(e) => setActive(e.target.checked)}
                    className="w-5 h-5 accent-[#2478D4] shrink-0"
                  />
                  Activar esta medicina y sus avisos
                </label>
              )}

              <label className="flex items-start gap-3 text-sm text-[#17365C] bg-[#EAF3FF] p-3.5 rounded-xl cursor-pointer">
                <input
                  type="checkbox"
                  checked={confirmEditChecked}
                  onChange={(e) => setConfirmEditChecked(e.target.checked)}
                  className="w-5 h-5 mt-0.5 accent-[#2478D4] shrink-0"
                />
                <span>
                  Confirmo que la dosis y los horarios son los de la receta del médico.
                </span>
              </label>

              {formError && (
                <div className="rounded-xl bg-[#E45858]/10 border border-[#E45858]/25 px-3.5 py-2.5 text-xs text-[#9e2a2a]">
                  {formError}
                </div>
              )}

              <div className="grid grid-cols-2 gap-3 pt-2">
                <button
                  type="button"
                  onClick={() => {
                    setEditingMed(null);
                    setCreatingNew(false);
                  }}
                  className="min-h-[48px] rounded-xl border border-slate-200 text-sm font-semibold text-slate-700"
                >
                  Cancelar
                </button>
                <button
                  type="submit"
                  disabled={saving}
                  className="min-h-[48px] rounded-xl bg-[#2478D4] text-white text-sm font-bold hover:bg-[#1c64b5] disabled:opacity-60"
                >
                  {saving ? 'Guardando...' : 'Guardar y activar'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Annotation Modal */}
      {annotatingLog && (
        <div className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-[#17365C]/45 backdrop-blur-xs p-0 sm:p-4">
          <div className="w-full max-w-md rounded-t-3xl sm:rounded-3xl bg-white p-6 shadow-xl">
            <div className="flex items-center justify-between mb-3">
              <h3 className="text-base font-bold text-[#17365C]">Anotación aclaratoria</h3>
              <button
                type="button"
                onClick={() => setAnnotatingLog(null)}
                className="min-h-[40px] min-w-[40px] flex items-center justify-center rounded-xl text-slate-400"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            <p className="text-xs text-slate-500 mb-3">
              Esta nota quedará registrada con tu nombre, fecha y hora en el historial clínico sin borrar el registro original.
            </p>
            <form onSubmit={handleSaveAnnotation} className="space-y-3">
              <textarea
                rows={3}
                value={annotationText}
                onChange={(e) => setAnnotationText(e.target.value)}
                placeholder="Ej: Se administró 20 minutos después porque Cris dormía..."
                className="w-full p-3 rounded-xl border border-slate-200 bg-[#F7F9FC] text-sm"
              />
              <button
                type="submit"
                disabled={saving || !annotationText.trim()}
                className="w-full min-h-[46px] rounded-xl bg-[#2478D4] text-white font-semibold text-sm disabled:opacity-60"
              >
                {saving ? 'Guardando...' : 'Guardar anotación'}
              </button>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
