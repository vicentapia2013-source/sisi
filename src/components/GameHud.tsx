import React from 'react';
import type { HudSnapshot } from '../game/types';

interface GameHudProps {
  hud: HudSnapshot;
  onToggleMute: () => void;
  onTogglePause: () => void;
  onRestart: () => void;
  onToggleScanlines: () => void;
  onReloadClick: () => void;
}

function VitalityIcon({ state }: { state: 'full' | 'cracked' | 'empty' }) {
  const fill =
    state === 'full' ? '#dc2626' : state === 'cracked' ? '#f59e0b' : '#1e1b2e';
  const hi =
    state === 'full' ? '#fca5a5' : state === 'cracked' ? '#fde68a' : '#332f4d';

  return (
    <svg viewBox="0 0 24 24" className="w-6 h-6 shrink-0" aria-hidden="true">
      <path
        d="M12 21s-7.5-4.7-9.5-9.4C1.1 8.3 3 4.5 6.8 4.5c2 0 3.7 1 5.2 2.9 1.5-1.9 3.2-2.9 5.2-2.9 3.8 0 5.7 3.8 4.3 7.1C19.5 16.3 12 21 12 21z"
        fill={fill}
        stroke="#090811"
        strokeWidth="2.2"
        strokeLinejoin="miter"
      />
      {state !== 'empty' && (
        <path d="M5.8 8.2c.6-1.2 1.8-1.8 3-1.6" stroke={hi} strokeWidth="2" fill="none" />
      )}
      {state === 'cracked' && (
        <path d="M12 7l-2 4 3 3-1.5 4" stroke="#090811" strokeWidth="1.8" fill="none" />
      )}
    </svg>
  );
}

function ShellIcon({ loaded }: { loaded: boolean }) {
  return (
    <svg viewBox="0 0 16 24" className="w-4 h-6 shrink-0" aria-hidden="true">
      <rect
        x="3"
        y="3"
        width="10"
        height="18"
        fill={loaded ? '#b91c1c' : '#1b1829'}
        stroke="#090811"
        strokeWidth="2"
      />
      <rect x="3" y="16" width="10" height="5" fill={loaded ? '#facc15' : '#2d2842'} />
      {loaded && <rect x="5" y="5" width="2" height="9" fill="#fca5a5" />}
    </svg>
  );
}

export const GameHud: React.FC<GameHudProps> = ({
  hud,
  onToggleMute,
  onTogglePause,
  onRestart,
  onToggleScanlines,
  onReloadClick,
}) => {
  if (hud.phase !== 'playing') return null;

  return (
    <div className="fixed inset-0 pointer-events-none z-20 flex flex-col justify-between p-4 md:p-6">
      {/* Top Row: Left Vitality/Score, Center Boss/Banner, Right Zone & Utilities */}
      <div className="flex items-start justify-between gap-4">
        {/* Top-Left: Vitality + Score */}
        <div className="flex flex-col gap-2 bg-[#0d0b18]/85 border-2 border-[#3b3355] px-3.5 py-2.5 snes-bevel">
          <div className="flex items-center gap-2">
            <span className="text-[11px] font-pixel text-[#a69ec4] tracking-wider mr-1">VIDA</span>
            <div className="flex items-center gap-1" aria-label={`Vida ${hud.hp} de ${hud.maxHp}`}>
              {Array.from({ length: hud.maxHp }).map((_, idx) => {
                const state =
                  idx < hud.hp
                    ? hud.hp === 1 && idx === 0
                      ? 'cracked'
                      : 'full'
                    : 'empty';
                return <VitalityIcon key={idx} state={state} />;
              })}
            </div>
          </div>

          <div className="flex items-baseline gap-4 pt-0.5">
            <div>
              <span className="text-[10px] font-pixel text-[#a69ec4] mr-2">PUNTOS</span>
              <span
                data-testid="hud-score"
                className="text-xl font-pixel text-[#facc15] tabular-nums snes-text-shadow"
              >
                {hud.score.toString().padStart(6, '0')}
              </span>
            </div>
            {hud.combo >= 2 && (
              <span className="text-xs font-pixel text-[#4ade80] tabular-nums snes-text-shadow">
                x{Math.min(5, 1 + Math.floor(hud.combo / 4))} RACHA ({hud.combo})
              </span>
            )}
          </div>
        </div>

        {/* Top-Center: Boss Bar OR Encounter Banner */}
        <div className="hidden sm:flex flex-col items-center gap-2 max-w-md w-full pt-1">
          {hud.bossActive && (
            <div className="w-full bg-[#0d0b18]/90 border-2 border-[#7f1d1d] px-3 py-2 snes-bevel">
              <div className="flex items-center justify-between text-[11px] font-pixel text-[#fca5a5] mb-1">
                <span>{hud.bossName}</span>
                <span className="tabular-nums">
                  {hud.bossHp}/{hud.bossMaxHp}
                </span>
              </div>
              <div className="w-full h-3 bg-[#1f0d14] border border-[#090811]">
                <div
                  className="h-full bg-[#dc2626] transition-transform duration-100 origin-left"
                  style={{
                    transform: `scaleX(${Math.max(0, hud.bossHp / Math.max(1, hud.bossMaxHp))})`,
                  }}
                />
              </div>
            </div>
          )}

          {hud.bannerText && (
            <div className="bg-[#180d16]/90 border-2 border-[#b91c1c] px-4 py-1.5 snes-bevel">
              <p className="text-xs md:text-sm font-pixel text-[#fef08a] tracking-wide text-center snes-text-shadow">
                {hud.bannerText}
              </p>
            </div>
          )}
        </div>

        {/* Top-Right: Zone + Square Utility Controls */}
        <div className="flex items-start gap-2.5">
          <div className="hidden md:flex flex-col items-end bg-[#0d0b18]/85 border-2 border-[#3b3355] px-3.5 py-2 snes-bevel">
            <span className="text-[10px] font-pixel text-[#a69ec4] tabular-nums">
              ZONA {hud.zoneIndex + 1}/{hud.totalZones}
            </span>
            <span className="text-xs font-arcade font-bold text-[#f3efe0] whitespace-nowrap">
              {hud.zoneName}
            </span>
          </div>

          <div className="flex items-center gap-1.5 pointer-events-auto">
            <button
              type="button"
              tabIndex={-1}
              onClick={(e) => {
                e.currentTarget.blur();
                onToggleScanlines();
              }}
              aria-label={hud.scanlines ? 'Desactivar líneas CRT' : 'Activar líneas CRT'}
              title="Líneas CRT"
              className="w-10 h-10 flex items-center justify-center bg-[#151226] hover:bg-[#231e3d] border-2 border-[#473d66] text-[#d6d0ec] snes-bevel cursor-pointer transition-colors"
            >
              <svg viewBox="0 0 24 24" className="w-5 h-5" fill="none" stroke="currentColor" strokeWidth="2">
                <rect x="3" y="4" width="18" height="14" />
                <path d="M4 9h16M4 13h16M8 20h8" />
              </svg>
            </button>

            <button
              type="button"
              tabIndex={-1}
              onClick={(e) => {
                e.currentTarget.blur();
                onToggleMute();
              }}
              aria-label={hud.muted ? 'Activar sonido (M)' : 'Silenciar sonido (M)'}
              title="Sonido (M)"
              className="w-10 h-10 flex items-center justify-center bg-[#151226] hover:bg-[#231e3d] border-2 border-[#473d66] text-[#d6d0ec] snes-bevel cursor-pointer transition-colors"
            >
              {hud.muted ? (
                <svg viewBox="0 0 24 24" className="w-5 h-5" fill="none" stroke="currentColor" strokeWidth="2">
                  <path d="M11 5L6 9H3v6h3l5 4V5z" />
                  <path d="M22 9l-6 6M16 9l6 6" />
                </svg>
              ) : (
                <svg viewBox="0 0 24 24" className="w-5 h-5" fill="none" stroke="currentColor" strokeWidth="2">
                  <path d="M11 5L6 9H3v6h3l5 4V5z" />
                  <path d="M15.5 8.5a5 5 0 010 7M18.5 6a8.5 8.5 0 010 12" />
                </svg>
              )}
            </button>

            <button
              type="button"
              tabIndex={-1}
              onClick={(e) => {
                e.currentTarget.blur();
                onTogglePause();
              }}
              aria-label="Pausar juego (P)"
              title="Pausa (P / Esc)"
              className="w-10 h-10 flex items-center justify-center bg-[#151226] hover:bg-[#231e3d] border-2 border-[#473d66] text-[#d6d0ec] snes-bevel cursor-pointer transition-colors"
            >
              <svg viewBox="0 0 24 24" className="w-5 h-5" fill="currentColor">
                <rect x="6" y="5" width="4" height="14" />
                <rect x="14" y="5" width="4" height="14" />
              </svg>
            </button>

            <button
              type="button"
              tabIndex={-1}
              onClick={(e) => {
                e.currentTarget.blur();
                onRestart();
              }}
              aria-label="Reiniciar misión"
              title="Reiniciar"
              className="w-10 h-10 flex items-center justify-center bg-[#151226] hover:bg-[#231e3d] border-2 border-[#473d66] text-[#d6d0ec] snes-bevel cursor-pointer transition-colors"
            >
              <svg viewBox="0 0 24 24" className="w-5 h-5" fill="none" stroke="currentColor" strokeWidth="2">
                <path d="M4 12a8 8 0 102.3-5.6L4 8.7V4" />
              </svg>
            </button>
          </div>
        </div>
      </div>

      {/* Bottom Row: Left subtle control reminder, Right 6-chamber magazine */}
      <div className="flex items-end justify-between gap-4">
        <div className="text-xs font-arcade text-[#c4bddf]/85 snes-text-shadow">
          <span>Clic Izq. Disparar · Clic Der. / R Recargar · P Pausa</span>
        </div>

        <div className="flex items-center gap-3 bg-[#0d0b18]/90 border-2 border-[#3b3355] px-3.5 py-2.5 snes-bevel pointer-events-auto">
          <div className="flex flex-col items-end">
            <span className="text-[10px] font-pixel text-[#facc15] whitespace-nowrap">
              {hud.weaponName} · {hud.weaponModeLabel}
            </span>
            {hud.reloading ? (
              <span className="text-xs font-pixel text-[#facc15]">RECARGANDO...</span>
            ) : hud.ammo === 0 ? (
              <button
                type="button"
                tabIndex={-1}
                onClick={(e) => {
                  e.currentTarget.blur();
                  onReloadClick();
                }}
                className="text-xs font-pixel text-[#ef4444] hover:text-[#fca5a5] cursor-pointer"
              >
                ¡RECARGAR [R]!
              </button>
            ) : (
              <span
                data-testid="hud-ammo"
                className="text-sm font-pixel text-[#f3efe0] tabular-nums"
              >
                {hud.ammo}/{hud.maxAmmo}
              </span>
            )}
          </div>

          {hud.maxAmmo <= 10 ? (
            <div className="flex items-center gap-1">
              {Array.from({ length: hud.maxAmmo }).map((_, i) => (
                <ShellIcon key={i} loaded={i < hud.ammo} />
              ))}
            </div>
          ) : (
            <div className="w-24 h-4 bg-[#181426] border-2 border-[#090811] p-0.5 flex items-center">
              <div
                className="h-full bg-[#facc15] transition-transform duration-75 origin-left w-full"
                style={{
                  transform: `scaleX(${Math.max(0, hud.ammo / Math.max(1, hud.maxAmmo))})`,
                }}
              />
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
