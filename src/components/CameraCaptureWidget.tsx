import React, { useEffect, useRef, useState } from 'react';
import { Camera, ImagePlus, X, Check } from 'lucide-react';

export interface CapturedImageResult {
  dataBase64: string;
  mimeType: string;
  previewUrl: string;
}

export async function compressImageFile(file: File | Blob): Promise<CapturedImageResult> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = () => reject(new Error('No se pudo leer la imagen.'));
    reader.onload = () => {
      const img = new Image();
      img.onerror = () => reject(new Error('Formato de imagen no válido.'));
      img.onload = () => {
        const maxDim = 1280;
        let { width, height } = img;
        if (width > maxDim || height > maxDim) {
          if (width > height) {
            height = Math.round((height * maxDim) / width);
            width = maxDim;
          } else {
            width = Math.round((width * maxDim) / height);
            height = maxDim;
          }
        }
        const canvas = document.createElement('canvas');
        canvas.width = width;
        canvas.height = height;
        const ctx = canvas.getContext('2d');
        if (!ctx) {
          reject(new Error('No se pudo procesar la imagen.'));
          return;
        }
        ctx.drawImage(img, 0, 0, width, height);
        const mimeType = 'image/jpeg';
        const dataUrl = canvas.toDataURL(mimeType, 0.82);
        const base64 = dataUrl.replace(/^data:image\/jpeg;base64,/, '');
        resolve({ dataBase64: base64, mimeType, previewUrl: dataUrl });
      };
      img.src = String(reader.result);
    };
    reader.readAsDataURL(file);
  });
}

interface CameraCaptureWidgetProps {
  onCaptured: (result: CapturedImageResult) => void;
  capturedPreview: string | null;
  onClear: () => void;
}

export const CameraCaptureWidget: React.FC<CameraCaptureWidgetProps> = ({
  onCaptured,
  capturedPreview,
  onClear,
}) => {
  const cameraInputRef = useRef<HTMLInputElement>(null);
  const galleryInputRef = useRef<HTMLInputElement>(null);
  const videoRef = useRef<HTMLVideoElement>(null);
  const [liveCameraOpen, setLiveCameraOpen] = useState(false);
  const [stream, setStream] = useState<MediaStream | null>(null);
  const [cameraError, setCameraError] = useState<string | null>(null);

  useEffect(() => {
    return () => {
      stream?.getTracks().forEach((t) => t.stop());
    };
  }, [stream]);

  const openLiveCamera = async () => {
    setCameraError(null);
    if (!navigator.mediaDevices?.getUserMedia) {
      cameraInputRef.current?.click();
      return;
    }
    try {
      const s = await navigator.mediaDevices.getUserMedia({
        video: { facingMode: { ideal: 'environment' } },
        audio: false,
      });
      setStream(s);
      setLiveCameraOpen(true);
      requestAnimationFrame(() => {
        if (videoRef.current) {
          videoRef.current.srcObject = s;
        }
      });
    } catch {
      // Fallback gracefully to native file capture input on mobile
      cameraInputRef.current?.click();
    }
  };

  const stopLiveCamera = () => {
    stream?.getTracks().forEach((t) => t.stop());
    setStream(null);
    setLiveCameraOpen(false);
  };

  const snapLivePhoto = async () => {
    if (!videoRef.current) return;
    const video = videoRef.current;
    const canvas = document.createElement('canvas');
    canvas.width = video.videoWidth || 1280;
    canvas.height = video.videoHeight || 720;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    ctx.drawImage(video, 0, 0, canvas.width, canvas.height);
    canvas.toBlob(
      async (blob) => {
        if (blob) {
          const compressed = await compressImageFile(blob);
          onCaptured(compressed);
        }
        stopLiveCamera();
      },
      'image/jpeg',
      0.85,
    );
  };

  const handleFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    try {
      const compressed = await compressImageFile(file);
      onCaptured(compressed);
    } catch (err: unknown) {
      setCameraError(err instanceof Error ? err.message : 'Error al procesar la foto.');
    }
  };

  return (
    <div className="space-y-3">
      <input
        ref={cameraInputRef}
        type="file"
        accept="image/*"
        capture="environment"
        onChange={handleFileChange}
        className="hidden"
      />
      <input
        ref={galleryInputRef}
        type="file"
        accept="image/*"
        onChange={handleFileChange}
        className="hidden"
      />

      {capturedPreview ? (
        <div className="relative rounded-2xl overflow-hidden border border-slate-200 bg-slate-100">
          <img
            src={capturedPreview}
            alt="Vista previa de fotografía"
            className="w-full max-h-64 object-cover"
          />
          <button
            type="button"
            onClick={onClear}
            className="absolute top-2.5 right-2.5 min-h-[40px] min-w-[40px] rounded-full bg-black/65 text-white flex items-center justify-center hover:bg-black/80"
            aria-label="Quitar fotografía"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      ) : (
        <div className="grid grid-cols-2 gap-3">
          <button
            type="button"
            onClick={openLiveCamera}
            className="min-h-[54px] px-3 py-3 rounded-2xl bg-[#EAF3FF] text-[#17365C] text-sm font-bold hover:bg-[#dcebff] transition-colors flex items-center justify-center gap-2"
          >
            <Camera className="w-5 h-5 text-[#2478D4]" />
            Abrir cámara
          </button>
          <button
            type="button"
            onClick={() => galleryInputRef.current?.click()}
            className="min-h-[54px] px-3 py-3 rounded-2xl bg-[#F7F9FC] border border-slate-200 text-[#243247] text-sm font-bold hover:bg-slate-100 transition-colors flex items-center justify-center gap-2"
          >
            <ImagePlus className="w-5 h-5 text-[#2478D4]" />
            De mis fotos
          </button>
        </div>
      )}

      {cameraError && <p className="text-xs text-[#E45858]">{cameraError}</p>}

      {liveCameraOpen && (
        <div className="fixed inset-0 z-50 bg-black flex flex-col justify-between p-4">
          <div className="flex items-center justify-between text-white">
            <span className="text-sm font-semibold">Cámara — Evolución de Cris</span>
            <button
              type="button"
              onClick={stopLiveCamera}
              className="min-h-[44px] min-w-[44px] rounded-full bg-white/15 flex items-center justify-center"
              aria-label="Cancelar cámara"
            >
              <X className="w-5 h-5" />
            </button>
          </div>
          <video
            ref={videoRef}
            autoPlay
            playsInline
            muted
            className="w-full max-h-[70vh] rounded-2xl object-contain bg-black"
          />
          <div className="flex justify-center pb-4">
            <button
              type="button"
              onClick={snapLivePhoto}
              className="min-h-[56px] px-8 rounded-full bg-[#2478D4] text-white font-semibold text-sm flex items-center gap-2 shadow-lg"
            >
              <Check className="w-5 h-5" />
              Capturar fotografía
            </button>
          </div>
        </div>
      )}
    </div>
  );
};
