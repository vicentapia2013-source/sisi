import React from 'react';
import { computeAccuracy } from '../game/engineMath';
import type { HudSnapshot } from '../game/types';

interface StatusModalProps {
  hud: HudSnapshot;
  onResume: () => void;
  onRestart: () => void;
  onReturnTitle: () => void;
}

export const StatusModal: React.FC<StatusModalProps> = ({
  hud,
  onResume,
  onRestart,
  onReturnTitle,
}) => {
  if (hud.phase !== 'paused' && hud.phase !== 'gameover') return null;

  const isVictory = hud.phase === 'gameover' && hud.outcome === 'victory';
  const isDefeat = hud.phase === 'gameover' && hud.outcome === 'defeat';
  const accuracy = computeAccuracy(hud.shotsHit, hud.shotsFired);

  return (
    <div className="fixed inset-0 z-40 flex items-center justify-center p-4 bg-[#06050c]/75">
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="modal-title"
        className="w-full max-w-md bg-[#120f20] border-2 border-[#6b212c] p-6 md:p-7 snes-bevel flex flex-col gap-5"
      >
        <div className="flex flex-col gap-1.5 text-center">
          <span className="font-pixel text-[11px] text-[#a69ec4] tracking-widest">
            {hud.phase === 'paused'
              ? `ZONA ${hud.zoneIndex + 1}/${hud.totalZones} · ${hud.zoneName.toUpperCase()}`
              : isVictory
                ? 'MANSIÓN PURGADA · MISIÓN COMPLETADA'
                : `CAÍSTE EN ZONA ${hud.zoneIndex + 1}/${hud.totalZones}`}
          </span>

          <h2
            id="modal-title"
            className={`font-pixel text-2xl md:text-3xl snes-text-shadow ${
              isVictory
                ? 'text-[#4ade80]'
                : isDefeat
                  ? 'text-[#ef4444]'
                  : 'text-[#facc15]'
            }`}
          >
            {hud.phase === 'paused'
              ? 'JUEGO EN PAUSA'
              : isVictory
                ? '¡VICTORIA!'
                : 'FIN DE PARTIDA'}
          </h2>
        </div>

        {/* 3 Tabular Stat Tiles */}
        <div className="grid grid-cols-3 gap-2.5 text-center">
          <div className="bg-[#0b0914] border border-[#322b4a] p-2.5">
            <div className="text-[10px] font-pixel text-[#a69ec4] mb-1">PUNTOS</div>
            <div className="text-base font-pixel text-[#facc15] tabular-nums">
              {hud.score}
            </div>
          </div>

          <div className="bg-[#0b0914] border border-[#322b4a] p-2.5">
            <div className="text-[10px] font-pixel text-[#a69ec4] mb-1">PRECISIÓN</div>
            <div className="text-base font-pixel text-[#f3efe0] tabular-nums">
              {accuracy}%
            </div>
          </div>

          <div className="bg-[#0b0914] border border-[#322b4a] p-2.5">
            <div className="text-[10px] font-pixel text-[#a69ec4] mb-1">
              {isDefeat ? 'BAJAS' : 'CABEZAS'}
            </div>
            <div className="text-base font-pixel text-[#4ade80] tabular-nums">
              {isDefeat ? hud.kills : hud.headshots}
            </div>
          </div>
        </div>

        <div className="flex items-center justify-between text-xs font-arcade text-[#c4bddf] px-1">
          <span>Mejor Puntuación: <strong className="text-[#facc15] tabular-nums">{hud.bestScore}</strong></span>
          <span>Tiempo: <strong className="text-[#f3efe0] tabular-nums">{hud.elapsedSeconds}s</strong></span>
        </div>

        {/* Action Buttons */}
        <div className="flex flex-col gap-2.5 pt-1">
          {hud.phase === 'paused' ? (
            <button
              type="button"
              onClick={onResume}
              className="w-full py-3 bg-[#b91c1c] hover:bg-[#dc2626] text-[#fef08a] font-pixel text-sm border-2 border-[#fef08a] snes-bevel cursor-pointer transition-colors"
            >
              REANUDAR
            </button>
          ) : (
            <button
              type="button"
              data-start="true"
              onClick={onRestart}
              className="w-full py-3 bg-[#b91c1c] hover:bg-[#dc2626] text-[#fef08a] font-pixel text-sm border-2 border-[#fef08a] snes-bevel cursor-pointer transition-colors"
            >
              JUGAR DE NUEVO
            </button>
          )}

          <div className="grid grid-cols-2 gap-2.5">
            {hud.phase === 'paused' && (
              <button
                type="button"
                onClick={onRestart}
                className="py-2.5 bg-[#1b1730] hover:bg-[#272145] text-[#f3efe0] font-pixel text-xs border border-[#473d66] cursor-pointer transition-colors"
              >
                REINICIAR
              </button>
            )}

            <button
              type="button"
              onClick={onReturnTitle}
              className={`py-2.5 bg-[#1b1730] hover:bg-[#272145] text-[#c4bddf] font-pixel text-xs border border-[#473d66] cursor-pointer transition-colors ${
                hud.phase === 'gameover' ? 'col-span-2' : ''
              }`}
            >
              MENÚ PRINCIPAL
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
