import React, { useState } from 'react';

export const BrandGlassesMark: React.FC<{ className?: string }> = ({ className = 'h-8 w-auto' }) => {
  const [imgError, setImgError] = useState(false);

  if (imgError) {
    return (
      <svg
        viewBox="0 0 120 52"
        className={className}
        fill="none"
        aria-label="Cris Control Medicamentos"
      >
        <path
          d="M6 20C6 11 13 6 24 6H35C43 6 48 10 51 16C54 14 66 14 69 16C72 10 77 6 85 6H96C107 6 114 11 114 20V26C114 40 105 47 92 47C79 47 71 39 69 27C67 23 53 23 51 27C49 39 41 47 28 47C15 47 6 40 6 26V20Z"
          fill="#2478D4"
        />
        <rect x="13" y="12" width="32" height="29" rx="10" fill="#FFFFFF" />
        <rect x="75" y="12" width="32" height="29" rx="10" fill="#FFFFFF" />
        <path d="M91 18V35M82.5 26.5H99.5" stroke="#2478D4" strokeWidth="5.5" strokeLinecap="round" />
      </svg>
    );
  }

  return (
    <img
      src="/assets/aistudio/Gafas_azules_con_s_mbolo_m_dico_d207213b.png"
      alt="Cris Control Medicamentos"
      referrerPolicy="no-referrer"
      onError={() => setImgError(true)}
      className={className}
    />
  );
};

export const BrandFullLockup: React.FC<{ className?: string }> = ({ className = 'w-48 h-auto' }) => {
  const [imgError, setImgError] = useState(false);

  if (imgError) {
    return (
      <div className="flex flex-col items-center gap-2 text-center">
        <BrandGlassesMark className="h-14 w-auto" />
        <p className="text-xl font-bold text-[#17365C] tracking-tight">Cris Control Medicamentos</p>
        <p className="text-xs text-[#243247]/70">Cuidamos de Cris, juntos.</p>
      </div>
    );
  }

  return (
    <img
      src="/assets/aistudio/Cris_Control__Salud_y_Medicamentos_20a05a57.png"
      alt="Cris Control Medicamentos — Cuidamos de Cris, juntos"
      referrerPolicy="no-referrer"
      onError={() => setImgError(true)}
      className={className}
    />
  );
};
