import React, { useEffect, useState } from 'react';
import { Camera, Columns2, Maximize2, Plus, Trash2, X, Lock } from 'lucide-react';
import type { FamilyState, WoundPhoto } from '../types/app';
import { authFetch } from '../lib/firebase';
import { formatShortDateTime } from '../lib/timeClient';
import { CameraCaptureWidget, type CapturedImageResult } from './CameraCaptureWidget';

interface PhotosTabProps {
  family: FamilyState;
  onRefresh: () => Promise<void>;
  openUploadSignal?: number;
}

export const PhotosTab: React.FC<PhotosTabProps> = ({
  family,
  onRefresh,
  openUploadSignal = 0,
}) => {
  const tz = family.group.timezone || 'America/Bogota';
  const photos = family.woundPhotos;

  const [uploadOpen, setUploadOpen] = useState(false);

  useEffect(() => {
    if (openUploadSignal > 0) {
      setError(null);
      setUploadOpen(true);
    }
  }, [openUploadSignal]);
  const [captured, setCaptured] = useState<CapturedImageResult | null>(null);
  const [selectedCareLogId, setSelectedCareLogId] = useState<string>(
    family.careLogs[0] ? String(family.careLogs[0].id) : '',
  );
  const [notes, setNotes] = useState('');
  const [uploading, setUploading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const [compareMode, setCompareMode] = useState(false);
  const [leftPhotoId, setLeftPhotoId] = useState<number | null>(
    photos.length > 1 ? photos[photos.length - 1]!.id : photos[0]?.id ?? null,
  );
  const [rightPhotoId, setRightPhotoId] = useState<number | null>(photos[0]?.id ?? null);
  const [zoomPhoto, setZoomPhoto] = useState<WoundPhoto | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<WoundPhoto | null>(null);
  const [deleting, setDeleting] = useState(false);
  const [deleteError, setDeleteError] = useState<string | null>(null);

  const getPhotoLabel = (photo: WoundPhoto) => {
    if (photo.photoKind === 'secret_date') return 'Constancia especial ♥';
    if (!photo.careLogId) return 'Registro independiente';
    const idx = family.careLogs.findIndex((c) => c.id === photo.careLogId);
    if (idx === -1) return 'Curación registrada';
    const num = family.careLogs.length - idx;
    return `Curación #${num}`;
  };

  const canDeletePhoto = (photo: WoundPhoto) => {
    if (photo.isLocked && family.myRole === 'mama') return false;
    return true;
  };

  const handleUpload = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!captured) {
      setError('Toma o selecciona una fotografía primero.');
      return;
    }
    setError(null);
    setUploading(true);
    try {
      const res = await authFetch('/api/photos', {
        method: 'POST',
        body: JSON.stringify({
          careLogId: selectedCareLogId ? Number(selectedCareLogId) : null,
          dataBase64: captured.dataBase64,
          mimeType: captured.mimeType,
          notes,
          capturedAtIso: new Date().toISOString(),
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'No se pudo subir la fotografía.');
      setUploadOpen(false);
      setCaptured(null);
      setNotes('');
      await onRefresh();
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Error al guardar fotografía.');
    } finally {
      setUploading(false);
    }
  };

  const handleConfirmDelete = async () => {
    if (!deleteTarget) return;
    setDeleteError(null);
    setDeleting(true);
    try {
      const res = await authFetch(`/api/photos/${deleteTarget.id}`, {
        method: 'DELETE',
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'No se pudo eliminar la fotografía.');
      if (zoomPhoto?.id === deleteTarget.id) {
        setZoomPhoto(null);
      }
      setDeleteTarget(null);
      await onRefresh();
    } catch (err: unknown) {
      setDeleteError(err instanceof Error ? err.message : 'Error al eliminar la fotografía.');
    } finally {
      setDeleting(false);
    }
  };

  const leftPhoto = photos.find((p) => p.id === leftPhotoId) || photos[photos.length - 1] || null;
  const rightPhoto = photos.find((p) => p.id === rightPhotoId) || photos[0] || null;

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-xl font-bold text-[#17365C]">Fotos de la herida</h2>
          <p className="text-sm text-slate-500 mt-0.5 flex items-center gap-1.5">
            <Lock className="w-3.5 h-3.5 text-[#2478D4] shrink-0" />
            Álbum privado: solo lo pueden ver papá y mamá
          </p>
        </div>

        <div className="flex items-center gap-2">
          {photos.length >= 2 && (
            <button
              type="button"
              onClick={() => setCompareMode((v) => !v)}
              className={`min-h-[46px] px-3.5 py-2 rounded-xl text-xs font-semibold flex items-center gap-1.5 border transition-colors ${
                compareMode
                  ? 'bg-[#17365C] text-white border-[#17365C]'
                  : 'bg-white text-[#17365C] border-slate-200 hover:bg-slate-50'
              }`}
            >
              <Columns2 className="w-4 h-4" />
              {compareMode ? 'Ver todas' : 'Comparar dos fotos'}
            </button>
          )}
          <button
            type="button"
            onClick={() => {
              setUploadOpen(true);
              setError(null);
            }}
            className="min-h-[46px] px-4 py-2 rounded-xl bg-[#2478D4] text-white text-sm font-bold hover:bg-[#1c64b5] transition-colors flex items-center gap-1.5"
          >
            <Plus className="w-4 h-4" />
            Tomar foto
          </button>
        </div>
      </div>

      {photos.length === 0 ? (
        <div className="rounded-3xl bg-white border border-slate-200/80 p-8 text-center">
          <Camera className="w-10 h-10 text-[#2478D4] mx-auto mb-2.5" />
          <h3 className="text-lg font-bold text-[#17365C]">
            Todavía no hay fotos guardadas
          </h3>
          <p className="text-sm text-slate-500 mt-1 max-w-sm mx-auto">
            Toma o sube una foto después de cada limpieza para ver cómo va sanando Cris día a día.
          </p>
          <button
            type="button"
            onClick={() => setUploadOpen(true)}
            className="mt-5 min-h-[50px] px-6 py-3 rounded-2xl bg-[#2478D4] text-white text-sm font-bold hover:bg-[#1c64b5]"
          >
            Tomar o elegir primera foto
          </button>
        </div>
      ) : compareMode && photos.length >= 2 && leftPhoto && rightPhoto ? (
        <section className="rounded-3xl bg-white border border-slate-200/80 shadow-xs p-5 space-y-4">
          <div>
            <h3 className="text-base font-bold text-[#17365C]">Comparación cronológica</h3>
            <p className="text-xs text-slate-500 mt-0.5">
              Compara visualmente dos momentos del registro fotográfico.
            </p>
          </div>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {[
              {
                label: 'Fotografía anterior',
                selected: leftPhoto,
                onChange: (id: number) => setLeftPhotoId(id),
              },
              {
                label: 'Fotografía actual / reciente',
                selected: rightPhoto,
                onChange: (id: number) => setRightPhotoId(id),
              },
            ].map((col, idx) => (
              <div key={idx} className="space-y-2.5">
                <label className="block text-xs font-semibold text-[#17365C]">
                  {col.label}
                </label>
                <select
                  value={col.selected.id}
                  onChange={(e) => col.onChange(Number(e.target.value))}
                  className="w-full min-h-[42px] px-3 rounded-xl border border-slate-200 bg-[#F7F9FC] text-xs"
                >
                  {photos.map((p) => (
                    <option key={p.id} value={p.id}>
                      {formatShortDateTime(p.capturedAt, tz)} · {getPhotoLabel(p)}
                    </option>
                  ))}
                </select>
                <button
                  type="button"
                  onClick={() => setZoomPhoto(col.selected)}
                  className="w-full rounded-2xl overflow-hidden border border-slate-200 bg-slate-100 block text-left"
                >
                  <img
                    src={col.selected.signedUrl}
                    alt={col.label}
                    className="w-full h-64 object-cover"
                  />
                </button>
                <div className="text-xs text-slate-600">
                  <p className="font-semibold text-[#17365C]">
                    {getPhotoLabel(col.selected)} · {col.selected.uploadedByName}
                  </p>
                  <p className="text-slate-500 tabular-nums">
                    {formatShortDateTime(col.selected.capturedAt, tz)}
                  </p>
                  {col.selected.notes && <p className="mt-1">{col.selected.notes}</p>}
                </div>
              </div>
            ))}
          </div>
        </section>
      ) : (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
          {photos.map((photo) => (
            <article
              key={photo.id}
              className="rounded-3xl bg-white border border-slate-200/80 shadow-xs overflow-hidden flex flex-col"
            >
              <button
                type="button"
                onClick={() => setZoomPhoto(photo)}
                className="relative group block w-full bg-slate-100"
                aria-label="Ampliar fotografía"
              >
                <img
                  src={photo.signedUrl}
                  alt={`Registro fotográfico ${formatShortDateTime(photo.capturedAt, tz)}`}
                  className="w-full h-56 object-cover"
                />
                <span className="absolute bottom-2.5 right-2.5 w-9 h-9 rounded-full bg-black/55 text-white flex items-center justify-center opacity-90 group-hover:opacity-100">
                  <Maximize2 className="w-4 h-4" />
                </span>
              </button>
              <div className="p-4 flex-1 flex flex-col justify-between">
                <div>
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <p className="text-xs font-semibold text-[#2478D4]">
                        {getPhotoLabel(photo)}
                      </p>
                      <p className="text-sm font-bold text-[#17365C] mt-0.5 tabular-nums">
                        {formatShortDateTime(photo.capturedAt, tz)}
                      </p>
                      <p className="text-xs text-slate-500 mt-0.5">
                        Tomada por {photo.uploadedByName}
                      </p>
                    </div>
                    {canDeletePhoto(photo) ? (
                      <button
                        type="button"
                        onClick={() => {
                          setDeleteError(null);
                          setDeleteTarget(photo);
                        }}
                        className="min-h-[44px] min-w-[44px] -mr-2 -mt-1 rounded-xl flex items-center justify-center text-slate-400 hover:text-[#E45858] hover:bg-[#E45858]/10 transition-colors shrink-0"
                        aria-label="Eliminar fotografía"
                        title="Eliminar fotografía"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    ) : (
                      <span
                        className="min-h-[44px] min-w-[44px] -mr-2 -mt-1 flex items-center justify-center text-[#2478D4]"
                        title="Imagen protegida: Mamá no puede modificarla ni borrarla"
                        aria-label="Imagen protegida"
                      >
                        <Lock className="w-4 h-4" />
                      </span>
                    )}
                  </div>
                  {photo.isLocked && (
                    <p className="text-[11px] font-medium text-[#2478D4] mt-1.5 flex items-center gap-1">
                      <Lock className="w-3 h-3 shrink-0" />
                      Protegida · No modificable por Mamá
                    </p>
                  )}
                  {photo.notes && (
                    <p className="text-xs text-[#243247] mt-2.5 bg-[#F7F9FC] rounded-xl p-2.5">
                      {photo.notes}
                    </p>
                  )}
                </div>
              </div>
            </article>
          ))}
        </div>
      )}

      {/* Upload Photo Modal */}
      {uploadOpen && (
        <div className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-[#17365C]/45 backdrop-blur-xs p-0 sm:p-4">
          <div className="w-full max-w-md rounded-t-3xl sm:rounded-3xl bg-white p-6 shadow-xl max-h-[92vh] overflow-y-auto">
            <div className="w-10 h-1.5 bg-slate-200 rounded-full mx-auto mb-4 sm:hidden" />
            <div className="flex items-start justify-between gap-3 mb-4">
              <div>
                <h3 className="text-lg font-bold text-[#17365C]">Nueva fotografía</h3>
                <p className="text-xs text-slate-500 mt-0.5">
                  Se guardará de forma privada con fecha y hora automática.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setUploadOpen(false)}
                className="min-h-[44px] min-w-[44px] flex items-center justify-center rounded-xl text-slate-400"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleUpload} className="space-y-4">
              <CameraCaptureWidget
                onCaptured={setCaptured}
                capturedPreview={captured?.previewUrl || null}
                onClear={() => setCaptured(null)}
              />

              {family.careLogs.length > 0 && (
                <div>
                  <label className="block text-xs font-semibold text-[#17365C] mb-1">
                    Asociar con curación
                  </label>
                  <select
                    value={selectedCareLogId}
                    onChange={(e) => setSelectedCareLogId(e.target.value)}
                    className="w-full min-h-[44px] px-3 rounded-xl border border-slate-200 bg-[#F7F9FC] text-sm"
                  >
                    <option value="">Registro independiente</option>
                    {family.careLogs.map((log, idx) => (
                      <option key={log.id} value={log.id}>
                        Curación #{family.careLogs.length - idx} ({formatShortDateTime(log.completedAt, tz)})
                      </option>
                    ))}
                  </select>
                </div>
              )}

              <div>
                <label className="block text-xs font-semibold text-[#17365C] mb-1">
                  Observaciones
                </label>
                <textarea
                  rows={2}
                  value={notes}
                  onChange={(e) => setNotes(e.target.value)}
                  placeholder="Ej: Después del cambio de vendaje de la tarde"
                  className="w-full p-3 rounded-xl border border-slate-200 bg-[#F7F9FC] text-sm"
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
                  onClick={() => setUploadOpen(false)}
                  className="min-h-[48px] rounded-xl border border-slate-200 text-sm font-semibold text-slate-700"
                >
                  Cancelar
                </button>
                <button
                  type="submit"
                  disabled={uploading || !captured}
                  className="min-h-[48px] rounded-xl bg-[#2478D4] text-white text-sm font-semibold hover:bg-[#1c64b5] disabled:opacity-60"
                >
                  {uploading ? 'Guardando...' : 'Guardar foto'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Fullscreen Zoom Modal */}
      {zoomPhoto && (
        <div
          className="fixed inset-0 z-50 bg-black/90 flex flex-col justify-between p-4"
          onClick={() => setZoomPhoto(null)}
        >
          <div className="flex items-center justify-between text-white">
            <div className="text-xs">
              <p className="font-semibold">{getPhotoLabel(zoomPhoto)}</p>
              <p className="text-white/75 tabular-nums">
                {formatShortDateTime(zoomPhoto.capturedAt, tz)} · {zoomPhoto.uploadedByName}
              </p>
            </div>
            <div className="flex items-center gap-2">
              {canDeletePhoto(zoomPhoto) ? (
                <button
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation();
                    setDeleteError(null);
                    setDeleteTarget(zoomPhoto);
                  }}
                  className="min-h-[44px] min-w-[44px] rounded-full bg-white/15 hover:bg-[#E45858]/80 flex items-center justify-center transition-colors"
                  aria-label="Eliminar fotografía"
                  title="Eliminar fotografía"
                >
                  <Trash2 className="w-4 h-4" />
                </button>
              ) : (
                <span className="px-3 py-1.5 rounded-xl bg-white/15 text-xs font-medium flex items-center gap-1.5">
                  <Lock className="w-3.5 h-3.5" />
                  Protegida
                </span>
              )}
              <button
                type="button"
                onClick={() => setZoomPhoto(null)}
                className="min-h-[44px] min-w-[44px] rounded-full bg-white/15 flex items-center justify-center"
                aria-label="Cerrar imagen"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
          </div>
          <div
            className="flex-1 flex items-center justify-center py-4"
            onClick={(e) => e.stopPropagation()}
          >
            <img
              src={zoomPhoto.signedUrl}
              alt="Fotografía ampliada"
              className="max-w-full max-h-[78vh] rounded-2xl object-contain"
            />
          </div>
          {zoomPhoto.notes && (
            <p className="text-center text-sm text-white/90 pb-2">{zoomPhoto.notes}</p>
          )}
        </div>
      )}

      {/* Confirm Delete Modal */}
      {deleteTarget && (
        <div
          className="fixed inset-0 z-[60] flex items-end sm:items-center justify-center bg-[#17365C]/55 backdrop-blur-xs p-0 sm:p-4"
          onClick={() => !deleting && setDeleteTarget(null)}
        >
          <div
            className="w-full max-w-sm rounded-t-3xl sm:rounded-3xl bg-white p-6 shadow-xl space-y-4"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="w-10 h-1.5 bg-slate-200 rounded-full mx-auto sm:hidden" />
            <div className="flex items-start justify-between gap-3">
              <div>
                <h3 className="text-lg font-bold text-[#17365C]">¿Eliminar fotografía?</h3>
                <p className="text-xs text-slate-500 mt-1">
                  Se borrará de forma permanente de Evolución de Cris para papá y mamá.
                </p>
              </div>
              <button
                type="button"
                disabled={deleting}
                onClick={() => setDeleteTarget(null)}
                className="min-h-[44px] min-w-[44px] flex items-center justify-center rounded-xl text-slate-400"
                aria-label="Cerrar"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="flex items-center gap-3 p-3 rounded-2xl bg-[#F7F9FC] border border-slate-200/70">
              <img
                src={deleteTarget.signedUrl}
                alt="Vista previa"
                className="w-16 h-16 rounded-xl object-cover shrink-0 bg-slate-200"
              />
              <div className="min-w-0 text-xs">
                <p className="font-semibold text-[#2478D4] truncate">
                  {getPhotoLabel(deleteTarget)}
                </p>
                <p className="font-bold text-[#17365C] tabular-nums mt-0.5">
                  {formatShortDateTime(deleteTarget.capturedAt, tz)}
                </p>
                <p className="text-slate-500 truncate mt-0.5">
                  Tomada por {deleteTarget.uploadedByName}
                </p>
              </div>
            </div>

            {deleteError && (
              <div className="rounded-xl bg-[#E45858]/10 border border-[#E45858]/25 px-3.5 py-2.5 text-xs text-[#9e2a2a]">
                {deleteError}
              </div>
            )}

            <div className="grid grid-cols-2 gap-3 pt-1">
              <button
                type="button"
                disabled={deleting}
                onClick={() => setDeleteTarget(null)}
                className="min-h-[48px] rounded-xl border border-slate-200 text-sm font-semibold text-slate-700 disabled:opacity-60"
              >
                Cancelar
              </button>
              <button
                type="button"
                disabled={deleting}
                onClick={handleConfirmDelete}
                className="min-h-[48px] rounded-xl bg-[#E45858] text-white text-sm font-semibold hover:bg-[#cc4545] disabled:opacity-60"
              >
                {deleting ? 'Eliminando...' : 'Eliminar foto'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
