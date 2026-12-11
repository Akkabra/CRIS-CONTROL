import React, { useState } from 'react';
import { Download, Smartphone, Share, PlusSquare, X } from 'lucide-react';
import { usePWAInstall } from '../hooks/usePWAInstall';

export const PWAInstallButton: React.FC<{ variant?: 'compact' | 'card' }> = ({
  variant = 'compact',
}) => {
  const { isInstallable, isInstalled, isIOS, install } = usePWAInstall();
  const [showGuide, setShowGuide] = useState(false);

  if (isInstalled) {
    if (variant === 'card') {
      return (
        <div className="rounded-xl bg-[#EAF3FF] px-4 py-3 text-sm text-[#17365C] flex items-center justify-between">
          <span>Aplicación instalada en este dispositivo</span>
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
      setShowGuide(true);
    }
  };

  return (
    <>
      {variant === 'compact' ? (
        <button
          type="button"
          onClick={handleClick}
          className="min-h-[40px] px-3 py-1.5 rounded-lg bg-[#EAF3FF] text-[#17365C] text-xs font-semibold hover:bg-[#dbeafe] transition-colors flex items-center gap-1.5 whitespace-nowrap shrink-0"
        >
          <Download className="w-3.5 h-3.5 text-[#2478D4]" />
          Instalar app
        </button>
      ) : (
        <button
          type="button"
          onClick={handleClick}
          className="w-full min-h-[48px] px-4 py-3 rounded-xl bg-[#2478D4] text-white font-semibold text-sm hover:bg-[#1c64b5] transition-colors flex items-center justify-center gap-2"
        >
          <Smartphone className="w-4 h-4" />
          {isInstallable
            ? 'Instalar Cris Control en este teléfono'
            : isIOS
              ? 'Ver cómo instalar en iPhone / iPad'
              : 'Ver cómo instalar en Android / Navegador'}
        </button>
      )}

      {showGuide && (
        <div className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-[#17365C]/45 backdrop-blur-xs p-4">
          <div className="w-full max-w-md rounded-2xl bg-white p-6 shadow-xl border border-slate-200/80">
            <div className="flex items-start justify-between gap-4">
              <div>
                <h3 className="text-lg font-bold text-[#17365C]">
                  Instalar Cris Control Medicamentos
                </h3>
                <p className="mt-1 text-sm text-[#243247]/80">
                  Instala la app en la pantalla de inicio para abrirla en un toque y recibir recordatorios.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setShowGuide(false)}
                className="min-h-[44px] min-w-[44px] flex items-center justify-center rounded-lg text-slate-500 hover:bg-slate-100"
                aria-label="Cerrar"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="mt-5 space-y-4 text-sm text-[#243247]">
              <div className="rounded-xl bg-[#F7F9FC] p-4 border border-slate-200/70">
                <p className="font-semibold text-[#17365C]">En iPhone o iPad (Safari)</p>
                <ol className="mt-2 space-y-2 text-slate-600 list-decimal list-inside">
                  <li className="flex items-center gap-1.5">
                    <span>Toca el botón</span>
                    <Share className="w-4 h-4 text-[#2478D4] inline" />
                    <strong>Compartir</strong> en la barra de Safari.
                  </li>
                  <li className="flex items-center gap-1.5">
                    <span>Selecciona</span>
                    <PlusSquare className="w-4 h-4 text-[#2478D4] inline" />
                    <strong>Agregar a inicio</strong>.
                  </li>
                  <li>Abre la app desde el icono en tu pantalla de inicio y activa las notificaciones en Configuración.</li>
                </ol>
              </div>

              <div className="rounded-xl bg-[#F7F9FC] p-4 border border-slate-200/70">
                <p className="font-semibold text-[#17365C]">En Android (Google Chrome)</p>
                <ol className="mt-2 space-y-1.5 text-slate-600 list-decimal list-inside">
                  <li>Toca el menú <strong>⋮</strong> arriba a la derecha en Chrome.</li>
                  <li>Elige <strong>Instalar aplicación</strong> o <strong>Agregar a pantalla principal</strong>.</li>
                  <li>Acepta los permisos de notificaciones cuando la app lo solicite.</li>
                </ol>
              </div>
            </div>

            <button
              type="button"
              onClick={() => setShowGuide(false)}
              className="mt-5 w-full min-h-[46px] rounded-xl bg-[#17365C] text-white font-semibold text-sm hover:bg-[#1f4675] transition-colors"
            >
              Entendido
            </button>
          </div>
        </div>
      )}
    </>
  );
};
