import React, { useState } from 'react';
import {
  Bell,
  Copy,
  Check,
  LogOut,
  RefreshCw,
  UserPlus,
  X,
  Smartphone,
  Heart,
} from 'lucide-react';
import type { FamilyState, PendingSyncAction, Profile } from '../types/app';
import { authFetch, logOut } from '../lib/firebase';
import { PWAInstallButton } from './PWAInstallButton';

interface SettingsModalProps {
  profile: Profile;
  family: FamilyState;
  isOnline: boolean;
  pendingQueue: PendingSyncAction[];
  onSyncNow: () => Promise<void>;
  onRefresh: () => Promise<void>;
  onOpenNotifications: () => void;
  onOpenLanding: () => void;
  onClose: () => void;
}

export const SettingsModal: React.FC<SettingsModalProps> = ({
  profile,
  family,
  isOnline,
  pendingQueue,
  onSyncNow,
  onRefresh,
  onOpenNotifications,
  onOpenLanding,
  onClose,
}) => {
  const [childName, setChildName] = useState(family.child.name);
  const [treatmentStartDate, setTreatmentStartDate] = useState(family.group.treatmentStartDate);
  const [timezone, setTimezone] = useState(family.group.timezone || 'America/Bogota');
  const [careFrequencyDays, setCareFrequencyDays] = useState(
    family.careActivities[0]?.frequencyDays || 4,
  );
  const [fullName, setFullName] = useState(profile.fullName);

  const [saving, setSaving] = useState(false);
  const [saveMessage, setSaveMessage] = useState<string | null>(null);

  const [inviteRole, setInviteRole] = useState<'papa' | 'mama'>(
    family.myRole === 'papa' ? 'mama' : 'papa',
  );
  const [inviteEmail, setInviteEmail] = useState('');
  const [inviteShortCode, setInviteShortCode] = useState<string | null>(null);
  const [inviteAuthorizedEmail, setInviteAuthorizedEmail] = useState<string | null>(null);
  const [inviteUrl, setInviteUrl] = useState<string | null>(null);
  const [inviteError, setInviteError] = useState<string | null>(null);
  const [copied, setCopied] = useState<'code' | 'link' | null>(null);

  const handleSaveSettings = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    setSaveMessage(null);
    try {
      const res = await authFetch('/api/settings', {
        method: 'PUT',
        body: JSON.stringify({
          fullName: fullName.trim(),
          childName: childName.trim(),
          treatmentStartDate,
          timezone,
          careFrequencyDays,
        }),
      });
      if (!res.ok) throw new Error('Error al guardar cambios');
      await onRefresh();
      setSaveMessage('Configuración guardada y sincronizada.');
    } catch {
      setSaveMessage('No se pudo guardar la configuración. Verifica tu conexión.');
    } finally {
      setSaving(false);
    }
  };

  const handleCreateInvite = async () => {
    setInviteError(null);
    const res = await authFetch('/api/family/invitations', {
      method: 'POST',
      body: JSON.stringify({
        invitedRole: inviteRole,
        invitedEmail: inviteEmail.trim() || undefined,
      }),
    });
    const data = await res.json();
    if (!res.ok) {
      setInviteError(data.error || 'No se pudo generar la autorización.');
      return;
    }
    if (data.invitation?.token) {
      const url = `${window.location.origin}/?invite=${data.invitation.token}`;
      setInviteUrl(url);
      setInviteShortCode(data.invitation.shortCode || null);
      setInviteAuthorizedEmail(data.invitation.invitedEmail || null);
      setInviteEmail('');
      setCopied(null);
      await onRefresh();
    }
  };

  const copyText = async (text: string, type: 'code' | 'link') => {
    await navigator.clipboard.writeText(text);
    setCopied(type);
    setTimeout(() => setCopied(null), 2500);
  };

  return (
    <div className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-[#17365C]/45 backdrop-blur-xs p-0 sm:p-4">
      <div className="w-full max-w-xl rounded-t-3xl sm:rounded-3xl bg-white shadow-xl border border-slate-200/80 max-h-[92vh] flex flex-col">
        <div className="p-5 border-b border-slate-100 flex items-center justify-between shrink-0">
          <div>
            <h2 className="text-lg font-bold text-[#17365C]">Ajustes</h2>
            <p className="text-xs text-slate-500">Avisos en el celular, invitar a mamá o papá y datos de Cris</p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="min-h-[44px] min-w-[44px] rounded-xl flex items-center justify-center text-slate-400 hover:bg-slate-100"
            aria-label="Cerrar ajustes"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="p-5 sm:p-6 overflow-y-auto space-y-7">
          {/* 1. Avisos en el celular */}
          <section className="space-y-3">
            <div className="flex items-center gap-2">
              <Bell className="w-4 h-4 text-[#2478D4]" />
              <h3 className="text-sm font-bold text-[#17365C]">Avisos de medicinas y curaciones</h3>
            </div>
            <div className="rounded-2xl bg-[#EAF3FF]/70 border border-[#2478D4]/20 p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div className="text-xs text-[#17365C] space-y-1">
                <p className="font-bold">
                  {family.hasPushSubscription
                    ? 'Avisos activados en este celular'
                    : `Configura los recordatorios de ${family.child.name}`}
                </p>
                <p className="text-[#243247]/80">
                  Elige si quieres avisos de medicinas, hora de aviso para curaciones y envía un aviso de prueba.
                </p>
              </div>
              <button
                type="button"
                onClick={() => {
                  onClose();
                  onOpenNotifications();
                }}
                className="min-h-[46px] px-4 rounded-xl bg-[#2478D4] text-white text-xs font-bold hover:bg-[#1c64b5] whitespace-nowrap shrink-0"
              >
                Abrir ajustes de avisos
              </button>
            </div>
          </section>

          {/* 2. Invitaciones familiares */}
          <section className="space-y-3">
            <div className="flex items-center gap-2">
              <UserPlus className="w-4 h-4 text-[#2478D4]" />
              <h3 className="text-sm font-bold text-[#17365C]">Dar acceso a Papá o Mamá</h3>
            </div>
            <div className="rounded-2xl bg-[#F7F9FC] border border-slate-200/70 p-4 space-y-3">
              <div className="space-y-1.5">
                {family.members.map((m) => (
                  <div key={m.id} className="flex items-center justify-between text-xs">
                    <span className="font-semibold text-[#17365C]">{m.fullName}</span>
                    <span className="text-slate-500">
                      {m.role === 'mama' ? 'Mamá' : m.role === 'papa' ? 'Papá' : 'Cuidador'} · {m.email}
                    </span>
                  </div>
                ))}
              </div>

              <div className="pt-2 border-t border-slate-200/70 space-y-2.5">
                <p className="text-xs font-semibold text-[#17365C]">
                  Vincular sin necesidad de enlace (por correo o código corto)
                </p>
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                  <select
                    value={inviteRole}
                    onChange={(e) => setInviteRole(e.target.value as 'papa' | 'mama')}
                    className="min-h-[42px] px-3 rounded-xl border border-slate-200 bg-white text-xs"
                  >
                    <option value="mama">Vincular a Mamá</option>
                    <option value="papa">Vincular a Papá</option>
                  </select>
                  <input
                    type="email"
                    value={inviteEmail}
                    onChange={(e) => setInviteEmail(e.target.value)}
                    placeholder="Correo de Mamá/Papá (opcional)"
                    className="sm:col-span-2 min-h-[42px] px-3 rounded-xl border border-slate-200 bg-white text-xs"
                  />
                </div>
                <button
                  type="button"
                  onClick={handleCreateInvite}
                  className="w-full min-h-[42px] px-4 rounded-xl bg-[#17365C] text-white text-xs font-semibold hover:bg-[#1e4675]"
                >
                  {inviteEmail.trim()
                    ? 'Autorizar acceso directo por correo y código'
                    : 'Generar código corto de 6 caracteres'}
                </button>
                {inviteError && <p className="text-xs text-[#E45858]">{inviteError}</p>}
              </div>

              {(inviteShortCode || inviteUrl) && (
                <div className="rounded-xl bg-white border border-[#2478D4]/30 p-3.5 space-y-2.5">
                  {inviteAuthorizedEmail && (
                    <p className="text-xs text-[#24A56A] font-semibold">
                      Acceso directo activado para {inviteAuthorizedEmail}: al iniciar sesión con ese correo podrá entrar en un toque sin copiar enlaces.
                    </p>
                  )}
                  {inviteShortCode && (
                    <div className="flex items-center justify-between gap-2">
                      <div>
                        <p className="text-[11px] text-slate-500">Código corto (dictar o enviar):</p>
                        <p className="font-mono tabular-nums text-lg font-bold tracking-widest text-[#17365C]">
                          {inviteShortCode}
                        </p>
                      </div>
                      <button
                        type="button"
                        onClick={() => void copyText(inviteShortCode, 'code')}
                        className="min-h-[38px] px-3 rounded-lg bg-[#EAF3FF] text-[#17365C] text-xs font-semibold flex items-center gap-1 shrink-0"
                      >
                        {copied === 'code' ? <Check className="w-3.5 h-3.5 text-[#24A56A]" /> : <Copy className="w-3.5 h-3.5" />}
                        {copied === 'code' ? 'Copiado' : 'Copiar código'}
                      </button>
                    </div>
                  )}
                  {inviteUrl && (
                    <div className="flex items-center justify-between gap-2 pt-2 border-t border-slate-100">
                      <p className="text-[11px] font-mono text-slate-500 truncate">{inviteUrl}</p>
                      <button
                        type="button"
                        onClick={() => void copyText(inviteUrl, 'link')}
                        className="min-h-[36px] px-2.5 rounded-lg bg-slate-100 text-[#17365C] text-[11px] font-semibold flex items-center gap-1 shrink-0"
                      >
                        {copied === 'link' ? <Check className="w-3.5 h-3.5 text-[#24A56A]" /> : <Copy className="w-3.5 h-3.5" />}
                        {copied === 'link' ? 'Copiado' : 'Enlace'}
                      </button>
                    </div>
                  )}
                </div>
              )}
            </div>
          </section>

          {/* 3. Formulario de configuración general */}
          <form onSubmit={handleSaveSettings} className="space-y-4">
            <h3 className="text-sm font-bold text-[#17365C]">Preferencias y Tratamiento</h3>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-semibold text-[#17365C] mb-1">
                  Nombre de quien cuida
                </label>
                <input
                  type="text"
                  value={fullName}
                  onChange={(e) => setFullName(e.target.value)}
                  className="w-full min-h-[44px] px-3 rounded-xl border border-slate-200 bg-[#F7F9FC] text-sm"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-[#17365C] mb-1">
                  Nombre del niño
                </label>
                <input
                  type="text"
                  value={childName}
                  onChange={(e) => setChildName(e.target.value)}
                  className="w-full min-h-[44px] px-3 rounded-xl border border-slate-200 bg-[#F7F9FC] text-sm"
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
                  className="w-full min-h-[44px] px-3 rounded-xl border border-slate-200 bg-[#F7F9FC] text-sm"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-[#17365C] mb-1">
                  Zona horaria
                </label>
                <select
                  value={timezone}
                  onChange={(e) => setTimezone(e.target.value)}
                  className="w-full min-h-[44px] px-3 rounded-xl border border-slate-200 bg-[#F7F9FC] text-sm"
                >
                  <option value="America/Bogota">America/Bogota (Colombia)</option>
                  <option value="America/Mexico_City">America/Mexico_City</option>
                  <option value="America/Lima">America/Lima</option>
                  <option value="America/Santiago">America/Santiago</option>
                  <option value="America/Argentina/Buenos_Aires">America/Buenos_Aires</option>
                  <option value="America/New_York">America/New_York</option>
                  <option value="Europe/Madrid">Europe/Madrid</option>
                </select>
              </div>
              <div className="sm:col-span-2">
                <label className="block text-xs font-semibold text-[#17365C] mb-1">
                  Curación cada (días)
                </label>
                <input
                  type="number"
                  min={1}
                  max={30}
                  value={careFrequencyDays}
                  onChange={(e) => setCareFrequencyDays(Number(e.target.value) || 4)}
                  className="w-full min-h-[44px] px-3 rounded-xl border border-slate-200 bg-[#F7F9FC] text-sm font-mono"
                />
              </div>
            </div>

            {saveMessage && (
              <p className="text-xs font-semibold text-[#24A56A]">{saveMessage}</p>
            )}

            <button
              type="submit"
              disabled={saving}
              className="w-full min-h-[46px] rounded-xl bg-[#2478D4] text-white text-sm font-semibold hover:bg-[#1c64b5] disabled:opacity-60"
            >
              {saving ? 'Guardando...' : 'Guardar configuración'}
            </button>
          </form>

          {/* 4. Icono en el celular */}
          <section className="space-y-3 pt-2 border-t border-slate-100">
            <div className="flex items-center gap-2">
              <Smartphone className="w-4 h-4 text-[#2478D4]" />
              <h3 className="text-sm font-bold text-[#17365C]">Poner icono en la pantalla del celular</h3>
            </div>
            <PWAInstallButton variant="card" />

            <div className="rounded-2xl bg-[#F7F9FC] p-4 border border-slate-200/70 flex items-center justify-between gap-3">
              <div className="text-xs">
                <p className="font-semibold text-[#17365C]">
                  {isOnline ? 'Todo guardado en internet' : 'Sin conexión a internet'}
                </p>
                <p className="text-slate-500 mt-0.5 tabular-nums">
                  {pendingQueue.length === 0
                    ? 'Todo está al día entre papá y mamá'
                    : `Faltan ${pendingQueue.length} registro(s) por enviar`}
                </p>
              </div>
              <button
                type="button"
                onClick={onSyncNow}
                className="min-h-[42px] px-3 rounded-xl bg-white border border-slate-200 text-xs font-semibold text-[#17365C] flex items-center gap-1.5"
              >
                <RefreshCw className="w-3.5 h-3.5" />
                Actualizar
              </button>
            </div>
          </section>

          <div className="pt-2 border-t border-slate-100 space-y-2.5">
            <button
              type="button"
              onClick={() => {
                onClose();
                onOpenLanding();
              }}
              className="w-full min-h-[46px] rounded-xl bg-[#EAF3FF]/70 hover:bg-[#EAF3FF] text-[#17365C] text-sm font-semibold flex items-center justify-center gap-2 transition-colors"
            >
              <Heart className="w-4 h-4 text-[#2478D4]" />
              Ver portada de bienvenida
            </button>
            <button
              type="button"
              onClick={() => logOut()}
              className="w-full min-h-[46px] rounded-xl border border-[#E45858]/30 text-[#E45858] text-sm font-semibold hover:bg-[#E45858]/5 flex items-center justify-center gap-2"
            >
              <LogOut className="w-4 h-4" />
              Cerrar sesión
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
