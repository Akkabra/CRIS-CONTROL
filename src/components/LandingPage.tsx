import React, { useState } from 'react';
import { ArrowRight } from 'lucide-react';
import heroCrisImg from '../assets/images/landing_hero_cris_1797008022629.jpg';
import dosesCareImg from '../assets/images/landing_doses_care_1797008022734.jpg';
import healingCareImg from '../assets/images/landing_healing_care_1797008023603.jpg';
import familyHarmonyImg from '../assets/images/landing_family_harmony_1797008023239.jpg';
import type { MappedGoogleAuthError } from '../lib/firebase';
import { BrandGlassesMark } from './BrandLogo';
import { AuthView } from './AuthView';

interface LandingPageProps {
  pendingInviteToken: string | null;
  initialGoogleError?: MappedGoogleAuthError | null;
  isAuthenticated?: boolean;
  childName?: string;
  onReturnToApp?: () => void;
}

const SCENES = [
  {
    src: heroCrisImg,
    alt: 'Cristopher sonriendo con sus gafas azules junto a mamá y papá',
  },
  {
    src: dosesCareImg,
    alt: 'Mamá cuidando a Cristopher con ternura por la mañana',
  },
  {
    src: healingCareImg,
    alt: 'Papá acompañando a Cristopher con cariño en casa',
  },
  {
    src: familyHarmonyImg,
    alt: 'Noche tranquila en familia mientras Cristopher descansa',
  },
];

export const LandingPage: React.FC<LandingPageProps> = ({
  pendingInviteToken,
  initialGoogleError = null,
  isAuthenticated = false,
  childName = 'Cristopher',
  onReturnToApp,
}) => {
  const [activeScene, setActiveScene] = useState(0);
  const [failedImages, setFailedImages] = useState<Record<number, boolean>>({});

  const currentScene = SCENES[activeScene];

  const scrollToAccess = () => {
    const el = document.getElementById('acceso');
    el?.scrollIntoView({ behavior: 'smooth' });
  };

  return (
    <div className="min-h-screen bg-[#F7F9FC] text-[#243247] flex flex-col">
      {/* Minimal Header */}
      <header className="sticky top-0 z-30 bg-[#F7F9FC]/90 backdrop-blur-md border-b border-slate-200/70">
        <div className="max-w-6xl mx-auto px-4 sm:px-6 h-14 flex items-center justify-between gap-8">
          <div className="flex items-center gap-2.5 whitespace-nowrap shrink-0">
            <BrandGlassesMark className="h-6 w-auto" />
            <span className="font-display text-lg font-semibold tracking-tight text-[#17365C]">
              Cris Control
            </span>
          </div>

          {isAuthenticated && onReturnToApp ? (
            <button
              type="button"
              onClick={onReturnToApp}
              className="min-h-[40px] px-4 rounded-xl bg-[#2478D4] text-white text-xs sm:text-sm font-semibold hover:bg-[#1c64b5] transition-colors whitespace-nowrap shrink-0"
            >
              Volver al cuidado
            </button>
          ) : (
            <button
              type="button"
              onClick={scrollToAccess}
              className="min-h-[40px] px-4 rounded-xl bg-[#EAF3FF] text-[#17365C] text-xs sm:text-sm font-semibold hover:bg-[#dcebff] transition-colors whitespace-nowrap shrink-0"
            >
              Entrar
            </button>
          )}
        </div>
      </header>

      {/* Pure Aesthetic Centerpiece */}
      <main className="flex-1 flex items-center">
        <div className="max-w-6xl w-full mx-auto px-4 sm:px-6 py-8 sm:py-12">
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 lg:gap-12 items-center">
            {/* Visual Frame */}
            <div className="lg:col-span-7 space-y-3">
              <div className="aspect-[16/10] w-full rounded-3xl overflow-hidden border border-slate-200/80 bg-[#EAF3FF]">
                {failedImages[activeScene] ? (
                  <div className="w-full h-full flex flex-col items-center justify-center p-8 text-center gap-3 bg-gradient-to-br from-[#EAF3FF] via-[#F7F9FC] to-[#E2EEFC]">
                    <BrandGlassesMark className="h-14 w-auto" />
                    <p className="font-display text-lg text-[#17365C]">
                      Cuidando de {childName}, juntos
                    </p>
                  </div>
                ) : (
                  <img
                    src={currentScene.src}
                    alt={currentScene.alt}
                    referrerPolicy="no-referrer"
                    onError={() =>
                      setFailedImages((prev) => ({ ...prev, [activeScene]: true }))
                    }
                    className="w-full h-full object-cover transition-opacity duration-300"
                  />
                )}
              </div>

              {/* Quiet Visual Gallery Thumbnails */}
              <div className="grid grid-cols-4 gap-2.5">
                {SCENES.map((scene, idx) => {
                  const isActive = idx === activeScene;
                  return (
                    <button
                      key={scene.alt}
                      type="button"
                      onClick={() => setActiveScene(idx)}
                      aria-label={`Ver escena ${idx + 1}`}
                      className={`aspect-[16/10] rounded-2xl overflow-hidden border transition-all ${
                        isActive
                          ? 'border-[#2478D4] ring-2 ring-[#2478D4]/25 opacity-100'
                          : 'border-slate-200/80 opacity-65 hover:opacity-100'
                      }`}
                    >
                      {failedImages[idx] ? (
                        <div className="w-full h-full bg-[#EAF3FF]" />
                      ) : (
                        <img
                          src={scene.src}
                          alt={scene.alt}
                          referrerPolicy="no-referrer"
                          onError={() =>
                            setFailedImages((prev) => ({ ...prev, [idx]: true }))
                          }
                          className="w-full h-full object-cover"
                        />
                      )}
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Minimal Typographic Greeting + Access */}
            <div id="acceso" className="lg:col-span-5 space-y-6">
              <div className="text-center lg:text-left">
                <h1
                  className="font-display font-semibold text-[#17365C] tracking-tight leading-[1.12] [text-wrap:balance]"
                  style={{ fontSize: 'clamp(2rem, 3.6vw, 2.85rem)' }}
                >
                  Cuidando de {childName}, juntos.
                </h1>
                <p className="text-base text-[#243247]/70 mt-2">
                  Un día a la vez, con calma y amor.
                </p>
              </div>

              {isAuthenticated && onReturnToApp ? (
                <div className="max-w-md mx-auto lg:mx-0 rounded-3xl bg-white border border-slate-200/80 p-6 text-center space-y-4 shadow-xs">
                  <BrandGlassesMark className="h-10 w-auto mx-auto" />
                  <button
                    type="button"
                    onClick={onReturnToApp}
                    className="w-full min-h-[52px] rounded-2xl bg-[#2478D4] text-white text-sm font-bold hover:bg-[#1c64b5] transition-colors flex items-center justify-center gap-2"
                  >
                    Ir al cuidado de {childName}
                    <ArrowRight className="w-4 h-4" />
                  </button>
                </div>
              ) : (
                <AuthView
                  pendingInviteToken={pendingInviteToken}
                  initialGoogleError={initialGoogleError}
                  embedded
                />
              )}
            </div>
          </div>
        </div>
      </main>
    </div>
  );
};
