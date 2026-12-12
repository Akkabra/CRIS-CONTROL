import React, { useState } from 'react';
import { Download, ExternalLink, PlusSquare, Share, X } from 'lucide-react';
import { usePWAInstall } from '../hooks/usePWAInstall';

export const PWAInstallButton: React.FC<{ variant?: 'compact' | 'card' }> = ({
  variant = 'compact',
}) => {
  const { isInstallable, isInstalled, isIOS, isInIframe, install } = usePWAInstall();
  const [showConfirm, setShowConfirm] = useState(false);

  if (isInstalled) {
    if (variant === 'card') {
      return (
        <div className="w-full rounded-xl bg-[#EAF3FF] px-4 py-3 text-sm text-[#17365C] flex items-center justify-between">
          <span>App instalada en este dispositivo</span>
          <span className="font-semibold text-[#24A56A]">Activa</span>
        </div>
      );
    }
    return null;
  }

  const handleClick = async () => {
    if (isInstallable) {
      await install();
    } else {
      setShowConfirm(true);
    }
  };

  return (
    <>
      {variant === 'compact' ? (
        <button
          type="button"
          onClick={handleClick}
          className="min-h-[42px] px-3 py-1.5 rounded-xl bg-[#EAF3FF] text-[#17365C] text-xs font-semibold hover:bg-[#dbeafe] transition-colors flex items-center gap-1.5 whitespace-nowrap shrink-0"
        >
          <Download className="w-3.5 h-3.5 text-[#2478D4]" />
          Descargar app
        </button>
      ) : (
        <button
          type="button"
          onClick={handleClick}
          className="w-full min-h-[48px] px-4 py-3 rounded-xl bg-[#EAF3FF] hover:bg-[#dcebff] text-[#17365C] font-bold text-sm transition-colors flex items-center justify-center gap-2"
        >
          <Download className="w-4 h-4 text-[#2478D4]" />
          Descargar app
        </button>
      )}

      {showConfirm && (
        <div
          className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-[#17365C]/45 backdrop-blur-xs p-0 sm:p-4"
          onClick={() => setShowConfirm(false)}
        >
          <div
            className="w-full max-w-sm rounded-t-3xl sm:rounded-3xl bg-white p-6 shadow-xl border border-slate-200/80 space-y-4"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="w-10 h-1.5 bg-slate-200 rounded-full mx-auto sm:hidden" />
            <div className="flex items-start justify-between gap-3">
              <div className="flex items-center gap-2.5">
                <div className="w-10 h-10 rounded-xl bg-[#EAF3FF] text-[#2478D4] flex items-center justify-center shrink-0">
                  <Download className="w-5 h-5" />
                </div>
                <div>
                  <h3 className="text-base font-bold text-[#17365C]">
                    ¿Deseas instalar Cris Control?
                  </h3>
                  <p className="text-xs text-slate-500">
                    Para abrirla como aplicación directa en tu dispositivo
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setShowConfirm(false)}
                className="min-h-[44px] min-w-[44px] flex items-center justify-center rounded-xl text-slate-400 hover:bg-slate-100"
                aria-label="Cerrar"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {isInIframe ? (
              <>
                <p className="text-sm text-[#243247]/85 leading-relaxed">
                  Abre la app en una pestaña directa de tu navegador para activar el botón de instalación instantánea.
                </p>
                <div className="grid grid-cols-2 gap-3 pt-1">
                  <button
                    type="button"
                    onClick={() => setShowConfirm(false)}
                    className="min-h-[48px] rounded-xl border border-slate-200 text-sm font-semibold text-slate-700"
                  >
                    Ahora no
                  </button>
                  <a
                    href={window.location.href}
                    target="_blank"
                    rel="noopener noreferrer"
                    onClick={() => setShowConfirm(false)}
                    className="min-h-[48px] px-4 rounded-xl bg-[#2478D4] text-white text-sm font-bold hover:bg-[#1c64b5] flex items-center justify-center gap-1.5"
                  >
                    <span>Sí, instalar</span>
                    <ExternalLink className="w-4 h-4" />
                  </a>
                </div>
              </>
            ) : isIOS ? (
              <>
                <div className="rounded-2xl bg-[#F7F9FC] border border-slate-200/70 p-4 text-sm text-[#243247] space-y-2">
                  <p className="flex items-center gap-1.5">
                    <span>1. Toca</span>
                    <Share className="w-4 h-4 text-[#2478D4] inline shrink-0" />
                    <strong>Compartir</strong> en Safari.
                  </p>
                  <p className="flex items-center gap-1.5">
                    <span>2. Toca</span>
                    <PlusSquare className="w-4 h-4 text-[#2478D4] inline shrink-0" />
                    <strong>Agregar a inicio</strong> y confirma <strong>Agregar</strong>.
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => setShowConfirm(false)}
                  className="w-full min-h-[48px] rounded-xl bg-[#2478D4] text-white text-sm font-bold hover:bg-[#1c64b5]"
                >
                  Entendido
                </button>
              </>
            ) : (
              <>
                <div className="rounded-2xl bg-[#F7F9FC] border border-slate-200/70 p-4 text-sm text-[#243247] space-y-1.5">
                  <p>
                    1. Toca el menú <strong>⋮</strong> (arriba a la derecha en Chrome o Edge).
                  </p>
                  <p>
                    2. Elige <strong>Instalar aplicación</strong> y confirma <strong>Instalar</strong>.
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => setShowConfirm(false)}
                  className="w-full min-h-[48px] rounded-xl bg-[#2478D4] text-white text-sm font-bold hover:bg-[#1c64b5]"
                >
                  Entendido
                </button>
              </>
            )}
          </div>
        </div>
      )}
    </>
  );
};
