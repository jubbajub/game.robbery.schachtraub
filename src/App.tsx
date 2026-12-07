/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  ArrowDown,
  ArrowLeft,
  ArrowRight,
  ArrowUp,
  Hammer,
  Heart,
  Monitor,
  Pause,
  Play,
  RotateCcw,
  Volume2,
  VolumeX,
} from 'lucide-react';
import { arcadeAudio } from './game/audio';
import { buildLevelWorld, getHudSnapshot, stepWorld } from './game/engine';
import { LEVEL_DEFINITIONS } from './game/levels';
import { ArcadeRenderer } from './game/renderer';
import {
  CANVAS_HEIGHT,
  CANVAS_WIDTH,
  HudSnapshot,
  InputState,
  WorldState,
} from './game/types';

function formatScore(n: number): string {
  return String(Math.max(0, Math.floor(n))).padStart(6, '0');
}

export default function App() {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const rendererRef = useRef<ArcadeRenderer | null>(null);
  const worldRef = useRef<WorldState | null>(null);
  const inputRef = useRef<InputState>({
    left: false,
    right: false,
    up: false,
    down: false,
    actionJustPressed: false,
  });
  const crtRef = useRef<boolean>(true);
  const prevHighScoreRef = useRef<number>(0);

  const [selectedStartLevel, setSelectedStartLevel] = useState<number>(0);
  const [crtEnabled, setCrtEnabled] = useState<boolean>(true);
  const [muted, setMuted] = useState<boolean>(false);
  const [isNewRecord, setIsNewRecord] = useState<boolean>(false);
  const [hud, setHud] = useState<HudSnapshot>(() => {
    const initial = buildLevelWorld(0, undefined, 'TITLE_MENU');
    worldRef.current = initial;
    prevHighScoreRef.current = initial.highScore;
    return getHudSnapshot(initial);
  });

  useEffect(() => {
    crtRef.current = crtEnabled;
  }, [crtEnabled]);

  const clearInputs = useCallback(() => {
    inputRef.current.left = false;
    inputRef.current.right = false;
    inputRef.current.up = false;
    inputRef.current.down = false;
    inputRef.current.actionJustPressed = false;
  }, []);

  const syncHud = useCallback(() => {
    if (!worldRef.current) return;
    setHud(getHudSnapshot(worldRef.current));
  }, []);

  const startNewGame = useCallback(
    (startIdx = selectedStartLevel) => {
      arcadeAudio.unlock();
      arcadeAudio.startGame();
      clearInputs();
      const prevHigh = worldRef.current?.highScore ?? 0;
      prevHighScoreRef.current = prevHigh;
      setIsNewRecord(false);
      worldRef.current = buildLevelWorld(
        startIdx,
        { score: 0, highScore: prevHigh, lives: 3, stunsCount: 0 },
        'PLAYING'
      );
      syncHud();
    },
    [clearInputs, selectedStartLevel, syncHud]
  );

  const startNextLevel = useCallback(() => {
    const w = worldRef.current;
    if (!w) return;
    arcadeAudio.unlock();
    arcadeAudio.startGame();
    clearInputs();
    worldRef.current = buildLevelWorld(
      w.levelIndex + 1,
      {
        score: w.score,
        highScore: w.highScore,
        lives: Math.min(5, w.lives + (w.levelIndex % 3 === 2 ? 1 : 0)),
        stunsCount: w.stunsCount,
      },
      'PLAYING'
    );
    syncHud();
  }, [clearInputs, syncHud]);

  const togglePause = useCallback(() => {
    const w = worldRef.current;
    if (!w) return;
    if (w.phase === 'PLAYING') {
      w.phase = 'PAUSED';
      clearInputs();
      syncHud();
    } else if (w.phase === 'PAUSED') {
      w.phase = 'PLAYING';
      syncHud();
    }
  }, [clearInputs, syncHud]);

  const toggleMute = useCallback(() => {
    arcadeAudio.unlock();
    const next = !muted;
    arcadeAudio.setMuted(next);
    setMuted(next);
  }, [muted]);

  const handleSelectStartLevel = useCallback(
    (idx: number) => {
      setSelectedStartLevel(idx);
      const prevHigh = worldRef.current?.highScore ?? 0;
      worldRef.current = buildLevelWorld(
        idx,
        { score: 0, highScore: prevHigh, lives: 3, stunsCount: 0 },
        'TITLE_MENU'
      );
      syncHud();
    },
    [syncHud]
  );

  // Main 60 FPS game loop
  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    if (!rendererRef.current) {
      rendererRef.current = new ArcadeRenderer();
    }

    let rafId = 0;
    let lastTime = performance.now();
    let hudAccum = 0;
    let lastPhase = worldRef.current?.phase ?? 'TITLE_MENU';

    const frame = (now: number) => {
      const dt = (now - lastTime) / 1000;
      lastTime = now;

      const world = worldRef.current;
      if (world) {
        stepWorld(world, inputRef.current, dt);
        rendererRef.current?.render(ctx, world, crtRef.current);

        hudAccum += dt;
        if (hudAccum >= 0.08 || world.phase !== lastPhase) {
          hudAccum = 0;
          if (world.phase === 'GAME_OVER' && lastPhase !== 'GAME_OVER') {
            setIsNewRecord(
              world.score > 0 && world.score > prevHighScoreRef.current
            );
          }
          lastPhase = world.phase;
          setHud(getHudSnapshot(world));
        }
      }

      rafId = requestAnimationFrame(frame);
    };

    rafId = requestAnimationFrame(frame);
    return () => cancelAnimationFrame(rafId);
  }, []);

  // Keyboard bindings
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const code = e.code;
      if (
        code === 'ArrowUp' ||
        code === 'ArrowDown' ||
        code === 'ArrowLeft' ||
        code === 'ArrowRight' ||
        code === 'Space'
      ) {
        e.preventDefault();
      }

      const w = worldRef.current;
      if (!w) return;

      if (code === 'KeyP' || code === 'Escape') {
        if (w.phase === 'PLAYING' || w.phase === 'PAUSED') {
          togglePause();
        }
        return;
      }

      if (code === 'Enter') {
        if (w.phase === 'TITLE_MENU' || w.phase === 'GAME_OVER') {
          startNewGame();
          return;
        }
        if (w.phase === 'LEVEL_CLEAR') {
          startNextLevel();
          return;
        }
        if (w.phase === 'PAUSED') {
          togglePause();
          return;
        }
      }

      if (code === 'KeyM') {
        toggleMute();
        return;
      }

      if (w.phase !== 'PLAYING') return;
      arcadeAudio.unlock();

      if (code === 'ArrowLeft' || code === 'KeyA') inputRef.current.left = true;
      if (code === 'ArrowRight' || code === 'KeyD') inputRef.current.right = true;
      if (code === 'ArrowUp' || code === 'KeyW') inputRef.current.up = true;
      if (code === 'ArrowDown' || code === 'KeyS') inputRef.current.down = true;
      if ((code === 'Space' || code === 'KeyE') && !e.repeat) {
        inputRef.current.actionJustPressed = true;
      }
    };

    const onKeyUp = (e: KeyboardEvent) => {
      const code = e.code;
      if (code === 'ArrowLeft' || code === 'KeyA') inputRef.current.left = false;
      if (code === 'ArrowRight' || code === 'KeyD') inputRef.current.right = false;
      if (code === 'ArrowUp' || code === 'KeyW') inputRef.current.up = false;
      if (code === 'ArrowDown' || code === 'KeyS') inputRef.current.down = false;
    };

    const onBlur = () => {
      clearInputs();
    };

    window.addEventListener('keydown', onKeyDown);
    window.addEventListener('keyup', onKeyUp);
    window.addEventListener('blur', onBlur);
    return () => {
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('keyup', onKeyUp);
      window.removeEventListener('blur', onBlur);
    };
  }, [clearInputs, startNewGame, startNextLevel, toggleMute, togglePause]);

  // Helper for pointer-safe directional touch buttons
  const bindDirButton = (dir: 'left' | 'right' | 'up' | 'down') => ({
    onPointerDown: (e: React.PointerEvent<HTMLButtonElement>) => {
      e.preventDefault();
      arcadeAudio.unlock();
      e.currentTarget.setPointerCapture(e.pointerId);
      inputRef.current[dir] = true;
    },
    onPointerUp: (e: React.PointerEvent<HTMLButtonElement>) => {
      e.preventDefault();
      inputRef.current[dir] = false;
    },
    onPointerCancel: () => {
      inputRef.current[dir] = false;
    },
    onLostPointerCapture: () => {
      inputRef.current[dir] = false;
    },
  });

  const handleActionTouch = (e: React.PointerEvent<HTMLButtonElement>) => {
    e.preventDefault();
    arcadeAudio.unlock();
    inputRef.current.actionJustPressed = true;
  };

  const actionLabel =
    hud.carrying === 'BAG'
      ? 'Abwerfen'
      : hud.carrying === 'PICKAXE'
        ? `Schlagen (${hud.pickaxeUses})`
        : 'Aktion';

  return (
    <div className="min-h-dvh w-full bg-[#0A0A0A] text-zinc-100 flex flex-col items-center justify-between px-3 py-3 sm:px-6 sm:py-4">
      {/* Main Cabinet Column */}
      <div className="w-full max-w-[1040px] flex flex-col gap-2.5 sm:gap-3 my-auto">
        {/* Top Bar / Arcade HUD */}
        <header className="w-full flex items-center justify-between gap-4 border-b border-zinc-800 pb-2.5">
          {/* Brand Wordmark */}
          <div className="flex items-baseline gap-2.5 shrink-0">
            <h1 className="text-lg sm:text-xl font-bold tracking-tight text-zinc-100 whitespace-nowrap">
              Schacht<span className="font-serif italic font-semibold text-amber-400">raub</span>
            </h1>
            <span className="hidden md:inline text-xs text-zinc-500 whitespace-nowrap">
              {hud.levelName}
            </span>
          </div>

          {/* Primary Numeric Score Strip (unboxed, tabular-nums) */}
          <div className="flex items-center gap-3 sm:gap-6 text-xs sm:text-sm font-mono tabular-nums overflow-x-auto">
            <div className="flex items-baseline gap-1.5 whitespace-nowrap shrink-0">
              <span className="font-sans text-xs text-zinc-500">Punkte</span>
              <span className="font-bold text-zinc-100">{formatScore(hud.score)}</span>
            </div>
            <span className="text-zinc-800 hidden sm:inline" aria-hidden="true">·</span>
            <div className="hidden sm:flex items-baseline gap-1.5 whitespace-nowrap shrink-0">
              <span className="font-sans text-xs text-zinc-500">Rekord</span>
              <span className="font-semibold text-amber-400">{formatScore(hud.highScore)}</span>
            </div>
            <span className="text-zinc-800" aria-hidden="true">·</span>
            <div className="flex items-baseline gap-1.5 whitespace-nowrap shrink-0">
              <span className="font-sans text-xs text-zinc-500">Säcke</span>
              <span className="font-bold text-amber-300">
                {hud.bagsBanked}/{hud.bagsTotal}
              </span>
            </div>
            <span className="text-zinc-800 hidden md:inline" aria-hidden="true">·</span>
            <div className="hidden md:flex items-baseline gap-1.5 whitespace-nowrap shrink-0">
              <span className="font-sans text-xs text-zinc-500">Bonus</span>
              <span className="text-zinc-300">{hud.timeBonus}</span>
            </div>
            <span className="text-zinc-800" aria-hidden="true">·</span>
            <div
              className="flex items-center gap-1 whitespace-nowrap shrink-0"
              aria-label={`Leben: ${hud.lives}`}
            >
              {Array.from({ length: Math.max(0, hud.lives) }).map((_, i) => (
                <Heart
                  key={i}
                  className="w-3.5 h-3.5 sm:w-4 sm:h-4 fill-red-500 text-red-500"
                />
              ))}
              {hud.lives === 0 && (
                <span className="text-zinc-600 text-xs">0</span>
              )}
            </div>
          </div>

          {/* Utility Icon Controls (min 40-44px hit targets) */}
          <div className="flex items-center gap-1 shrink-0">
            <button
              type="button"
              onClick={togglePause}
              disabled={hud.phase !== 'PLAYING' && hud.phase !== 'PAUSED'}
              aria-label={hud.phase === 'PAUSED' ? 'Fortsetzen' : 'Pause'}
              title="Pause (P)"
              className="h-10 w-10 sm:h-9 sm:w-9 flex items-center justify-center rounded-md text-zinc-400 hover:text-zinc-100 hover:bg-zinc-900 disabled:opacity-30 disabled:pointer-events-none transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-400"
            >
              {hud.phase === 'PAUSED' ? (
                <Play className="w-4 h-4" />
              ) : (
                <Pause className="w-4 h-4" />
              )}
            </button>
            <button
              type="button"
              onClick={toggleMute}
              aria-label={muted ? 'Ton aktivieren' : 'Ton stumm schalten'}
              title="Ton (M)"
              className="h-10 w-10 sm:h-9 sm:w-9 flex items-center justify-center rounded-md text-zinc-400 hover:text-zinc-100 hover:bg-zinc-900 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-400"
            >
              {muted ? (
                <VolumeX className="w-4 h-4 text-zinc-500" />
              ) : (
                <Volume2 className="w-4 h-4" />
              )}
            </button>
            <button
              type="button"
              onClick={() => setCrtEnabled((v) => !v)}
              aria-label="CRT-Raster umschalten"
              title="CRT-Raster"
              className={`hidden sm:flex h-9 w-9 items-center justify-center rounded-md transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-400 ${
                crtEnabled
                  ? 'text-amber-400 hover:bg-zinc-900'
                  : 'text-zinc-500 hover:text-zinc-200 hover:bg-zinc-900'
              }`}
            >
              <Monitor className="w-4 h-4" />
            </button>
            {hud.phase !== 'TITLE_MENU' && (
              <button
                type="button"
                onClick={() => startNewGame(0)}
                aria-label="Spiel neu starten"
                title="Neu starten"
                className="h-10 w-10 sm:h-9 sm:w-9 flex items-center justify-center rounded-md text-zinc-400 hover:text-zinc-100 hover:bg-zinc-900 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-400"
              >
                <RotateCcw className="w-4 h-4" />
              </button>
            )}
          </div>
        </header>

        {/* Arcade Screen Viewport */}
        <main className="relative w-full aspect-[880/560] max-h-[68dvh] sm:max-h-[76dvh] mx-auto bg-zinc-950 border border-zinc-800 rounded-lg overflow-hidden shadow-2xl shadow-black/80">
          <canvas
            ref={canvasRef}
            width={CANVAS_WIDTH}
            height={CANVAS_HEIGHT}
            className="w-full h-full block object-contain select-none"
          />

          {/* Compact active-carry readout inside bottom-left corner during play (only when carrying) */}
          {hud.phase === 'PLAYING' && hud.carrying !== 'NONE' && (
            <div className="pointer-events-none absolute bottom-2 left-3 text-[11px] sm:text-xs font-mono text-amber-300 bg-black/70 px-2 py-0.5 rounded border border-zinc-800/80">
              {hud.carrying === 'BAG'
                ? 'Trägt Geldsack · Zur Schubkarre (↑) oder Leertaste zum Abwerfen'
                : `Spitzhacke (${hud.pickaxeUses}x) · Leertaste zum Graben / Betäuben`}
            </div>
          )}

          {/* TITLE MENU OVERLAY */}
          {hud.phase === 'TITLE_MENU' && (
            <div className="absolute inset-0 bg-[#0A0A0A]/82 backdrop-blur-[2px] flex flex-col items-center justify-center p-4 sm:p-8 text-center">
              <p className="text-xs sm:text-sm text-amber-400/90 font-serif italic mb-1">
                Arcade-Remake · 1982
              </p>
              <h2 className="text-3xl sm:text-5xl font-bold tracking-tight text-zinc-50 mb-2 sm:mb-3">
                Schacht<span className="font-serif italic font-semibold text-amber-400">raub</span>
              </h2>
              <p className="max-w-md text-xs sm:text-sm text-zinc-300 leading-relaxed mb-5 sm:mb-6">
                Steige über Leitern und Aufzüge in die Goldmine, bringe alle Geldsäcke zur{' '}
                <span className="text-amber-300 font-medium">Schubkarre</span> an der Oberfläche und
                weiche den Taschenlampen der Polizei aus.
              </p>

              {/* Level Selector Segmented Control */}
              <div
                className="flex items-center gap-1 p-1 bg-zinc-900 border border-zinc-800 rounded-lg mb-5 sm:mb-6"
                role="group"
                aria-label="Start-Schacht wählen"
              >
                {LEVEL_DEFINITIONS.map((lvl, idx) => (
                  <button
                    key={lvl.name}
                    type="button"
                    onClick={() => handleSelectStartLevel(idx)}
                    className={`px-3 sm:px-4 py-2 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 min-h-[36px] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-400 ${
                      selectedStartLevel === idx
                        ? 'bg-zinc-100 text-zinc-950'
                        : 'text-zinc-400 hover:text-zinc-100'
                    }`}
                  >
                    Schacht {idx + 1}
                  </button>
                ))}
              </div>

              <button
                type="button"
                onClick={() => startNewGame(selectedStartLevel)}
                className="px-8 py-3 min-h-[48px] bg-amber-500 hover:bg-amber-400 active:scale-[0.98] text-zinc-950 font-semibold text-sm sm:text-base rounded-md transition-all whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-300 focus-visible:ring-offset-2 focus-visible:ring-offset-zinc-950 cursor-pointer"
              >
                Spiel starten
              </button>

              <div className="mt-5 sm:mt-6 flex flex-wrap items-center justify-center gap-x-3 gap-y-1 text-[11px] sm:text-xs text-zinc-400">
                <span>Leertaste: Sack abwerfen (K.O. von oben)</span>
                <span className="text-zinc-700" aria-hidden="true">·</span>
                <span>Spitzhacke: Rissige Felsen &amp; Wachen treffen</span>
              </div>
            </div>
          )}

          {/* PAUSED OVERLAY */}
          {hud.phase === 'PAUSED' && (
            <div className="absolute inset-0 bg-[#0A0A0A]/80 backdrop-blur-[2px] flex flex-col items-center justify-center p-6 text-center">
              <h2 className="text-2xl sm:text-4xl font-bold tracking-tight text-zinc-50 mb-1">
                <span className="font-serif italic text-amber-400">Pausiert</span>
              </h2>
              <p className="text-xs sm:text-sm text-zinc-400 mb-6">
                Schacht {hud.levelIndex} · {hud.levelName}
              </p>
              <div className="flex items-center gap-3">
                <button
                  type="button"
                  onClick={togglePause}
                  className="px-6 py-2.5 min-h-[44px] bg-amber-500 hover:bg-amber-400 text-zinc-950 font-semibold text-sm rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                >
                  Fortsetzen
                </button>
                <button
                  type="button"
                  onClick={() => startNewGame(0)}
                  className="px-5 py-2.5 min-h-[44px] bg-zinc-900 hover:bg-zinc-800 border border-zinc-700 text-zinc-200 font-medium text-sm rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                >
                  Neu starten
                </button>
              </div>
            </div>
          )}

          {/* LEVEL CLEAR OVERLAY */}
          {hud.phase === 'LEVEL_CLEAR' && (
            <div className="absolute inset-0 bg-[#0A0A0A]/82 backdrop-blur-[2px] flex flex-col items-center justify-center p-6 text-center">
              <p className="text-xs sm:text-sm font-serif italic text-amber-400 mb-1">
                Schacht {hud.levelIndex} geräumt
              </p>
              <h2 className="text-2xl sm:text-4xl font-bold tracking-tight text-zinc-50 mb-4">
                Beute gesichert
              </h2>
              <div className="flex items-center gap-5 text-xs sm:text-sm font-mono tabular-nums text-zinc-300 mb-6 border-y border-zinc-800 py-3 px-5">
                <div>
                  <div className="font-sans text-[11px] text-zinc-500">Zeitbonus</div>
                  <div className="text-amber-400 font-bold">+{hud.lastLevelBonus}</div>
                </div>
                <span className="text-zinc-800" aria-hidden="true">|</span>
                <div>
                  <div className="font-sans text-[11px] text-zinc-500">Gesamt</div>
                  <div className="text-zinc-100 font-bold">{formatScore(hud.score)}</div>
                </div>
                <span className="text-zinc-800" aria-hidden="true">|</span>
                <div>
                  <div className="font-sans text-[11px] text-zinc-500">K.O.-Treffer</div>
                  <div className="text-zinc-100 font-bold">{hud.stunsCount}</div>
                </div>
              </div>
              <button
                type="button"
                onClick={startNextLevel}
                className="px-7 py-3 min-h-[46px] bg-amber-500 hover:bg-amber-400 text-zinc-950 font-semibold text-sm sm:text-base rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer"
              >
                Nächster Schacht
              </button>
            </div>
          )}

          {/* GAME OVER OVERLAY */}
          {hud.phase === 'GAME_OVER' && (
            <div className="absolute inset-0 bg-[#0A0A0A]/86 backdrop-blur-[2px] flex flex-col items-center justify-center p-6 text-center">
              <p className="text-xs sm:text-sm font-serif italic text-red-400 mb-1">
                {isNewRecord ? 'Neuer Rekord aufgestellt' : 'Verhaftet'}
              </p>
              <h2 className="text-3xl sm:text-4xl font-bold tracking-tight text-zinc-50 mb-4">
                Game Over
              </h2>
              <div className="flex items-center gap-5 text-xs sm:text-sm font-mono tabular-nums text-zinc-300 mb-6 border-y border-zinc-800 py-3 px-5">
                <div>
                  <div className="font-sans text-[11px] text-zinc-500">Punkte</div>
                  <div className="text-zinc-100 font-bold">{formatScore(hud.score)}</div>
                </div>
                <span className="text-zinc-800" aria-hidden="true">|</span>
                <div>
                  <div className="font-sans text-[11px] text-zinc-500">Rekord</div>
                  <div className="text-amber-400 font-bold">{formatScore(hud.highScore)}</div>
                </div>
                <span className="text-zinc-800" aria-hidden="true">|</span>
                <div>
                  <div className="font-sans text-[11px] text-zinc-500">Schacht</div>
                  <div className="text-zinc-100 font-bold">{hud.levelIndex}</div>
                </div>
              </div>
              <button
                type="button"
                onClick={() => startNewGame(0)}
                className="px-7 py-3 min-h-[46px] bg-amber-500 hover:bg-amber-400 text-zinc-950 font-semibold text-sm sm:text-base rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer"
              >
                Nochmal spielen
              </button>
            </div>
          )}
        </main>

        {/* Desktop Subtle Key Legend */}
        <footer className="hidden lg:flex items-center justify-between text-xs text-zinc-500 pt-0.5">
          <div className="flex items-center gap-2.5">
            <span>
              <span className="font-mono text-zinc-300">WASD</span> /{' '}
              <span className="font-mono text-zinc-300">Pfeiltasten</span> Bewegen &amp; Klettern
            </span>
            <span className="text-zinc-800" aria-hidden="true">·</span>
            <span>
              <span className="font-mono text-zinc-300">Leertaste</span> /{' '}
              <span className="font-mono text-zinc-300">E</span> Abwerfen &amp; Spitzhacke
            </span>
            <span className="text-zinc-800" aria-hidden="true">·</span>
            <span>
              <span className="font-mono text-zinc-300">P</span> Pause
            </span>
          </div>
          <div className="font-mono tabular-nums text-zinc-500">
            Schacht {hud.levelIndex} · Runde {hud.loopCount}
            {hud.comboCount > 1 ? ` · Serie x${hud.comboCount}` : ''}
          </div>
        </footer>

        {/* Mobile-First Touch Arcade Controls (targets >= 52px) */}
        <section
          aria-label="Touch-Steuerung"
          className="lg:hidden flex items-center justify-between gap-4 pt-2 pb-1 px-1 select-none touch-none"
        >
          {/* Cross D-Pad */}
          <div className="grid grid-cols-3 grid-rows-3 gap-1.5 w-[168px] h-[168px] shrink-0">
            <div />
            <button
              type="button"
              aria-label="Nach oben klettern"
              {...bindDirButton('up')}
              className="flex items-center justify-center rounded-lg bg-zinc-900 border border-zinc-800 active:bg-zinc-700 text-zinc-100 touch-none"
            >
              <ArrowUp className="w-6 h-6" />
            </button>
            <div />
            <button
              type="button"
              aria-label="Nach links laufen"
              {...bindDirButton('left')}
              className="flex items-center justify-center rounded-lg bg-zinc-900 border border-zinc-800 active:bg-zinc-700 text-zinc-100 touch-none"
            >
              <ArrowLeft className="w-6 h-6" />
            </button>
            <div className="rounded-md bg-zinc-950 border border-zinc-900" />
            <button
              type="button"
              aria-label="Nach rechts laufen"
              {...bindDirButton('right')}
              className="flex items-center justify-center rounded-lg bg-zinc-900 border border-zinc-800 active:bg-zinc-700 text-zinc-100 touch-none"
            >
              <ArrowRight className="w-6 h-6" />
            </button>
            <div />
            <button
              type="button"
              aria-label="Nach unten klettern"
              {...bindDirButton('down')}
              className="flex items-center justify-center rounded-lg bg-zinc-900 border border-zinc-800 active:bg-zinc-700 text-zinc-100 touch-none"
            >
              <ArrowDown className="w-6 h-6" />
            </button>
            <div />
          </div>

          {/* Right Arcade Action Button */}
          <div className="flex flex-col items-end gap-2">
            <div className="text-[11px] font-mono tabular-nums text-zinc-500">
              Rekord {formatScore(hud.highScore)}
            </div>
            <button
              type="button"
              onPointerDown={handleActionTouch}
              className={`w-24 h-24 rounded-full border-2 flex flex-col items-center justify-center gap-1 font-semibold text-xs transition-transform active:scale-95 touch-none ${
                hud.carrying !== 'NONE'
                  ? 'bg-amber-500 border-amber-300 text-zinc-950'
                  : 'bg-zinc-900 border-zinc-700 text-zinc-200'
              }`}
            >
              <Hammer className="w-6 h-6" />
              <span className="whitespace-nowrap">{actionLabel}</span>
            </button>
          </div>
        </section>
      </div>
    </div>
  );
}
