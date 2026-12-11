import React, { useState } from 'react';
import { CheckCircle2, Clock, AlertCircle, X, ChevronDown, ChevronUp } from 'lucide-react';
import type { ComputedDoseSlot } from '../types/app';
import { formatTime12h, formatYmdSpanish } from '../lib/timeClient';

interface DoseConfirmModalProps {
  slot: ComputedDoseSlot;
  caregiverName: string;
  onConfirm: (params: {
    status: 'administered' | 'omitted' | 'delayed';
    notes: string;
  }) => Promise<void>;
  onClose: () => void;
}

export const DoseConfirmModal: React.FC<DoseConfirmModalProps> = ({
  slot,
  caregiverName,
  onConfirm,
  onClose,
}) => {
  const defaultStatus = slot.minutesDelta < -15 ? 'delayed' : 'administered';
  const [status, setStatus] = useState<'administered' | 'delayed' | 'omitted'>(defaultStatus);
  const [notes, setNotes] = useState('');
  const [showOptions, setShowOptions] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const scheduledDateYmd = slot.scheduledAt.slice(0, 10);

  const handleSubmit = async () => {
    setError(null);
    setSubmitting(true);
    try {
      await onConfirm({ status, notes });
      onClose();
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'No se pudo guardar. Intenta otra vez.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-[#17365C]/45 backdrop-blur-xs p-0 sm:p-4">
      <div className="w-full max-w-md rounded-t-3xl sm:rounded-3xl bg-white p-6 shadow-xl border border-slate-200/80 max-h-[92vh] overflow-y-auto">
        <div className="w-10 h-1.5 bg-slate-200 rounded-full mx-auto mb-4 sm:hidden" />
        <div className="flex items-start justify-between gap-4">
          <div>
            <p className="text-xs font-semibold text-[#2478D4]">Anotar medicina</p>
            <h3 className="text-xl font-bold text-[#17365C] mt-0.5">
              ¿Ya le diste {slot.medication.name}?
            </h3>
            <p className="text-sm text-slate-500 mt-0.5">{slot.medication.presentation}</p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="min-h-[44px] min-w-[44px] flex items-center justify-center rounded-xl text-slate-400 hover:bg-slate-100"
            aria-label="Cerrar"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="mt-5 rounded-2xl bg-[#EAF3FF]/75 p-4 space-y-2.5 text-sm">
          <div className="flex items-center justify-between">
            <span className="text-slate-600">Cantidad</span>
            <span className="font-mono tabular-nums font-bold text-[#17365C] text-lg">
              {slot.medication.dose} {slot.medication.unit}
            </span>
          </div>
          <div className="flex items-center justify-between">
            <span className="text-slate-600">Hora de esta toma</span>
            <span className="font-mono tabular-nums font-semibold text-[#17365C]">
              {formatTime12h(slot.scheduledTime)}
            </span>
          </div>
          <div className="flex items-center justify-between">
            <span className="text-slate-600">Fecha</span>
            <span className="font-medium text-[#243247]">{formatYmdSpanish(scheduledDateYmd)}</span>
          </div>
          <div className="flex items-center justify-between pt-2 border-t border-[#2478D4]/15">
            <span className="text-slate-600">Quien la da</span>
            <span className="font-semibold text-[#17365C]">{caregiverName}</span>
          </div>
        </div>

        <div className="mt-4">
          <button
            type="button"
            onClick={() => setShowOptions((v) => !v)}
            className="w-full min-h-[42px] px-3 rounded-xl bg-[#F7F9FC] text-xs font-semibold text-[#17365C] flex items-center justify-between"
          >
            <span>¿Se dio tarde, no se pudo dar o quieres agregar una nota?</span>
            {showOptions ? <ChevronUp className="w-4 h-4" /> : <ChevronDown className="w-4 h-4" />}
          </button>

          {showOptions && (
            <div className="mt-3 space-y-3">
              <div className="grid grid-cols-3 gap-2">
                <button
                  type="button"
                  onClick={() => setStatus('administered')}
                  className={`min-h-[48px] px-2 py-2 rounded-xl border text-xs font-semibold flex flex-col items-center justify-center gap-1 transition-colors ${
                    status === 'administered'
                      ? 'bg-[#24A56A]/10 border-[#24A56A] text-[#177046]'
                      : 'bg-white border-slate-200 text-slate-600'
                  }`}
                >
                  <CheckCircle2 className="w-4 h-4" />
                  A tiempo
                </button>
                <button
                  type="button"
                  onClick={() => setStatus('delayed')}
                  className={`min-h-[48px] px-2 py-2 rounded-xl border text-xs font-semibold flex flex-col items-center justify-center gap-1 transition-colors ${
                    status === 'delayed'
                      ? 'bg-[#F2A43A]/15 border-[#F2A43A] text-[#9b6010]'
                      : 'bg-white border-slate-200 text-slate-600'
                  }`}
                >
                  <Clock className="w-4 h-4" />
                  Un poco tarde
                </button>
                <button
                  type="button"
                  onClick={() => setStatus('omitted')}
                  className={`min-h-[48px] px-2 py-2 rounded-xl border text-xs font-semibold flex flex-col items-center justify-center gap-1 transition-colors ${
                    status === 'omitted'
                      ? 'bg-[#E45858]/10 border-[#E45858] text-[#9e2a2a]'
                      : 'bg-white border-slate-200 text-slate-600'
                  }`}
                >
                  <AlertCircle className="w-4 h-4" />
                  No se dio
                </button>
              </div>

              <div>
                <label className="block text-xs font-semibold text-[#17365C] mb-1">
                  Nota opcional
                </label>
                <input
                  type="text"
                  value={notes}
                  onChange={(e) => setNotes(e.target.value)}
                  placeholder={
                    status === 'omitted'
                      ? 'Ej: Estaba dormido o indicó el médico...'
                      : 'Ej: La tomó completa sin problema'
                  }
                  className="w-full min-h-[44px] px-3.5 rounded-xl border border-slate-200 bg-[#F7F9FC] text-sm focus:outline-none focus:ring-2 focus:ring-[#2478D4]/30"
                />
              </div>
            </div>
          )}
        </div>

        {error && (
          <div className="mt-4 rounded-xl bg-[#E45858]/10 border border-[#E45858]/25 px-3.5 py-2.5 text-xs text-[#9e2a2a]">
            {error}
          </div>
        )}

        <div className="mt-6 space-y-2.5">
          <button
            type="button"
            onClick={handleSubmit}
            disabled={submitting}
            className={`w-full min-h-[54px] rounded-2xl text-white font-bold text-base transition-colors disabled:opacity-60 flex items-center justify-center gap-2 ${
              status === 'omitted'
                ? 'bg-[#E45858] hover:bg-[#cf4545]'
                : 'bg-[#24A56A] hover:bg-[#1e8e5a]'
            }`}
          >
            <CheckCircle2 className="w-5 h-5" />
            {submitting
              ? 'Guardando...'
              : status === 'omitted'
                ? 'Guardar que no se dio'
                : 'Sí, ya se la di'}
          </button>
          <button
            type="button"
            onClick={onClose}
            disabled={submitting}
            className="w-full min-h-[46px] rounded-xl border border-slate-200 bg-white text-slate-700 font-semibold text-sm hover:bg-slate-50 transition-colors"
          >
            Cancelar
          </button>
        </div>
      </div>
    </div>
  );
};
