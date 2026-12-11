import React, { useMemo, useState } from 'react';
import { History, Filter } from 'lucide-react';
import type { FamilyState } from '../types/app';
import { formatShortDateTime } from '../lib/timeClient';

interface HistoryTabProps {
  family: FamilyState;
}

type CategoryFilter = 'all' | 'medications' | 'care' | 'photos' | 'config';

export const HistoryTab: React.FC<HistoryTabProps> = ({ family }) => {
  const tz = family.group.timezone || 'America/Bogota';
  const [category, setCategory] = useState<CategoryFilter>('all');
  const [userIdFilter, setUserIdFilter] = useState<string>('all');
  const [dateFilter, setDateFilter] = useState<string>('');

  const filtered = useMemo(() => {
    return family.auditLogs.filter((item) => {
      if (category === 'medications' && item.entityType !== 'dose_log' && item.entityType !== 'medication') {
        return false;
      }
      if (category === 'care' && item.entityType !== 'care_log') {
        return false;
      }
      if (category === 'photos' && item.entityType !== 'wound_photo') {
        return false;
      }
      if (
        category === 'config' &&
        item.entityType !== 'family_group' &&
        item.entityType !== 'family_invitation' &&
        item.entityType !== 'family_member'
      ) {
        return false;
      }
      if (userIdFilter !== 'all' && String(item.userId) !== userIdFilter) {
        return false;
      }
      if (dateFilter) {
        const localDate = new Intl.DateTimeFormat('en-CA', {
          timeZone: tz,
          year: 'numeric',
          month: '2-digit',
          day: '2-digit',
        }).format(new Date(item.createdAt));
        if (localDate !== dateFilter) return false;
      }
      return true;
    });
  }, [family.auditLogs, category, userIdFilter, dateFilter, tz]);

  const filterButtons: Array<{ key: CategoryFilter; label: string }> = [
    { key: 'all', label: 'Todo' },
    { key: 'medications', label: 'Medicamentos' },
    { key: 'care', label: 'Curaciones' },
    { key: 'photos', label: 'Fotografías' },
    { key: 'config', label: 'Configuración' },
  ];

  return (
    <div className="space-y-5">
      <div>
        <h2 className="text-xl font-bold text-[#17365C]">Historial</h2>
        <p className="text-xs text-slate-500 mt-0.5">
          Registro trazable e inmutable de dosis, curaciones, fotografías y cambios
        </p>
      </div>

      {/* Interactive Filter Controls */}
      <section className="rounded-3xl bg-white border border-slate-200/80 p-4 space-y-3">
        <div className="flex items-center gap-1.5 overflow-x-auto pb-1">
          {filterButtons.map((btn) => (
            <button
              key={btn.key}
              type="button"
              onClick={() => setCategory(btn.key)}
              className={`min-h-[40px] px-3.5 py-1.5 rounded-xl text-xs font-semibold whitespace-nowrap shrink-0 transition-colors ${
                category === btn.key
                  ? 'bg-[#2478D4] text-white'
                  : 'bg-[#F7F9FC] text-slate-600 hover:bg-slate-100'
              }`}
            >
              {btn.label}
            </button>
          ))}
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 pt-1">
          <div className="flex items-center gap-2">
            <Filter className="w-4 h-4 text-slate-400 shrink-0" />
            <select
              value={userIdFilter}
              onChange={(e) => setUserIdFilter(e.target.value)}
              className="w-full min-h-[42px] px-3 rounded-xl border border-slate-200 bg-[#F7F9FC] text-xs"
            >
              <option value="all">Todos los cuidadores</option>
              {family.members.map((m) => (
                <option key={m.userId} value={String(m.userId)}>
                  {m.fullName} ({m.role === 'mama' ? 'Mamá' : m.role === 'papa' ? 'Papá' : 'Cuidador'})
                </option>
              ))}
            </select>
          </div>
          <div className="flex items-center gap-2">
            <input
              type="date"
              value={dateFilter}
              onChange={(e) => setDateFilter(e.target.value)}
              className="w-full min-h-[42px] px-3 rounded-xl border border-slate-200 bg-[#F7F9FC] text-xs"
            />
            {dateFilter && (
              <button
                type="button"
                onClick={() => setDateFilter('')}
                className="min-h-[42px] px-3 rounded-xl border border-slate-200 text-xs font-semibold text-slate-600 shrink-0"
              >
                Limpiar
              </button>
            )}
          </div>
        </div>
      </section>

      <section className="rounded-3xl bg-white border border-slate-200/80 shadow-xs p-5">
        {filtered.length === 0 ? (
          <div className="py-8 text-center text-xs text-slate-500">
            <History className="w-8 h-8 text-slate-300 mx-auto mb-2" />
            No hay movimientos que coincidan con los filtros seleccionados.
          </div>
        ) : (
          <div className="divide-y divide-slate-100">
            {filtered.map((item) => (
              <div key={item.id} className="py-3.5 first:pt-0 last:pb-0">
                <p className="text-sm text-[#17365C] font-medium leading-snug">
                  {item.description}
                </p>
                <div className="mt-1 flex flex-wrap items-center gap-x-2 text-xs text-slate-500 tabular-nums">
                  <span>{item.userName}</span>
                  <span aria-hidden="true">·</span>
                  <span>{formatShortDateTime(item.createdAt, tz)}</span>
                  <span aria-hidden="true">·</span>
                  <span className="text-slate-400">#{item.id}</span>
                </div>
              </div>
            ))}
          </div>
        )}
      </section>
    </div>
  );
};
