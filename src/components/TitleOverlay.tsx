import React from 'react';
import { Download } from 'lucide-react';

interface TitleOverlayProps {
  bestScore: number;
  onStart: () => void;
}

export const TitleOverlay: React.FC<TitleOverlayProps> = ({ bestScore, onStart }) => {
  const isStandaloneFile =
    typeof window !== 'undefined' &&
    (window.location.protocol === 'file:' ||
      window.location.pathname.endsWith('LaCasaDeLosMuertos16Bit.html'));

  return (
    <div className="fixed inset-0 z-30 flex flex-col justify-between p-6 md:p-12 pointer-events-none bg-gradient-to-r from-[#090811]/90 via-[#090811]/45 to-transparent">
      {/* Upper calm negative-space region: Bespoke 16-bit Crest + Title Lockup */}
      <div className="max-w-2xl flex flex-col items-start gap-5 pt-2 md:pt-6 pointer-events-auto">
        <div className="flex items-center gap-3">
          {/* Custom SNES Skull & Crosshairs Crest */}
          <svg viewBox="0 0 48 48" className="w-12 h-12 shrink-0" aria-hidden="true">
            <rect x="4" y="4" width="40" height="40" fill="#180d16" stroke="#b91c1c" strokeWidth="3" />
            <path
              d="M16 14h16v12h-3v6h-10v-6h-3z"
              fill="#f3efe0"
              stroke="#090811"
              strokeWidth="2"
            />
            <rect x="19" y="19" width="4" height="4" fill="#dc2626" />
            <rect x="25" y="19" width="4" height="4" fill="#dc2626" />
            <rect x="21" y="28" width="2" height="4" fill="#090811" />
            <rect x="25" y="28" width="2" height="4" fill="#090811" />
            <path d="M24 2v7M24 39v7M2 24h7M39 24h7" stroke="#facc15" strokeWidth="2.5" />
          </svg>
          <span className="font-pixel text-xs text-[#facc15] tracking-widest snes-text-shadow">
            EDICIÓN 16-BIT · 4 ZONAS EXTENDIDAS
          </span>
        </div>

        <h1 className="font-pixel text-4xl sm:text-5xl md:text-6xl leading-[1.08] text-[#f3efe0] snes-text-shadow text-balance">
          LA CASA DE LOS <span className="text-[#ef4444]">MUERTOS</span>
        </h1>

        <p className="font-arcade text-base md:text-lg text-[#d6d0ec] max-w-lg leading-relaxed snes-text-shadow">
          Ábrete paso sobre rieles por la mansión maldita. Desbloquea pistola, escopeta, subfusil y fusil de asalto hasta enfrentar a la Emperatriz Alada en el tejado.
        </p>

        <div className="flex flex-wrap items-center gap-3 pt-2">
          <button
            type="button"
            data-start="true"
            onClick={onStart}
            className="px-7 py-3.5 bg-[#b91c1c] hover:bg-[#dc2626] active:translate-y-0.5 text-[#fef08a] font-pixel text-base tracking-wider border-2 border-[#fef08a] snes-bevel cursor-pointer transition-colors whitespace-nowrap"
          >
            INICIAR MISIÓN
          </button>

          {!isStandaloneFile && (
            <a
              href="./LaCasaDeLosMuertos16Bit.html"
              download="LaCasaDeLosMuertos16Bit.html"
              data-download-html="true"
              className="inline-flex items-center gap-2 px-5 py-3.5 bg-[#1a142d]/95 hover:bg-[#2a2147] active:translate-y-0.5 text-[#f3efe0] font-pixel text-xs md:text-sm tracking-wider border-2 border-[#7c6fa0] snes-bevel cursor-pointer transition-colors whitespace-nowrap"
            >
              <Download className="w-4 h-4 text-[#facc15]" />
              DESCARGAR .HTML (WINDOWS)
            </a>
          )}

          {bestScore > 0 && (
            <div className="px-4 py-3 bg-[#120e21]/90 border-2 border-[#3b3355] snes-bevel">
              <span className="text-[11px] font-pixel text-[#a69ec4] mr-2">RÉCORD</span>
              <span className="text-base font-pixel text-[#facc15] tabular-nums">
                {bestScore.toString().padStart(6, '0')}
              </span>
            </div>
          )}
        </div>
      </div>

      {/* Bottom single flat control-hint line */}
      <div className="flex items-center justify-between text-xs md:text-sm font-arcade text-[#c4bddf] snes-text-shadow">
        <span>
          Ratón Apuntar · Clic Izq. Disparar · Clic Der. / R / Espacio Recargar · P / Esc Pausa
        </span>
      </div>
    </div>
  );
};
