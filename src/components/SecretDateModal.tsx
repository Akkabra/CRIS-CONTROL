import React, { useState } from 'react';
import { CheckCircle2, Heart, Lock, Sparkles, X } from 'lucide-react';
import type { FamilyState, Profile } from '../types/app';
import { authFetch } from '../lib/firebase';
import { formatShortDateTime } from '../lib/timeClient';
import { generateSecretDateImage } from '../lib/secretDateCard';

interface SecretDateModalProps {
  profile: Profile;
  family: FamilyState;
  onRefresh: () => Promise<void>;
  onGoToPhotos: () => void;
  onClose: () => void;
}

export const SecretDateModal: React.FC<SecretDateModalProps> = ({
  profile,
  family,
  onRefresh,
  onGoToPhotos,
  onClose,
}) => {
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [acceptedPreview, setAcceptedPreview] = useState<string | null>(null);

  const existingKeepsake = family.woundPhotos.find((p) => p.photoKind === 'secret_date') || null;
  const tz = family.group.timezone || 'America/Bogota';

  const handleAccept = async () => {
    setSubmitting(true);
    setError(null);
    try {
      const dateLabel = formatShortDateTime(new Date().toISOString(), tz);
      const generated = generateSecretDateImage({
        mamaName: profile.fullName,
        childName: family.child.name,
        dateLabel,
      });

      const res = await authFetch('/api/family/secret-date', {
        method: 'POST',
        body: JSON.stringify({
          dataBase64: generated.dataBase64,
          mimeType: generated.mimeType,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error || 'No se pudo guardar tu respuesta.');
      }

      setAcceptedPreview(generated.previewDataUrl);
      await onRefresh();
    } catch (err: unknown) {
      setError(
        err instanceof Error
          ? err.message
          : 'No pudimos guardar la constancia. Revisa tu conexión e intenta de nuevo.',
      );
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-[#17365C]/50 backdrop-blur-xs p-0 sm:p-4"
      onClick={() => !submitting && onClose()}
    >
      <div
        className="w-full max-w-md rounded-t-3xl sm:rounded-3xl bg-white shadow-xl border border-slate-200/80 max-h-[92vh] overflow-y-auto"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="w-10 h-1.5 bg-slate-200 rounded-full mx-auto mt-3 sm:hidden" />

        <div className="px-6 pt-5 pb-4 border-b border-slate-100 flex items-start justify-between gap-3">
          <div className="flex items-center gap-3">
            <div className="w-11 h-11 rounded-2xl bg-[#FFF0F2] text-[#E45858] flex items-center justify-center shrink-0">
              <Heart className="w-5 h-5 fill-current" />
            </div>
            <div>
              <h2 className="text-lg font-bold text-[#17365C]">Nota secreta de Papá</h2>
              <p className="text-xs text-slate-500">Solo entre nosotros dos</p>
            </div>
          </div>
          <button
            type="button"
            disabled={submitting}
            onClick={onClose}
            className="min-h-[44px] min-w-[44px] rounded-xl flex items-center justify-center text-slate-400 hover:bg-slate-100"
            aria-label="Cerrar nota secreta"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="p-6 space-y-5">
          {acceptedPreview ? (
            <>
              <div className="rounded-2xl bg-[#24A56A]/10 border border-[#24A56A]/30 p-4 flex items-start gap-3 text-[#177046]">
                <CheckCircle2 className="w-5 h-5 shrink-0 mt-0.5" />
                <div className="text-xs sm:text-sm">
                  <p className="font-bold">¡Trato hecho! Ya quedó guardado ♥</p>
                  <p className="mt-1 opacity-90">
                    La imagen quedó protegida en <strong>Fotos</strong> y ya le enviamos la notificación a Papá para que no se le olvide.
                  </p>
                </div>
              </div>

              <div className="rounded-2xl overflow-hidden border border-slate-200 bg-[#F7F9FC]">
                <img
                  src={acceptedPreview}
                  alt="Constancia oficial de cita aceptada con Papá"
                  className="w-full h-auto object-contain"
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <button
                  type="button"
                  onClick={onClose}
                  className="min-h-[48px] rounded-xl border border-slate-200 text-sm font-semibold text-slate-700"
                >
                  Cerrar
                </button>
                <button
                  type="button"
                  onClick={() => {
                    onClose();
                    onGoToPhotos();
                  }}
                  className="min-h-[48px] rounded-xl bg-[#2478D4] text-white text-sm font-bold hover:bg-[#1c64b5]"
                >
                  Ver en Fotos
                </button>
              </div>
            </>
          ) : (
            <>
              <div className="rounded-2xl bg-[#FFF6F7] border border-[#E45858]/20 p-5 text-center space-y-2.5">
                <Sparkles className="w-6 h-6 text-[#E45858] mx-auto" />
                <h3 className="font-display text-2xl font-semibold text-[#17365C] leading-snug">
                  ¿Aceptas tener una cita con Papá?
                </h3>
                <p className="text-sm text-[#243247]/85 leading-relaxed">
                  Entre jarabes, curaciones y cuidar a {family.child.name}, Papá quiere invitarte a salir solo los dos, sin prisas y con muchos abrazos.
                </p>
              </div>

              <div className="rounded-2xl bg-[#F7F9FC] border border-slate-200/80 p-3.5 flex items-start gap-2.5 text-xs text-slate-600">
                <Lock className="w-4 h-4 text-[#2478D4] shrink-0 mt-0.5" />
                <p>
                  Si aceptas, se guardará automáticamente una imagen de constancia en el álbum (y Mamá no podrá borrarla ni cambiarla 😉) y se le avisará de inmediato a Papá.
                </p>
              </div>

              {existingKeepsake && (
                <p className="text-xs text-[#24A56A] font-semibold text-center">
                  Ya hay una constancia guardada antes, ¡pero siempre se vale aceptar otra cita!
                </p>
              )}

              {error && (
                <div className="rounded-xl bg-[#E45858]/10 border border-[#E45858]/25 px-3.5 py-2.5 text-xs text-[#9e2a2a]">
                  {error}
                </div>
              )}

              <div className="space-y-2.5 pt-1">
                <button
                  type="button"
                  disabled={submitting}
                  onClick={handleAccept}
                  className="w-full min-h-[54px] rounded-2xl bg-[#E45858] hover:bg-[#cf4747] text-white text-base font-bold transition-colors flex items-center justify-center gap-2 disabled:opacity-60"
                >
                  <Heart className="w-5 h-5 fill-current" />
                  {submitting ? 'Guardando constancia...' : '¡Sí, acepto la cita con Papá!'}
                </button>
                <button
                  type="button"
                  disabled={submitting}
                  onClick={onClose}
                  className="w-full min-h-[44px] rounded-xl text-xs font-semibold text-slate-500 hover:bg-slate-100 transition-colors"
                >
                  Cerrar por ahora
                </button>
              </div>
            </>
          )}
        </div>
      </div>
    </div>
  );
};
