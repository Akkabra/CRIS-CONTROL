import React, { useEffect, useState } from 'react';
import {
  ArrowRight,
  ChevronDown,
  Heart,
  ShieldCheck,
  Square,
  Volume2,
} from 'lucide-react';
import heroCrisImg from '../assets/images/landing_hero_cris_1797008022629.jpg';
import dosesCareImg from '../assets/images/landing_doses_care_1797008022734.jpg';
import healingCareImg from '../assets/images/landing_healing_care_1797008023603.jpg';
import familyHarmonyImg from '../assets/images/landing_family_harmony_1797008023239.jpg';
import { BrandGlassesMark } from './BrandLogo';
import { AuthView } from './AuthView';

interface LandingPageProps {
  pendingInviteToken: string | null;
  isAuthenticated?: boolean;
  childName?: string;
  onReturnToApp?: () => void;
}

interface StoryIllustrationProps {
  src: string;
  alt: string;
  fallbackTitle: string;
  className?: string;
}

const StoryIllustration: React.FC<StoryIllustrationProps> = ({
  src,
  alt,
  fallbackTitle,
  className = 'w-full h-full object-cover',
}) => {
  const [failed, setFailed] = useState(false);

  if (failed) {
    return (
      <div className="w-full h-full min-h-[240px] bg-gradient-to-br from-[#EAF3FF] via-[#F7F9FC] to-[#E2EEFC] flex flex-col items-center justify-center p-6 text-center gap-3">
        <BrandGlassesMark className="h-12 w-auto" />
        <p className="font-display text-base font-semibold text-[#17365C]">{fallbackTitle}</p>
      </div>
    );
  }

  return (
    <img
      src={src}
      alt={alt}
      referrerPolicy="no-referrer"
      onError={() => setFailed(true)}
      className={className}
    />
  );
};

export const LandingPage: React.FC<LandingPageProps> = ({
  pendingInviteToken,
  isAuthenticated = false,
  childName = 'Cristopher',
  onReturnToApp,
}) => {
  const [openFaq, setOpenFaq] = useState<number | null>(0);
  const [isSpeakingDemo, setIsSpeakingDemo] = useState(false);

  useEffect(() => {
    if (pendingInviteToken) {
      const target = document.getElementById('acceso');
      target?.scrollIntoView({ behavior: 'smooth' });
    }
    return () => {
      if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
        window.speechSynthesis.cancel();
      }
    };
  }, [pendingInviteToken]);

  const scrollToAccess = () => {
    const el = document.getElementById('acceso');
    el?.scrollIntoView({ behavior: 'smooth' });
  };

  const handleToggleVoicePreview = () => {
    if (typeof window === 'undefined' || !('speechSynthesis' in window)) {
      return;
    }

    if (isSpeakingDemo) {
      window.speechSynthesis.cancel();
      setIsSpeakingDemo(false);
      return;
    }

    window.speechSynthesis.cancel();
    const utterance = new SpeechSynthesisUtterance(
      `Hola. Para hoy queda pendiente una medicina para ${childName}: Amoxicilina, 5 mililitros, a las 2 de la tarde. Todo va muy bien.`,
    );
    utterance.lang = 'es-CO';
    utterance.rate = 0.92;

    const voices = window.speechSynthesis.getVoices();
    const preferred =
      voices.find((v) => v.lang.toLowerCase() === 'es-co') ||
      voices.find((v) => v.lang.toLowerCase() === 'es-419') ||
      voices.find((v) => v.lang.toLowerCase().startsWith('es'));
    if (preferred) {
      utterance.voice = preferred;
    }

    utterance.onend = () => setIsSpeakingDemo(false);
    utterance.onerror = () => setIsSpeakingDemo(false);

    setIsSpeakingDemo(true);
    window.speechSynthesis.speak(utterance);
  };

  const faqs = [
    {
      q: '¿Mamá necesita saber usar aplicaciones complicadas?',
      a: 'Para nada. La pantalla principal muestra únicamente la medicina que toca ahora, un botón grande para marcarla como dada y un botón "Escuchar pendientes" que lee todo en voz alta con claridad.',
    },
    {
      q: '¿Cómo se conecta mamá sin tener que copiar enlaces largos?',
      a: 'Desde Ajustes puedes autorizar su correo o generar un código corto de 6 caracteres. Al entrar, toca "Unirme con código" y queda conectada contigo en segundos.',
    },
    {
      q: '¿Qué pasa si alguno de los dos ya dio la medicina?',
      a: 'Al instante aparece quién la dio y a qué hora exacta, y el aviso pendiente se cancela automáticamente para evitar repetir dosis o preocupaciones.',
    },
    {
      q: '¿Funciona si se va el internet en casa o en una cita médica?',
      a: 'Sí. Puedes ver el horario completo y anotar dosis incluso sin señal; apenas vuelva el internet, todo se sincroniza automáticamente entre ambos celulares.',
    },
  ];

  return (
    <div id="top" className="min-h-screen bg-[#F7F9FC] text-[#243247]">
      {/* Zone 1 - Zone 2 - Zone 3 Top Bar Contract */}
      <header className="sticky top-0 z-30 bg-[#F7F9FC]/95 backdrop-blur-md border-b border-slate-200/80">
        <div className="max-w-6xl mx-auto px-4 sm:px-6 h-14 flex items-center justify-between gap-8">
          <a
            href="#top"
            className="flex items-center gap-2.5 font-display text-lg sm:text-xl font-semibold tracking-tight text-[#17365C] whitespace-nowrap shrink-0"
          >
            <BrandGlassesMark className="h-6 w-auto" />
            <span>Cris Control</span>
          </a>

          <nav className="hidden md:flex items-center gap-6 text-sm font-medium text-[#243247]/80">
            <a
              href="#cuidados"
              className="hover:text-[#17365C] hover:underline underline-offset-4 transition-colors whitespace-nowrap shrink-0"
            >
              Cuidados
            </a>
            <a
              href="#como-funciona"
              className="hover:text-[#17365C] hover:underline underline-offset-4 transition-colors whitespace-nowrap shrink-0"
            >
              Cómo funciona
            </a>
            <a
              href="#tranquilidad"
              className="hover:text-[#17365C] hover:underline underline-offset-4 transition-colors whitespace-nowrap shrink-0"
            >
              Tranquilidad
            </a>
            <a
              href="#preguntas"
              className="hover:text-[#17365C] hover:underline underline-offset-4 transition-colors whitespace-nowrap shrink-0"
            >
              Preguntas
            </a>
          </nav>

          <div className="flex items-center shrink-0">
            {isAuthenticated && onReturnToApp ? (
              <button
                type="button"
                onClick={onReturnToApp}
                className="min-h-[42px] px-4 py-2 rounded-xl bg-[#2478D4] text-white text-xs sm:text-sm font-semibold hover:bg-[#1c64b5] transition-colors whitespace-nowrap shrink-0"
              >
                Volver al cuidado
              </button>
            ) : (
              <button
                type="button"
                onClick={scrollToAccess}
                className="min-h-[42px] px-4 py-2 rounded-xl bg-[#2478D4] text-white text-xs sm:text-sm font-semibold hover:bg-[#1c64b5] transition-colors whitespace-nowrap shrink-0"
              >
                Entrar ahora
              </button>
            )}
          </div>
        </div>
      </header>

      {/* Hero Section */}
      <section className="max-w-6xl mx-auto px-4 sm:px-6 pt-8 sm:pt-12 pb-10">
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 lg:gap-12 items-stretch">
          <div className="lg:col-span-5 flex flex-col justify-center py-2">
            <p className="text-xs sm:text-sm font-medium text-[#2478D4]">
              Cuidado compartido en casa · Un día a la vez
            </p>
            <h1
              className="font-display font-semibold text-[#17365C] tracking-tight leading-[1.1] mt-3 [text-wrap:balance]"
              style={{ fontSize: 'clamp(2.25rem, 4vw, 3.35rem)' }}
            >
              Cuidar a {childName} juntos, con calma y mucho amor
            </h1>
            <p className="text-base sm:text-lg text-[#243247]/85 leading-relaxed mt-4 max-w-xl">
              Papá y mamá siempre en sintonía. Anota cada jarabe en un toque, escucha en voz alta lo que falta hoy, guarda fotos de su herida y recibe avisos suaves para que nada se olvide.
            </p>

            <div className="mt-7 flex flex-wrap items-center gap-4">
              {isAuthenticated && onReturnToApp ? (
                <button
                  type="button"
                  onClick={onReturnToApp}
                  className="min-h-[52px] px-6 py-3 rounded-2xl bg-[#2478D4] text-white text-sm sm:text-base font-bold hover:bg-[#1c64b5] transition-colors flex items-center gap-2 whitespace-nowrap shrink-0"
                >
                  Volver al cuidado de {childName}
                  <ArrowRight className="w-4 h-4" />
                </button>
              ) : (
                <button
                  type="button"
                  onClick={scrollToAccess}
                  className="min-h-[52px] px-6 py-3 rounded-2xl bg-[#2478D4] text-white text-sm sm:text-base font-bold hover:bg-[#1c64b5] transition-colors flex items-center gap-2 whitespace-nowrap shrink-0"
                >
                  Entrar al cuidado de Cris
                  <ArrowRight className="w-4 h-4" />
                </button>
              )}

              <a
                href="#cuidados"
                className="min-h-[44px] px-2 flex items-center text-sm font-semibold text-[#17365C] hover:text-[#2478D4] hover:underline underline-offset-4 transition-colors whitespace-nowrap shrink-0"
              >
                Ver cómo acompaña a la familia
              </a>
            </div>

            <div className="mt-7 pt-5 border-t border-slate-200/80 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-slate-500">
              <span>Hecha para mamá y papá</span>
              <span aria-hidden="true">·</span>
              <span>Funciona sin internet</span>
              <span aria-hidden="true">·</span>
              <span>Lectura en voz alta</span>
            </div>
          </div>

          <div className="lg:col-span-7">
            <div className="relative h-full min-h-[260px] sm:min-h-[360px] rounded-3xl overflow-hidden border border-slate-200/80 bg-[#EAF3FF]">
              <StoryIllustration
                src={heroCrisImg}
                alt="Cristopher sonriendo con sus gafas azules y su conejito de peluche junto a mamá y papá"
                fallbackTitle={`Cuidado tierno para ${childName}`}
                className="w-full h-full object-cover lg:h-full"
              />
              <div className="absolute inset-x-0 bottom-0 bg-gradient-to-t from-[#17365C]/80 via-[#17365C]/30 to-transparent p-5 sm:p-6">
                <p className="font-display text-base sm:text-lg text-white leading-snug max-w-md">
                  Cada abrazo, cada dosis a tiempo y cada pequeño paso hacia su sonrisa de siempre.
                </p>
              </div>
            </div>
          </div>
        </div>

        {/* Clean 4-column summary strip directly below Hero */}
        <div className="mt-10 grid grid-cols-2 lg:grid-cols-4 gap-6 border-y border-slate-200/80 py-6">
          <div>
            <p className="font-mono tabular-nums text-xl sm:text-2xl font-bold text-[#17365C]">
              1 toque
            </p>
            <p className="text-xs sm:text-sm text-[#243247]/75 mt-1">
              Para confirmar que ya le diste su medicina
            </p>
          </div>
          <div>
            <p className="font-mono tabular-nums text-xl sm:text-2xl font-bold text-[#17365C]">
              2 cuidadores
            </p>
            <p className="text-xs sm:text-sm text-[#243247]/75 mt-1">
              Papá y mamá sincronizados al instante
            </p>
          </div>
          <div>
            <p className="font-mono tabular-nums text-xl sm:text-2xl font-bold text-[#17365C]">
              Voz alta
            </p>
            <p className="text-xs sm:text-sm text-[#243247]/75 mt-1">
              Te lee qué jarabe sigue y cuánto darle
            </p>
          </div>
          <div>
            <p className="font-mono tabular-nums text-xl sm:text-2xl font-bold text-[#17365C]">
              Sin olvidos
            </p>
            <p className="text-xs sm:text-sm text-[#243247]/75 mt-1">
              Avisos suaves para medicinas y curaciones
            </p>
          </div>
        </div>
      </section>

      {/* Capabilities / Tender Moments (Asymmetric Editorial Bento) */}
      <section id="cuidados" className="max-w-6xl mx-auto px-4 sm:px-6 py-12 sm:py-16">
        <div className="max-w-2xl mb-10">
          <p className="text-xs font-semibold text-[#2478D4]">Pensada desde el corazón</p>
          <h2
            className="font-display font-semibold text-[#17365C] tracking-tight mt-2 [text-wrap:balance]"
            style={{ fontSize: 'clamp(1.75rem, 3vw, 2.5rem)' }}
          >
            Todo lo que Cris necesita, explicado sin enredos
          </h2>
          <p className="text-base text-[#243247]/80 mt-3 leading-relaxed">
            Diseñamos botones grandes, horarios fáciles de leer y recordatorios amables para que cuidar a nuestro niño se sienta tranquilo, incluso en los días cansados.
          </p>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-stretch">
          {/* Marquee wide story card (7 cols) */}
          <article className="lg:col-span-7 rounded-3xl bg-white border border-slate-200/80 overflow-hidden flex flex-col">
            <div className="aspect-[16/10] bg-[#EAF3FF] overflow-hidden">
              <StoryIllustration
                src={dosesCareImg}
                alt="Mamá dando una cucharadita de jarabe con cariño junto a un osito con gafas azules"
                fallbackTitle="Dosis exactas y lectura en voz alta"
              />
            </div>
            <div className="p-6 sm:p-7 flex-1 flex flex-col justify-between">
              <div>
                <p className="text-xs font-medium text-[#2478D4]">
                  01 · Medicinas y lectura en voz alta
                </p>
                <h3 className="font-display text-2xl font-semibold text-[#17365C] mt-1.5">
                  Horarios claros que hasta te leen el día en voz alta
                </h3>
                <p className="text-sm sm:text-base text-[#243247]/80 mt-2.5 leading-relaxed">
                  Sin tablas pequeñas ni palabras técnicas. Mamá solo toca un botón y escucha con voz cálida en español qué jarabe falta, cuántos mililitros tocan y a qué hora dárselo.
                </p>
              </div>
              <div className="mt-5 pt-4 border-t border-slate-100 flex flex-wrap gap-x-3 gap-y-1 text-xs text-slate-500">
                <span>Horarios en formato 12 horas</span>
                <span aria-hidden="true">·</span>
                <span>Registro en un toque</span>
              </div>
            </div>
          </article>

          {/* Stacked right column (5 cols) */}
          <div className="lg:col-span-5 flex flex-col gap-6">
            <article className="rounded-3xl bg-white border border-slate-200/80 overflow-hidden flex-1 flex flex-col">
              <div className="aspect-[16/10] bg-[#EAF3FF] overflow-hidden">
                <StoryIllustration
                  src={healingCareImg}
                  alt="Papá poniendo una curita con ternura en la rodilla de Cristopher"
                  fallbackTitle="Curaciones y seguimiento fotográfico"
                />
              </div>
              <div className="p-6">
                <p className="text-xs font-medium text-[#2478D4]">
                  02 · Curaciones y fotos privadas
                </p>
                <h3 className="font-display text-xl font-semibold text-[#17365C] mt-1.5">
                  Guarda cómo va sanando paso a paso
                </h3>
                <p className="text-sm text-[#243247]/80 mt-2 leading-relaxed">
                  Anota cada limpieza o cambio de vendaje, guarda fotos privadas de la evolución para mostrarle al médico y bórralas cuando quieras.
                </p>
              </div>
            </article>
          </div>
        </div>

        {/* Full-width tender second row */}
        <article className="mt-6 rounded-3xl bg-white border border-slate-200/80 overflow-hidden grid grid-cols-1 lg:grid-cols-12 items-stretch">
          <div className="lg:col-span-5 aspect-[4/3] lg:aspect-auto bg-[#EAF3FF] overflow-hidden">
            <StoryIllustration
              src={familyHarmonyImg}
              alt="Papá y mamá descansando tranquilos en la sala mientras Cristopher duerme con su osito"
              fallbackTitle="Paz mental para mamá y papá"
            />
          </div>
          <div className="lg:col-span-7 p-6 sm:p-8 flex flex-col justify-center">
            <p className="text-xs font-medium text-[#2478D4]">
              03 · Equipo entre papá y mamá
            </p>
            <h3 className="font-display text-2xl sm:text-3xl font-semibold text-[#17365C] mt-2 [text-wrap:balance]">
              Cuando uno ya dio la dosis, el otro descansa tranquilo
            </h3>
            <p className="text-sm sm:text-base text-[#243247]/80 mt-3 leading-relaxed max-w-xl">
              No hace falta llamarse a media noche ni preguntarse si ya le dieron el medicamento. En cuanto mamá o papá toca “Ya le di esta dosis”, se guarda el nombre, la hora y los avisos pendientes se detienen solos.
            </p>
            <div className="mt-5 pt-4 border-t border-slate-100 flex flex-wrap gap-x-3 gap-y-1 text-xs text-slate-500">
              <span>Avisos separados para medicinas y curaciones</span>
              <span aria-hidden="true">·</span>
              <span>Historial completo para el pediatra</span>
            </div>
          </div>
        </article>
      </section>

      {/* How It Works: Editorial Numbered List */}
      <section id="como-funciona" className="bg-white border-y border-slate-200/80 py-14 sm:py-16">
        <div className="max-w-6xl mx-auto px-4 sm:px-6 grid grid-cols-1 lg:grid-cols-12 gap-10 items-start">
          <div className="lg:col-span-4">
            <p className="text-xs font-semibold text-[#2478D4]">En tres pasos sencillos</p>
            <h2
              className="font-display font-semibold text-[#17365C] tracking-tight mt-2 [text-wrap:balance]"
              style={{ fontSize: 'clamp(1.75rem, 3vw, 2.4rem)' }}
            >
              Tan fácil como mandar un saludo
            </h2>
            <p className="text-sm sm:text-base text-[#243247]/80 mt-3 leading-relaxed">
              Cada pantalla está pensada para que mamá pueda usarla sola con total confianza desde el primer día.
            </p>
          </div>

          <div className="lg:col-span-8 divide-y divide-slate-200/80">
            <div className="pb-6 flex flex-col sm:flex-row sm:items-baseline gap-3 sm:gap-6">
              <span className="font-mono tabular-nums text-sm font-semibold text-[#2478D4] shrink-0">
                01.
              </span>
              <div>
                <h3 className="text-lg font-bold text-[#17365C]">
                  Entren ambos con Google o con un código corto
                </h3>
                <p className="text-sm text-[#243247]/80 mt-1.5 leading-relaxed">
                  Papá o mamá crea el espacio familiar y autoriza al otro con su correo o un código de 6 letras fácil de dictar en voz alta.
                </p>
              </div>
            </div>

            <div className="py-6 flex flex-col sm:flex-row sm:items-baseline gap-3 sm:gap-6">
              <span className="font-mono tabular-nums text-sm font-semibold text-[#2478D4] shrink-0">
                02.
              </span>
              <div>
                <h3 className="text-lg font-bold text-[#17365C]">
                  Escucha o mira la siguiente medicina del día
                </h3>
                <p className="text-sm text-[#243247]/80 mt-1.5 leading-relaxed">
                  Arriba de todo aparece lo único que importa ahora mismo, junto al botón “Escuchar pendientes” para oír el resumen sin tener que leer.
                </p>
              </div>
            </div>

            <div className="pt-6 flex flex-col sm:flex-row sm:items-baseline gap-3 sm:gap-6">
              <span className="font-mono tabular-nums text-sm font-semibold text-[#2478D4] shrink-0">
                03.
              </span>
              <div>
                <h3 className="text-lg font-bold text-[#17365C]">
                  Marca con un toque y recibe avisos suaves
                </h3>
                <p className="text-sm text-[#243247]/80 mt-1.5 leading-relaxed">
                  Personaliza por separado a qué hora quieres el recordatorio de curaciones y cada cuánto insistir si alguna dosis sigue pendiente.
                </p>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* Reassurance & Interactive Voice Sample */}
      <section id="tranquilidad" className="max-w-6xl mx-auto px-4 sm:px-6 py-14 sm:py-16">
        <div className="rounded-3xl bg-[#EAF3FF]/70 border border-[#2478D4]/20 p-6 sm:p-10 grid grid-cols-1 lg:grid-cols-12 gap-8 items-center">
          <div className="lg:col-span-7">
            <p className="text-xs font-semibold text-[#2478D4] flex items-center gap-1.5">
              <Heart className="w-3.5 h-3.5" />
              Un respiro para mamá
            </p>
            <h2
              className="font-display font-semibold text-[#17365C] tracking-tight mt-2 [text-wrap:balance]"
              style={{ fontSize: 'clamp(1.65rem, 2.8vw, 2.25rem)' }}
            >
              “No tienes que recordar todo de memoria. Aquí te acompañamos.”
            </h2>
            <p className="text-sm sm:text-base text-[#243247]/85 mt-3 leading-relaxed max-w-2xl">
              Prueba ahora mismo cómo suena el botón de lectura en voz alta que ve mamá en la pantalla principal cada mañana.
            </p>
          </div>

          <div className="lg:col-span-5 flex flex-col sm:items-end justify-center gap-3">
            <button
              type="button"
              onClick={handleToggleVoicePreview}
              aria-pressed={isSpeakingDemo}
              className={`min-h-[54px] px-6 py-3 rounded-2xl text-sm sm:text-base font-bold transition-colors flex items-center justify-center gap-2.5 whitespace-nowrap ${
                isSpeakingDemo
                  ? 'bg-[#17365C] text-white hover:bg-[#1e4675]'
                  : 'bg-white text-[#17365C] border border-[#2478D4]/25 hover:bg-[#F7F9FC]'
              }`}
            >
              {isSpeakingDemo ? (
                <>
                  <Square className="w-4 h-4 fill-current" />
                  Detener ejemplo de voz
                </>
              ) : (
                <>
                  <Volume2 className="w-5 h-5 text-[#2478D4]" />
                  Escuchar ejemplo de voz
                </>
              )}
            </button>
            <p className="text-xs text-slate-600 sm:text-right">
              Voz cálida en español · Sin instalar programas extra
            </p>
          </div>
        </div>
      </section>

      {/* FAQ Section */}
      <section id="preguntas" className="max-w-4xl mx-auto px-4 sm:px-6 pb-14">
        <div className="text-center mb-8">
          <p className="text-xs font-semibold text-[#2478D4]">Dudas frecuentes</p>
          <h2 className="font-display text-2xl sm:text-3xl font-semibold text-[#17365C] mt-1.5">
            Todo pensado para la tranquilidad de casa
          </h2>
        </div>

        <div className="rounded-3xl bg-white border border-slate-200/80 divide-y divide-slate-200/80">
          {faqs.map((item, idx) => {
            const isOpen = openFaq === idx;
            return (
              <div key={item.q}>
                <button
                  type="button"
                  onClick={() => setOpenFaq(isOpen ? null : idx)}
                  aria-expanded={isOpen}
                  className="w-full px-6 py-5 text-left flex items-center justify-between gap-4 hover:bg-[#F7F9FC]/60 transition-colors"
                >
                  <span className="text-sm sm:text-base font-bold text-[#17365C]">{item.q}</span>
                  <ChevronDown
                    className={`w-5 h-5 text-[#2478D4] shrink-0 transition-transform duration-200 ${
                      isOpen ? 'rotate-180' : ''
                    }`}
                  />
                </button>
                {isOpen && (
                  <div className="px-6 pb-5 text-sm text-[#243247]/80 leading-relaxed">
                    {item.a}
                  </div>
                )}
              </div>
            );
          })}
        </div>
      </section>

      {/* Sign-In / Return Action Section */}
      <section id="acceso" className="bg-white border-t border-slate-200/80 py-14 sm:py-16">
        <div className="max-w-6xl mx-auto px-4 sm:px-6 grid grid-cols-1 lg:grid-cols-12 gap-10 items-center">
          <div className="lg:col-span-6 space-y-4">
            <p className="text-xs font-semibold text-[#2478D4] flex items-center gap-1.5">
              <ShieldCheck className="w-4 h-4" />
              Espacio privado de la familia
            </p>
            <h2
              className="font-display font-semibold text-[#17365C] tracking-tight [text-wrap:balance]"
              style={{ fontSize: 'clamp(1.75rem, 3vw, 2.5rem)' }}
            >
              Listos para acompañar a {childName} hoy
            </h2>
            <p className="text-sm sm:text-base text-[#243247]/80 leading-relaxed max-w-lg">
              Solo papá, mamá y los cuidadores que ustedes autoricen pueden ver las medicinas, las curaciones y las fotografías del tratamiento.
            </p>
            <div className="pt-2 flex flex-wrap gap-x-3 gap-y-1 text-xs text-slate-500">
              <span>Instalable en Android e iPhone</span>
              <span aria-hidden="true">·</span>
              <span>Respaldo seguro en la nube</span>
            </div>
          </div>

          <div className="lg:col-span-6">
            {isAuthenticated && onReturnToApp ? (
              <div className="max-w-md mx-auto rounded-3xl bg-[#F7F9FC] border border-slate-200/80 p-7 text-center space-y-4">
                <BrandGlassesMark className="h-12 w-auto mx-auto" />
                <h3 className="font-display text-2xl font-semibold text-[#17365C]">
                  Tu sesión ya está abierta
                </h3>
                <p className="text-sm text-[#243247]/80">
                  Puedes volver enseguida al tablero de hoy para revisar las medicinas y curaciones de {childName}.
                </p>
                <button
                  type="button"
                  onClick={onReturnToApp}
                  className="w-full min-h-[50px] rounded-2xl bg-[#2478D4] text-white text-sm font-bold hover:bg-[#1c64b5] transition-colors flex items-center justify-center gap-2"
                >
                  Ir al cuidado de {childName}
                  <ArrowRight className="w-4 h-4" />
                </button>
              </div>
            ) : (
              <AuthView pendingInviteToken={pendingInviteToken} embedded />
            )}
          </div>
        </div>
      </section>

      {/* Quiet Footer */}
      <footer className="bg-[#F7F9FC] border-t border-slate-200/80 py-8">
        <div className="max-w-6xl mx-auto px-4 sm:px-6 flex flex-col sm:flex-row items-center justify-between gap-4 text-xs text-slate-500">
          <div className="flex items-center gap-2">
            <BrandGlassesMark className="h-5 w-auto" />
            <span className="font-display text-sm font-semibold text-[#17365C]">
              Cris Control Medicamentos
            </span>
          </div>
          <p className="text-center">
            Hecha con cariño para acompañar cada día de recuperación de {childName}.
          </p>
          <div className="flex items-center gap-4">
            <a href="#cuidados" className="hover:text-[#17365C] whitespace-nowrap">
              Cuidados
            </a>
            <a href="#preguntas" className="hover:text-[#17365C] whitespace-nowrap">
              Preguntas
            </a>
            <a href="#acceso" className="hover:text-[#17365C] whitespace-nowrap">
              Entrar
            </a>
          </div>
        </div>
      </footer>
    </div>
  );
};
