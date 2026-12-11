import React, { useState } from 'react';
import { HeartHandshake, KeyRound, UserPlus, LogOut, CheckCircle2 } from 'lucide-react';
import type { PendingEmailInvitation } from '../types/app';
import { authFetch, logOut } from '../lib/firebase';
import { getZonedNow } from '../lib/timeClient';
import { BrandGlassesMark } from './BrandLogo';

interface FamilyOnboardingProps {
  defaultName: string;
  initialInviteToken: string | null;
  pendingInvitations?: PendingEmailInvitation[];
  onCompleted: () => Promise<void>;
}

export const FamilyOnboarding: React.FC<FamilyOnboardingProps> = ({
  defaultName,
  initialInviteToken,
  pendingInvitations = [],
  onCompleted,
}) => {
  const [tab, setTab] = useState<'create' | 'join'>(
    initialInviteToken || pendingInvitations.length > 0 ? 'join' : 'create',
  );
  const [showManualOptions, setShowManualOptions] = useState(pendingInvitations.length === 0);
  const [fullName, setFullName] = useState(defaultName);
  const [role, setRole] = useState<'papa' | 'mama'>('mama');
  const [childName, setChildName] = useState('Cristopher');
  const [treatmentStartDate, setTreatmentStartDate] = useState(
    () => getZonedNow('America/Bogota').dateStr,
  );
  const [inviteToken, setInviteToken] = useState(initialInviteToken || '');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const handleAcceptDirect = async (token: string) => {
    setError(null);
    setSubmitting(true);
    try {
      const res = await authFetch('/api/family/invitations/accept', {
        method: 'POST',
        body: JSON.stringify({
          fullName: fullName.trim() || defaultName,
          token,
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'No se pudo aceptar la autorización.');
      await onCompleted();
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Error al vincular.');
    } finally {
      setSubmitting(false);
    }
  };

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    if (!fullName.trim()) {
      setError('Ingresa tu nombre.');
      return;
    }
    setSubmitting(true);
    try {
      const res = await authFetch('/api/family/create', {
        method: 'POST',
        body: JSON.stringify({
          fullName: fullName.trim(),
          role,
          childName: childName.trim() || 'Cristopher',
          treatmentStartDate,
          timezone: 'America/Bogota',
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'No se pudo crear el espacio familiar');
      await onCompleted();
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Error al crear el espacio familiar.');
    } finally {
      setSubmitting(false);
    }
  };

  const handleJoin = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    if (!fullName.trim()) {
      setError('Ingresa tu nombre.');
      return;
    }
    let cleanToken = inviteToken.trim();
    if (cleanToken.includes('invite=')) {
      try {
        const u = new URL(cleanToken);
        cleanToken = u.searchParams.get('invite') || cleanToken;
      } catch {
        const match = cleanToken.match(/invite=([a-zA-Z0-9]+)/);
        if (match?.[1]) cleanToken = match[1];
      }
    }
    if (!cleanToken) {
      setError('Pega el enlace o código de invitación que te compartió el otro cuidador.');
      return;
    }
    setSubmitting(true);
    try {
      const res = await authFetch('/api/family/invitations/accept', {
        method: 'POST',
        body: JSON.stringify({
          fullName: fullName.trim(),
          token: cleanToken,
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Invitación inválida o expirada');
      await onCompleted();
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'No se pudo aceptar la invitación.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="min-h-screen bg-[#F7F9FC] flex flex-col justify-center px-4 py-8">
      <div className="max-w-lg w-full mx-auto bg-white rounded-3xl shadow-sm border border-slate-200/80 p-6 sm:p-8">
        <div className="flex items-center justify-between mb-6">
          <div className="flex items-center gap-3">
            <BrandGlassesMark className="h-9 w-auto" />
            <div>
              <h1 className="text-lg font-bold text-[#17365C]">Bienvenido a Cris Control</h1>
              <p className="text-xs text-slate-500">Configura el espacio compartido de cuidado</p>
            </div>
          </div>
          <button
            type="button"
            onClick={() => logOut()}
            className="min-h-[40px] px-3 rounded-lg text-xs font-medium text-slate-500 hover:bg-slate-100 flex items-center gap-1.5"
          >
            <LogOut className="w-3.5 h-3.5" />
            Salir
          </button>
        </div>

        {pendingInvitations.length > 0 && (
          <div className="mb-5 rounded-2xl bg-[#EAF3FF] border border-[#2478D4]/35 p-5 space-y-4">
            {pendingInvitations.map((inv) => (
              <div key={inv.id} className="space-y-3">
                <div className="flex items-start gap-3">
                  <CheckCircle2 className="w-6 h-6 text-[#2478D4] shrink-0 mt-0.5" />
                  <div className="text-[#17365C]">
                    <p className="font-bold text-base">
                      {inv.invitedByName} ya te dio acceso para cuidar a {inv.childName}
                    </p>
                    <p className="text-sm mt-1 text-[#243247]/80">
                      Solo toca este botón para entrar. No necesitas códigos ni enlaces.
                    </p>
                  </div>
                </div>
                <button
                  type="button"
                  disabled={submitting}
                  onClick={() => void handleAcceptDirect(inv.token)}
                  className="w-full min-h-[54px] rounded-2xl bg-[#2478D4] text-white text-base font-bold hover:bg-[#1c64b5] disabled:opacity-60"
                >
                  {submitting ? 'Entrando...' : `Entrar al cuidado de ${inv.childName}`}
                </button>
              </div>
            ))}

            {!showManualOptions && (
              <button
                type="button"
                onClick={() => setShowManualOptions(true)}
                className="w-full text-center text-xs font-medium text-slate-500 hover:text-[#17365C] pt-1"
              >
                ¿Usar un código distinto o crear otro espacio?
              </button>
            )}
          </div>
        )}

        {showManualOptions && (
          <>
            <div className="grid grid-cols-2 gap-1.5 p-1 bg-[#F7F9FC] rounded-xl border border-slate-200/70 mb-6">
              <button
                type="button"
                onClick={() => {
                  setTab('join');
                  setError(null);
                }}
                className={`min-h-[46px] rounded-lg text-xs font-semibold flex items-center justify-center gap-1.5 transition-colors ${
                  tab === 'join' ? 'bg-white text-[#17365C] shadow-xs' : 'text-slate-500'
                }`}
              >
                <UserPlus className="w-4 h-4" />
                Tengo código
              </button>
              <button
                type="button"
                onClick={() => {
                  setTab('create');
                  setError(null);
                }}
                className={`min-h-[46px] rounded-lg text-xs font-semibold flex items-center justify-center gap-1.5 transition-colors ${
                  tab === 'create' ? 'bg-white text-[#17365C] shadow-xs' : 'text-slate-500'
                }`}
              >
                <HeartHandshake className="w-4 h-4" />
                Crear espacio nuevo
              </button>
            </div>

        {tab === 'create' ? (
          <form onSubmit={handleCreate} className="space-y-4">
            <div>
              <label className="block text-xs font-semibold text-[#17365C] mb-1.5">
                ¿Quién eres?
              </label>
              <div className="grid grid-cols-2 gap-2.5">
                <button
                  type="button"
                  onClick={() => setRole('mama')}
                  className={`min-h-[48px] rounded-xl border text-sm font-semibold transition-all ${
                    role === 'mama'
                      ? 'bg-[#EAF3FF] border-[#2478D4] text-[#17365C]'
                      : 'bg-white border-slate-200 text-slate-600'
                  }`}
                >
                  Mamá
                </button>
                <button
                  type="button"
                  onClick={() => setRole('papa')}
                  className={`min-h-[48px] rounded-xl border text-sm font-semibold transition-all ${
                    role === 'papa'
                      ? 'bg-[#EAF3FF] border-[#2478D4] text-[#17365C]'
                      : 'bg-white border-slate-200 text-slate-600'
                  }`}
                >
                  Papá
                </button>
              </div>
            </div>

            <div>
              <label className="block text-xs font-semibold text-[#17365C] mb-1">
                Tu nombre completo
              </label>
              <input
                type="text"
                value={fullName}
                onChange={(e) => setFullName(e.target.value)}
                placeholder={role === 'mama' ? 'Ej: Laura (Mamá)' : 'Ej: Bryan (Papá)'}
                className="w-full min-h-[46px] px-3.5 rounded-xl border border-slate-200 bg-[#F7F9FC] text-sm focus:outline-none focus:ring-2 focus:ring-[#2478D4]/30"
              />
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-semibold text-[#17365C] mb-1">
                  Nombre del niño
                </label>
                <input
                  type="text"
                  value={childName}
                  onChange={(e) => setChildName(e.target.value)}
                  className="w-full min-h-[46px] px-3.5 rounded-xl border border-slate-200 bg-[#F7F9FC] text-sm focus:outline-none focus:ring-2 focus:ring-[#2478D4]/30"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-[#17365C] mb-1">
                  Inicio del tratamiento
                </label>
                <input
                  type="date"
                  value={treatmentStartDate}
                  onChange={(e) => setTreatmentStartDate(e.target.value)}
                  className="w-full min-h-[46px] px-3.5 rounded-xl border border-slate-200 bg-[#F7F9FC] text-sm focus:outline-none focus:ring-2 focus:ring-[#2478D4]/30"
                />
              </div>
            </div>

            <div className="rounded-xl bg-[#EAF3FF] p-3.5 text-xs text-[#17365C]">
              Se precargarán los datos base de la fórmula médica (Cefalexina y Advil Children) y las curaciones cada 4 días para que papá y mamá confirmen los horarios exactos antes de activar las alertas.
            </div>

            {error && (
              <div className="rounded-xl bg-[#E45858]/10 border border-[#E45858]/25 px-3.5 py-2.5 text-xs text-[#9e2a2a]">
                {error}
              </div>
            )}

            <button
              type="submit"
              disabled={submitting}
              className="w-full min-h-[48px] rounded-xl bg-[#2478D4] text-white font-semibold text-sm hover:bg-[#1c64b5] transition-colors disabled:opacity-60"
            >
              {submitting ? 'Creando espacio...' : 'Crear espacio familiar de Cristopher'}
            </button>
          </form>
        ) : (
          <form onSubmit={handleJoin} className="space-y-4">
            <div>
              <label className="block text-xs font-semibold text-[#17365C] mb-1">
                Tu nombre
              </label>
              <input
                type="text"
                value={fullName}
                onChange={(e) => setFullName(e.target.value)}
                placeholder="Ej: Papá / Mamá"
                className="w-full min-h-[46px] px-3.5 rounded-xl border border-slate-200 bg-[#F7F9FC] text-sm focus:outline-none focus:ring-2 focus:ring-[#2478D4]/30"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-[#17365C] mb-1">
                Código corto de 6 caracteres o enlace
              </label>
              <div className="relative">
                <KeyRound className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  value={inviteToken}
                  onChange={(e) => setInviteToken(e.target.value)}
                  placeholder="Ej: K7M9P2 o pega el enlace"
                  className="w-full min-h-[46px] pl-10 pr-3.5 rounded-xl border border-slate-200 bg-[#F7F9FC] text-sm focus:outline-none focus:ring-2 focus:ring-[#2478D4]/30"
                />
              </div>
            </div>

            {error && (
              <div className="rounded-xl bg-[#E45858]/10 border border-[#E45858]/25 px-3.5 py-2.5 text-xs text-[#9e2a2a]">
                {error}
              </div>
            )}

            <button
              type="submit"
              disabled={submitting}
              className="w-full min-h-[48px] rounded-xl bg-[#2478D4] text-white font-semibold text-sm hover:bg-[#1c64b5] transition-colors disabled:opacity-60"
            >
              {submitting ? 'Uniéndote...' : 'Unirme al cuidado de Cristopher'}
            </button>
          </form>
        )}
          </>
        )}
      </div>
    </div>
  );
};
