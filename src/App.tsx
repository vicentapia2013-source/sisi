import { useCallback, useEffect, useRef, useState } from 'react';
import { GameHud } from './components/GameHud';
import { StatusModal } from './components/StatusModal';
import { TitleOverlay } from './components/TitleOverlay';
import { MAX_HP, WEAPONS } from './game/engineMath';
import { TOTAL_ZONES } from './game/levels';
import { RailGameEngine } from './game/railEngine';
import type { HudSnapshot } from './game/types';

const INITIAL_HUD: HudSnapshot = {
  phase: 'title',
  outcome: 'none',
  hp: MAX_HP,
  maxHp: MAX_HP,
  ammo: WEAPONS.pistol.magSize,
  maxAmmo: WEAPONS.pistol.magSize,
  weapon: 'pistol',
  weaponName: WEAPONS.pistol.name,
  weaponModeLabel: WEAPONS.pistol.modeLabel,
  reloading: false,
  reloadProgress: 1,
  score: 0,
  bestScore: 0,
  combo: 0,
  kills: 0,
  headshots: 0,
  shotsFired: 0,
  shotsHit: 0,
  zoneIndex: 0,
  totalZones: TOTAL_ZONES,
  zoneName: 'Portón del Cementerio',
  bossHp: 0,
  bossMaxHp: 68,
  bossActive: false,
  bossName: 'EMPERATRIZ ALADA',
  dangerLevel: 0,
  bannerText: '',
  muted: false,
  scanlines: true,
  elapsedSeconds: 0,
};

export default function App() {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const engineRef = useRef<RailGameEngine | null>(null);
  const [hud, setHud] = useState<HudSnapshot>(INITIAL_HUD);
  const phaseRef = useRef(hud.phase);
  phaseRef.current = hud.phase;

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;

    const engine = new RailGameEngine(canvas, (snapshot) => {
      setHud(snapshot);
    });
    engineRef.current = engine;
    engine.startLoop();

    const params = new URLSearchParams(window.location.search);
    if (params.get('boss') === '1') {
      engine.startRooftopBossMode();
    } else if (params.get('autostart') === '1') {
      engine.startNewGame();
    }

    const onKeyDown = (e: KeyboardEvent) => {
      const code = e.code;
      const phase = phaseRef.current;

      if (phase === 'title' && (code === 'Enter' || code === 'Space')) {
        e.preventDefault();
        engine.startNewGame();
        return;
      }

      if (code === 'KeyP' || code === 'Escape') {
        if (phase === 'playing' || phase === 'paused') {
          e.preventDefault();
          engine.togglePause();
        }
        return;
      }

      if (code === 'KeyM') {
        e.preventDefault();
        engine.toggleMute();
        return;
      }

      if (phase === 'playing' && (code === 'KeyR' || code === 'Space')) {
        e.preventDefault();
        engine.triggerReload();
      }
    };

    const onBlur = () => {
      engine.clearTransientInputs();
    };

    const onWindowMouseUp = (e: MouseEvent) => {
      engine.handlePointerUp(e.button);
    };

    window.addEventListener('keydown', onKeyDown);
    window.addEventListener('blur', onBlur);
    window.addEventListener('mouseup', onWindowMouseUp);

    return () => {
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('blur', onBlur);
      window.removeEventListener('mouseup', onWindowMouseUp);
      engine.destroy();
      engineRef.current = null;
    };
  }, []);

  const handleStart = useCallback(() => {
    if (document.activeElement instanceof HTMLElement) {
      document.activeElement.blur();
    }
    engineRef.current?.startNewGame();
    canvasRef.current?.focus();
  }, []);

  const handleTogglePause = useCallback(() => {
    engineRef.current?.togglePause();
  }, []);

  const handleToggleMute = useCallback(() => {
    engineRef.current?.toggleMute();
  }, []);

  const handleToggleScanlines = useCallback(() => {
    engineRef.current?.toggleScanlines();
  }, []);

  const handleReturnTitle = useCallback(() => {
    engineRef.current?.returnToTitle();
  }, []);

  const handleReload = useCallback(() => {
    engineRef.current?.triggerReload();
  }, []);

  return (
    <main className="relative w-screen h-screen overflow-hidden bg-[#090811] flex items-center justify-center">
      {/* Isolated Canvas Mount */}
      <div className="relative w-full h-full flex items-center justify-center">
        <canvas
          ref={canvasRef}
          data-testid="game-canvas"
          tabIndex={0}
          onMouseMove={(e) => engineRef.current?.handlePointerMove(e.clientX, e.clientY)}
          onMouseDown={(e) => {
            e.preventDefault();
            engineRef.current?.handlePointerDown(e.clientX, e.clientY, e.button);
          }}
          onMouseUp={(e) => engineRef.current?.handlePointerUp(e.button)}
          onContextMenu={(e) => e.preventDefault()}
          style={{
            width: 'min(100vw, calc(100vh * 16 / 9))',
            height: 'min(100vh, calc(100vw * 9 / 16))',
          }}
          className={`block pixelated-canvas outline-none ${
            hud.phase === 'playing' ? 'cursor-none' : 'cursor-default'
          }`}
        />

        {/* Subtle optional SNES CRT scanlines */}
        {hud.scanlines && (
          <div
            aria-hidden="true"
            className="fixed inset-0 pointer-events-none snes-scanlines z-10"
          />
        )}
      </div>

      {/* Title Screen */}
      {hud.phase === 'title' && (
        <TitleOverlay bestScore={hud.bestScore} onStart={handleStart} />
      )}

      {/* Active Playing Perimeter HUD */}
      <GameHud
        hud={hud}
        onToggleMute={handleToggleMute}
        onTogglePause={handleTogglePause}
        onRestart={handleStart}
        onToggleScanlines={handleToggleScanlines}
        onReloadClick={handleReload}
      />

      {/* Pause / Victory / Game Over Modal */}
      <StatusModal
        hud={hud}
        onResume={handleTogglePause}
        onRestart={handleStart}
        onReturnTitle={handleReturnTitle}
      />
    </main>
  );
}
