# Projekt-Protokoll & Implementierungen

## [2026-12-06] Initiales 2D-Arcade-Remake („Schachtraub“)
- **Anfrage:** Erstellung eines 2D-Spiels als Remake eines klassischen Automaten-Spiels (*Bagman*, 1982): Räuber klettert über Leitern in einem Höhlensystem, sammelt Geldsäcke, Polizisten patrouillieren.
- **Architektur & Umsetzung:**
  - **Core-Loop & State-Machine (`src/game/types.ts`, `src/game/engine.ts`):** Saubere Trennung von Logik und Darstellung (`TITLE_MENU`, `PLAYING`, `PAUSED`, `LEVEL_CLEAR`, `GAME_OVER`). Physik mit tolerantem Leiter-Snapping, Sack-Tragegewicht, Sack-Abwurf (inkl. K.O.-Treffer von oben), Spitzhacke (rissige Felswände durchbrechen, Wachen betäuben, Werkzeugtausch ohne Soft-Lock), beweglichen Aufzügen und Grubenloren.
  - **Gegner-KI (`src/game/engine.ts`):** 3-stufige Polizei-KI (`PATROL`, `CHASE`, `STUNNED`) mit Taschenlampen-Sichtlinienprüfung und BFS-Pfadfindung über Gänge und Leitern auf dem 22×14-Raster.
  - **Level-Design (`src/game/levels.ts`):** 3 validierte Höhlen-Schächte (*Der Hauptstollen*, *Die Loren-Galerie*, *Der Tresorschacht*) mit Endlos-Arcade-Loop und steigender Geschwindigkeit.
  - **Rendering (`src/game/renderer.ts`):** 2D-Canvas-Renderer mit Offscreen-Caching für statisches Gestein/Leitern/Schienen (Neuaufbau nur bei Fels-Durchbruch), flackernden Grubenlampen, animierten Sprites, Partikeln, Score-Popups und optionalem CRT-Scanline-Filter.
  - **Audio (`src/game/audio.ts`):** Prozedurale Web-Audio-API-Synthese ohne externe Asset-Abhängigkeiten (Schritte, Pfeife, K.O., Felsbruch, Fanfare, Stummschaltung).
  - **UI & Mobile-First (`src/App.tsx`, `src/index.css`):** Dark Mode (`#0A0A0A`), `border-zinc-800`, `Inter` + *`Playfair Display`* (kursiv) + `JetBrains Mono` (`tabular-nums`), unboxed HUD, Highscore-Persistenz via `localStorage`, Multi-Touch-fähiges D-Pad + Aktionsbutton (Touch-Targets ≥ 52px) unterhalb von `lg`.

## [2026-12-07] Vercel Build-Fix (`ERESOLVE` bei `esbuild`)
- **Anfrage:** Behebung des `npm install`-Fehlers auf Vercel (`esbuild@^0.25.0` kollidiert mit `peerOptional esbuild@^0.27.0 || ^0.28.0` von `vite@8.4.1`).
- **Umsetzung:**
  - Ungenutzte direkte `devDependency` `esbuild: "^0.25.0"` aus `package.json` entfernt, sodass `vite` und `tsx` ohne Peer-Dependency-Konflikt auflösen. Kein `--legacy-peer-deps`-Workaround nötig.

