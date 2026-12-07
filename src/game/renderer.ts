import {
  CANVAS_HEIGHT,
  CANVAS_WIDTH,
  Elevator,
  GRID_COLS,
  GRID_ROWS,
  Guard,
  MineCart,
  MoneyBag,
  PickaxePickup,
  Player,
  TILE_SIZE,
  TileType,
  WorldState,
} from './types';

export class ArcadeRenderer {
  private staticCanvas: HTMLCanvasElement;
  private staticCtx: CanvasRenderingContext2D;

  constructor() {
    this.staticCanvas = document.createElement('canvas');
    this.staticCanvas.width = CANVAS_WIDTH;
    this.staticCanvas.height = CANVAS_HEIGHT;
    const ctx = this.staticCanvas.getContext('2d');
    if (!ctx) throw new Error('2D context unavailable');
    this.staticCtx = ctx;
  }

  private buildStaticLayer(world: WorldState): void {
    const ctx = this.staticCtx;
    ctx.clearRect(0, 0, CANVAS_WIDTH, CANVAS_HEIGHT);

    // 1. Night sky for surface rows (0..1)
    const skyGrad = ctx.createLinearGradient(0, 0, 0, TILE_SIZE * 2.2);
    skyGrad.addColorStop(0, '#090D16');
    skyGrad.addColorStop(0.65, '#111827');
    skyGrad.addColorStop(1, '#1E2430');
    ctx.fillStyle = skyGrad;
    ctx.fillRect(0, 0, CANVAS_WIDTH, TILE_SIZE * 2.2);

    // Subtle stars
    for (let i = 0; i < 42; i++) {
      const sx = ((i * 197 + 41) % CANVAS_WIDTH);
      const sy = ((i * 67 + 13) % (TILE_SIZE * 1.75));
      const alpha = 0.25 + ((i * 31) % 10) * 0.055;
      ctx.fillStyle = `rgba(244, 244, 245, ${alpha.toFixed(2)})`;
      ctx.fillRect(sx, sy, i % 5 === 0 ? 2 : 1.3, i % 5 === 0 ? 2 : 1.3);
    }

    // Crescent moon
    const moonX = CANVAS_WIDTH - 92;
    const moonY = 30;
    ctx.fillStyle = '#FEF3C7';
    ctx.beginPath();
    ctx.arc(moonX, moonY, 13, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#0D1320';
    ctx.beginPath();
    ctx.arc(moonX + 5, moonY - 3, 11.5, 0, Math.PI * 2);
    ctx.fill();

    // Distant pine silhouettes on surface horizon
    ctx.fillStyle = '#0F1722';
    for (let x = 10; x < CANVAS_WIDTH; x += 28) {
      const h = 14 + ((x * 13) % 16);
      ctx.beginPath();
      ctx.moveTo(x, TILE_SIZE * 2);
      ctx.lineTo(x + 9, TILE_SIZE * 2 - h);
      ctx.lineTo(x + 18, TILE_SIZE * 2);
      ctx.closePath();
      ctx.fill();
    }

    // 2. Deep cave background wall (geological strata)
    const caveGrad = ctx.createLinearGradient(0, TILE_SIZE * 2, 0, CANVAS_HEIGHT);
    caveGrad.addColorStop(0, '#161311');
    caveGrad.addColorStop(0.5, '#120F0E');
    caveGrad.addColorStop(1, '#0C0A09');
    ctx.fillStyle = caveGrad;
    ctx.fillRect(0, TILE_SIZE * 2, CANVAS_WIDTH, CANVAS_HEIGHT - TILE_SIZE * 2);

    // Subtle stratified cave wall bands & vertical timber props
    for (let r = 2; r < GRID_ROWS; r++) {
      const y = r * TILE_SIZE;
      ctx.fillStyle = r % 2 === 0 ? 'rgba(255,245,230,0.018)' : 'rgba(0,0,0,0.12)';
      ctx.fillRect(0, y, CANVAS_WIDTH, TILE_SIZE);
    }

    for (let r = 2; r < GRID_ROWS; r++) {
      for (let c = 0; c < GRID_COLS; c++) {
        const t = world.tiles[r][c];
        const v = world.tileVariants[r][c];
        const x = c * TILE_SIZE;
        const y = r * TILE_SIZE;

        // Subtle background rock cracks in empty tunnels
        if (t === TileType.EMPTY || t === TileType.RAIL) {
          if (v > 0.65) {
            ctx.fillStyle = 'rgba(255, 255, 255, 0.02)';
            ctx.fillRect(x + 6, y + 10, 14, 4);
            ctx.fillRect(x + 22, y + 26, 10, 3);
          }
          // Decorative background timber post every 5 cols
          if (c % 5 === 2 && r >= 3 && r <= 12) {
            ctx.fillStyle = '#1E1611';
            ctx.fillRect(x + 16, y, 8, TILE_SIZE);
            ctx.fillStyle = '#291D16';
            ctx.fillRect(x + 17, y, 2, TILE_SIZE);
          }
        }

        if (t === TileType.SHAFT) {
          // Elevator guide tracks
          ctx.fillStyle = '#09090B';
          ctx.fillRect(x + 3, y, TILE_SIZE - 6, TILE_SIZE);
          ctx.fillStyle = '#27272A';
          ctx.fillRect(x + 4, y, 3, TILE_SIZE);
          ctx.fillRect(x + TILE_SIZE - 7, y, 3, TILE_SIZE);
          // Center cable groove
          ctx.fillStyle = '#3F3F46';
          ctx.fillRect(x + TILE_SIZE / 2 - 1, y, 2, TILE_SIZE);
        }

        if (t === TileType.ROCK) {
          this.drawRockTile(ctx, x, y, v, r === 2);
        } else if (t === TileType.BRICK) {
          this.drawPlatformTile(ctx, x, y, v, r === 2);
        } else if (t === TileType.CRACKED) {
          this.drawCrackedRockTile(ctx, x, y, v);
        } else if (t === TileType.RAIL) {
          this.drawRailTile(ctx, x, y);
        } else if (t === TileType.LADDER) {
          this.drawLadderTile(ctx, x, y, false);
        } else if (t === TileType.LADDER_TOP) {
          this.drawPlatformTile(ctx, x, y, v, r === 2, true);
          this.drawLadderTile(ctx, x, y, true);
        }
      }
    }

    // Surface grass/earth rim along top of row 2
    for (let c = 0; c < GRID_COLS; c++) {
      const t = world.tiles[2][c];
      if (t === TileType.ROCK || t === TileType.BRICK) {
        const x = c * TILE_SIZE;
        ctx.fillStyle = '#3F352C';
        ctx.fillRect(x, TILE_SIZE * 2, TILE_SIZE, 3);
        ctx.fillStyle = '#57493C';
        ctx.fillRect(x, TILE_SIZE * 2, TILE_SIZE, 1.5);
      }
    }

    // Subtle drop-off signpost next to wheelbarrow
    const bx = world.barrowPos.x;
    const by = world.barrowPos.y;
    ctx.fillStyle = '#5C4033';
    ctx.fillRect(bx - 28, by - 36, 4, 36);
    ctx.fillStyle = '#785640';
    ctx.fillRect(bx - 39, by - 40, 26, 13);
    ctx.strokeStyle = '#3E2B20';
    ctx.lineWidth = 1;
    ctx.strokeRect(bx - 39, by - 40, 26, 13);
    ctx.fillStyle = '#FCD34D';
    ctx.font = 'bold 9px "JetBrains Mono", monospace';
    ctx.textAlign = 'center';
    ctx.fillText('$$$', bx - 26, by - 30.5);

    world.staticDirty = false;
  }

  private drawRockTile(
    ctx: CanvasRenderingContext2D,
    x: number,
    y: number,
    v: number,
    isSurface: boolean
  ): void {
    ctx.fillStyle = isSurface ? '#2E2620' : '#26201C';
    ctx.fillRect(x, y, TILE_SIZE, TILE_SIZE);

    // Layered beveled stone blocks
    ctx.fillStyle = v > 0.5 ? '#352D27' : '#2F2722';
    ctx.fillRect(x + 2, y + 2, 17, 16);
    ctx.fillRect(x + 21, y + 2, 17, 16);
    ctx.fillRect(x + 2, y + 20, 23, 18);
    ctx.fillRect(x + 27, y + 20, 11, 18);

    // Top-left stone highlight
    ctx.fillStyle = 'rgba(255, 240, 220, 0.07)';
    ctx.fillRect(x + 2, y + 2, 17, 2);
    ctx.fillRect(x + 21, y + 2, 17, 2);
    ctx.fillRect(x + 2, y + 20, 23, 2);

    // Bottom shadow crevice
    ctx.fillStyle = 'rgba(0, 0, 0, 0.35)';
    ctx.fillRect(x, y + TILE_SIZE - 2, TILE_SIZE, 2);
    ctx.fillRect(x + TILE_SIZE - 2, y, 2, TILE_SIZE);

    // Occasional tiny gold ore fleck
    if (v > 0.87) {
      ctx.fillStyle = 'rgba(245, 158, 11, 0.55)';
      ctx.fillRect(x + 11, y + 9, 3, 2);
      ctx.fillRect(x + 14, y + 11, 2, 2);
    }
  }

  private drawPlatformTile(
    ctx: CanvasRenderingContext2D,
    x: number,
    y: number,
    v: number,
    isSurface: boolean,
    cutoutForLadder = false
  ): void {
    if (cutoutForLadder) {
      // Side brackets around ladder opening
      ctx.fillStyle = '#4A3728';
      ctx.fillRect(x, y, 7, 11);
      ctx.fillRect(x + TILE_SIZE - 7, y, 7, 11);
      ctx.fillStyle = '#6B4F3A';
      ctx.fillRect(x, y, 7, 3);
      ctx.fillRect(x + TILE_SIZE - 7, y, 7, 3);
      return;
    }

    // Under-rock support body
    ctx.fillStyle = isSurface ? '#302721' : '#251E19';
    ctx.fillRect(x, y + 10, TILE_SIZE, TILE_SIZE - 10);

    // Stone masonry hint below timber deck
    ctx.fillStyle = v > 0.45 ? '#2F2620' : '#2A221D';
    ctx.fillRect(x + 2, y + 12, 17, 12);
    ctx.fillRect(x + 21, y + 12, 17, 12);
    ctx.fillRect(x + 6, y + 26, 26, 11);

    // Heavy wooden beam walkway on top
    ctx.fillStyle = '#5E422E';
    ctx.fillRect(x, y, TILE_SIZE, 10);
    ctx.fillStyle = '#7C593F';
    ctx.fillRect(x, y, TILE_SIZE, 3);
    ctx.fillStyle = '#3B281B';
    ctx.fillRect(x, y + 9, TILE_SIZE, 2);

    // Iron rivets
    ctx.fillStyle = '#27272A';
    ctx.fillRect(x + 5, y + 4, 2, 2);
    ctx.fillRect(x + TILE_SIZE - 7, y + 4, 2, 2);
  }

  private drawCrackedRockTile(
    ctx: CanvasRenderingContext2D,
    x: number,
    y: number,
    v: number
  ): void {
    // Distinct warm sandstone/ochre tone so players immediately spot breakable walls
    ctx.fillStyle = '#4A3928';
    ctx.fillRect(x, y, TILE_SIZE, TILE_SIZE);

    ctx.fillStyle = v > 0.5 ? '#5C4732' : '#55412D';
    ctx.fillRect(x + 2, y + 2, TILE_SIZE - 4, TILE_SIZE - 4);

    // Highlight border
    ctx.strokeStyle = '#8A6B4A';
    ctx.lineWidth = 1.5;
    ctx.strokeRect(x + 2, y + 2, TILE_SIZE - 4, TILE_SIZE - 4);

    // Sharp dark fissure cracks
    ctx.strokeStyle = '#18110C';
    ctx.lineWidth = 2.2;
    ctx.beginPath();
    ctx.moveTo(x + 7, y + 4);
    ctx.lineTo(x + 17, y + 16);
    ctx.lineTo(x + 12, y + 28);
    ctx.lineTo(x + 22, y + 36);
    ctx.moveTo(x + 17, y + 16);
    ctx.lineTo(x + 31, y + 12);
    ctx.moveTo(x + 26, y + 23);
    ctx.lineTo(x + 35, y + 32);
    ctx.stroke();

    // Subtle amber dust glint inside crack
    ctx.fillStyle = 'rgba(251, 191, 36, 0.35)';
    ctx.fillRect(x + 16, y + 15, 3, 3);
    ctx.fillRect(x + 25, y + 22, 2, 2);
  }

  private drawRailTile(
    ctx: CanvasRenderingContext2D,
    x: number,
    y: number
  ): void {
    const railY = y + TILE_SIZE - 4;
    // Wooden sleepers
    ctx.fillStyle = '#3F2D20';
    for (let sx = 4; sx < TILE_SIZE; sx += 10) {
      ctx.fillRect(x + sx, railY + 1, 5, 3);
    }
    // Steel track bar
    ctx.fillStyle = '#71717A';
    ctx.fillRect(x, railY - 1, TILE_SIZE, 2.5);
    ctx.fillStyle = '#D4D4D8';
    ctx.fillRect(x, railY - 1, TILE_SIZE, 1);
  }

  private drawLadderTile(
    ctx: CanvasRenderingContext2D,
    x: number,
    y: number,
    isTop: boolean
  ): void {
    const leftRail = x + 9;
    const rightRail = x + TILE_SIZE - 13;

    // Rung shadow
    ctx.fillStyle = 'rgba(0,0,0,0.4)';
    for (let ry = 5; ry < TILE_SIZE; ry += 10) {
      ctx.fillRect(leftRail + 2, y + ry + 2, rightRail - leftRail, 3);
    }

    // Rungs
    for (let ry = 5; ry < TILE_SIZE; ry += 10) {
      ctx.fillStyle = isTop && ry === 5 ? '#EAB308' : '#C28E58';
      ctx.fillRect(leftRail + 2, y + ry, rightRail - leftRail, 3.2);
      ctx.fillStyle = '#E6B882';
      ctx.fillRect(leftRail + 2, y + ry, rightRail - leftRail, 1);
    }

    // Side rails
    ctx.fillStyle = '#8D5B34';
    ctx.fillRect(leftRail, y, 4, TILE_SIZE);
    ctx.fillRect(rightRail, y, 4, TILE_SIZE);
    ctx.fillStyle = '#B97E4C';
    ctx.fillRect(leftRail, y, 1.4, TILE_SIZE);
    ctx.fillRect(rightRail, y, 1.4, TILE_SIZE);
  }

  public render(
    ctx: CanvasRenderingContext2D,
    world: WorldState,
    crtEnabled: boolean
  ): void {
    if (world.staticDirty) {
      this.buildStaticLayer(world);
    }

    ctx.save();

    // Micro screen-shake on impacts
    if (world.shakeTimer > 0) {
      const mag = world.shakeIntensity * (world.shakeTimer / 0.25);
      const ox = (Math.random() * 2 - 1) * mag;
      const oy = (Math.random() * 2 - 1) * mag;
      ctx.translate(ox, oy);
    }

    // Draw cached cave architecture
    ctx.drawImage(this.staticCanvas, 0, 0);

    // Draw warm flickering mining lanterns
    this.drawLanterns(ctx, world);

    // Draw elevators
    for (const el of world.elevators) {
      this.drawElevator(ctx, el);
    }

    // Draw surface wheelbarrow with stacked banked bags
    this.drawWheelbarrow(ctx, world);

    // Draw pickaxe pickups
    for (const pk of world.pickaxes) {
      if (pk.active) this.drawPickaxePickup(ctx, pk, world.elapsed);
    }

    // Draw money bags on ground/falling
    for (const bag of world.bags) {
      this.drawMoneyBag(ctx, bag.x, bag.y, bag.glintPhase, 1);
    }

    // Draw patrolling police guards + flashlight beams
    for (const g of world.guards) {
      this.drawGuard(ctx, g, world.elapsed);
    }

    // Draw robber (player)
    this.drawPlayer(ctx, world.player, world.elapsed);

    // Draw rolling mine carts
    for (const cart of world.mineCarts) {
      this.drawMineCart(ctx, cart, world.elapsed);
    }

    // Draw particles
    for (const pt of world.particles) {
      const alpha = Math.max(0, pt.life / pt.maxLife);
      ctx.globalAlpha = alpha;
      ctx.fillStyle = pt.color;
      ctx.fillRect(pt.x - pt.size / 2, pt.y - pt.size / 2, pt.size, pt.size);
    }
    ctx.globalAlpha = 1;

    // Draw floating arcade score popups
    ctx.font = '700 13px "JetBrains Mono", monospace';
    ctx.textAlign = 'center';
    for (const ft of world.floatingTexts) {
      const alpha = Math.min(1, (ft.life / ft.maxLife) * 1.4);
      ctx.globalAlpha = alpha;
      ctx.fillStyle = 'rgba(0,0,0,0.85)';
      ctx.fillText(ft.text, ft.x + 1, ft.y + 1);
      ctx.fillStyle = ft.color;
      ctx.fillText(ft.text, ft.x, ft.y);
    }
    ctx.globalAlpha = 1;

    // Damage flash
    if (world.flashTimer > 0) {
      ctx.fillStyle = `rgba(220, 38, 38, ${(world.flashTimer * 0.9).toFixed(2)})`;
      ctx.fillRect(0, 0, CANVAS_WIDTH, CANVAS_HEIGHT);
    }

    ctx.restore();

    // Subtle arcade CRT scanlines & bezel vignette
    if (crtEnabled) {
      ctx.fillStyle = 'rgba(0, 0, 0, 0.14)';
      for (let y = 0; y < CANVAS_HEIGHT; y += 3) {
        ctx.fillRect(0, y, CANVAS_WIDTH, 1);
      }
      const vig = ctx.createRadialGradient(
        CANVAS_WIDTH / 2,
        CANVAS_HEIGHT / 2,
        CANVAS_WIDTH * 0.36,
        CANVAS_WIDTH / 2,
        CANVAS_HEIGHT / 2,
        CANVAS_WIDTH * 0.62
      );
      vig.addColorStop(0, 'rgba(0,0,0,0)');
      vig.addColorStop(1, 'rgba(0,0,0,0.34)');
      ctx.fillStyle = vig;
      ctx.fillRect(0, 0, CANVAS_WIDTH, CANVAS_HEIGHT);
    }
  }

  private drawLanterns(ctx: CanvasRenderingContext2D, world: WorldState): void {
    for (const l of world.lanterns) {
      const lx = (l.col + 0.5) * TILE_SIZE;
      const ly = l.row * TILE_SIZE + 14;
      const flick =
        0.92 +
        Math.sin(world.elapsed * 7.5 + l.flickerOffset) * 0.05 +
        Math.sin(world.elapsed * 19 + l.flickerOffset * 2) * 0.03;

      const rad = 74 * flick;
      const glow = ctx.createRadialGradient(lx, ly, 2, lx, ly, rad);
      glow.addColorStop(0, 'rgba(251, 191, 36, 0.24)');
      glow.addColorStop(0.45, 'rgba(217, 119, 6, 0.08)');
      glow.addColorStop(1, 'rgba(217, 119, 6, 0)');
      ctx.fillStyle = glow;
      ctx.beginPath();
      ctx.arc(lx, ly, rad, 0, Math.PI * 2);
      ctx.fill();

      // Iron bracket & lantern housing
      ctx.fillStyle = '#3F3F46';
      ctx.fillRect(lx - 1, ly - 9, 2, 5);
      ctx.fillRect(lx - 4, ly - 5, 8, 2);
      ctx.fillRect(lx - 4, ly + 3, 8, 2);
      ctx.fillStyle = '#FDE68A';
      ctx.fillRect(lx - 3, ly - 3, 6, 6);
    }
  }

  private drawElevator(ctx: CanvasRenderingContext2D, el: Elevator): void {
    const x = el.col * TILE_SIZE;
    const cx = x + TILE_SIZE / 2;

    // Suspension cable from top of shaft
    ctx.strokeStyle = '#71717A';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(cx, el.minY - 6);
    ctx.lineTo(cx, el.y);
    ctx.stroke();

    // Platform beam
    ctx.fillStyle = '#3F3F46';
    ctx.fillRect(x + 2, el.y, TILE_SIZE - 4, 9);
    ctx.fillStyle = '#A1A1AA';
    ctx.fillRect(x + 2, el.y, TILE_SIZE - 4, 2.5);
    ctx.fillStyle = '#F59E0B';
    ctx.fillRect(x + 6, el.y + 4, 6, 3);
    ctx.fillRect(x + TILE_SIZE - 12, el.y + 4, 6, 3);
  }

  private drawWheelbarrow(ctx: CanvasRenderingContext2D, world: WorldState): void {
    const x = world.barrowPos.x;
    const y = world.barrowPos.y;

    // Pulsing drop beacon when player is carrying a bag!
    if (world.player.carrying === 'BAG') {
      const pulse = 0.5 + 0.5 * Math.sin(world.elapsed * 7);
      const bounce = Math.sin(world.elapsed * 6) * 3;
      ctx.fillStyle = `rgba(251, 191, 36, ${(0.18 + pulse * 0.14).toFixed(2)})`;
      ctx.beginPath();
      ctx.ellipse(x, y - 4, 28, 8, 0, 0, Math.PI * 2);
      ctx.fill();

      // Down arrow indicator
      ctx.fillStyle = '#FCD34D';
      ctx.beginPath();
      ctx.moveTo(x, y - 40 + bounce);
      ctx.lineTo(x - 6, y - 49 + bounce);
      ctx.lineTo(x + 6, y - 49 + bounce);
      ctx.closePath();
      ctx.fill();
    }

    // Stacked banked gold bags peeking out of barrow
    const visibleBags = Math.min(world.bagsBanked, 8);
    for (let i = 0; i < visibleBags; i++) {
      const row = Math.floor(i / 3);
      const col = i % 3;
      const bx = x - 8 + col * 8 + (row % 2 === 1 ? 3 : 0);
      const by = y - 16 - row * 7;
      ctx.fillStyle = '#D97706';
      ctx.beginPath();
      ctx.arc(bx, by, 5.5, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#FBBF24';
      ctx.beginPath();
      ctx.arc(bx - 1, by - 1, 3.5, 0, Math.PI * 2);
      ctx.fill();
    }

    // Wooden handles
    ctx.strokeStyle = '#92400E';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(x - 20, y - 14);
    ctx.lineTo(x + 15, y - 9);
    ctx.stroke();

    // Leg support
    ctx.strokeStyle = '#52525B';
    ctx.lineWidth = 2.5;
    ctx.beginPath();
    ctx.moveTo(x - 10, y - 10);
    ctx.lineTo(x - 12, y);
    ctx.stroke();

    // Steel hopper bucket
    ctx.fillStyle = '#52525B';
    ctx.beginPath();
    ctx.moveTo(x - 14, y - 18);
    ctx.lineTo(x + 16, y - 20);
    ctx.lineTo(x + 12, y - 8);
    ctx.lineTo(x - 10, y - 8);
    ctx.closePath();
    ctx.fill();
    ctx.strokeStyle = '#A1A1AA';
    ctx.lineWidth = 1.5;
    ctx.stroke();

    // Front wheel
    ctx.fillStyle = '#27272A';
    ctx.beginPath();
    ctx.arc(x + 16, y - 6, 6, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = '#A1A1AA';
    ctx.lineWidth = 1.5;
    ctx.stroke();
    ctx.fillStyle = '#D4D4D8';
    ctx.fillRect(x + 15, y - 7, 2, 2);
  }

  private drawMoneyBag(
    ctx: CanvasRenderingContext2D,
    x: number,
    y: number,
    glintPhase: number,
    scale: number
  ): void {
    ctx.save();
    ctx.translate(x, y);
    ctx.scale(scale, scale);

    // Ground shadow
    ctx.fillStyle = 'rgba(0,0,0,0.42)';
    ctx.beginPath();
    ctx.ellipse(0, -1, 10, 3, 0, 0, Math.PI * 2);
    ctx.fill();

    // Plump sack body
    ctx.fillStyle = '#B45309';
    ctx.beginPath();
    ctx.ellipse(0, -9, 10.5, 9, 0, 0, Math.PI * 2);
    ctx.fill();

    ctx.fillStyle = '#F59E0B';
    ctx.beginPath();
    ctx.ellipse(-1, -10, 8.8, 7.6, 0, 0, Math.PI * 2);
    ctx.fill();

    // Gathered neck ruffle
    ctx.fillStyle = '#FBBF24';
    ctx.beginPath();
    ctx.moveTo(-4, -17);
    ctx.lineTo(-6, -22);
    ctx.lineTo(0, -20);
    ctx.lineTo(6, -22);
    ctx.lineTo(4, -17);
    ctx.closePath();
    ctx.fill();

    // Red cord tie
    ctx.fillStyle = '#DC2626';
    ctx.fillRect(-4.5, -18, 9, 2.5);

    // Classic '$' emblem
    ctx.fillStyle = '#451A03';
    ctx.font = 'bold 11px "JetBrains Mono", monospace';
    ctx.textAlign = 'center';
    ctx.fillText('$', -0.5, -5.5);

    // Traveling sparkle glint
    const sparkle = Math.sin(glintPhase);
    if (sparkle > 0.72) {
      const s = (sparkle - 0.72) * 14;
      ctx.fillStyle = '#FEF9C3';
      ctx.fillRect(4 - s / 2, -14, s, 1.6);
      ctx.fillRect(4 - 0.8, -14 - s / 2 + 0.8, 1.6, s);
    }

    ctx.restore();
  }

  private drawPickaxePickup(
    ctx: CanvasRenderingContext2D,
    pk: PickaxePickup,
    elapsed: number
  ): void {
    const bob = Math.sin(elapsed * 4.5 + pk.id) * 2.5;
    ctx.save();
    ctx.translate(pk.x, pk.y - 14 + bob);
    ctx.rotate(-0.55);

    // Wooden handle
    ctx.fillStyle = '#A16207';
    ctx.fillRect(-2, -10, 4, 22);
    ctx.fillStyle = '#CA8A04';
    ctx.fillRect(-1.5, -10, 1.5, 22);

    // Curved steel head
    ctx.strokeStyle = '#E4E4E7';
    ctx.lineWidth = 4;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(-12, -5);
    ctx.quadraticCurveTo(0, -13, 12, -5);
    ctx.stroke();

    ctx.restore();
  }

  private drawPlayer(
    ctx: CanvasRenderingContext2D,
    p: Player,
    elapsed: number
  ): void {
    // Blink briefly during post-respawn invulnerability
    if (p.invulnTimer > 0 && p.deadTimer <= 0 && Math.floor(elapsed * 14) % 2 === 0) {
      return;
    }

    ctx.save();
    ctx.translate(p.x, p.y);

    if (p.deadTimer > 0) {
      ctx.translate(0, -15);
      ctx.rotate((1.25 - p.deadTimer) * 9);
      ctx.translate(0, 15);
    }

    const walk = Math.abs(p.vx) > 8 && p.onGround ? Math.sin(p.animTime) : 0;
    const climb = p.onLadder ? Math.sin(p.animTime) : 0;

    // Ground shadow
    if (p.onGround && p.deadTimer <= 0) {
      ctx.fillStyle = 'rgba(0,0,0,0.4)';
      ctx.beginPath();
      ctx.ellipse(0, 0, 10, 3, 0, 0, Math.PI * 2);
      ctx.fill();
    }

    // Legs & boots
    const leftLegY = p.onLadder ? climb * 3 : Math.max(0, -walk * 3);
    const rightLegY = p.onLadder ? -climb * 3 : Math.max(0, walk * 3);
    const leftLegX = p.onLadder ? -4 : -4 + walk * 4;
    const rightLegX = p.onLadder ? 4 : 4 - walk * 4;

    ctx.fillStyle = '#18181B';
    ctx.fillRect(leftLegX - 2.5, -11 - leftLegY, 5, 8);
    ctx.fillRect(rightLegX - 2.5, -11 - rightLegY, 5, 8);
    ctx.fillStyle = '#78350F';
    ctx.fillRect(leftLegX - 3, -3.5 - leftLegY, 6, 3.5);
    ctx.fillRect(rightLegX - 3, -3.5 - rightLegY, 6, 3.5);

    // Classic striped burglar torso
    ctx.fillStyle = '#F4F4F5';
    ctx.fillRect(-7.5, -22, 15, 12);
    ctx.fillStyle = '#18181B';
    ctx.fillRect(-7.5, -20, 15, 2.6);
    ctx.fillRect(-7.5, -15, 15, 2.6);

    // Head
    ctx.fillStyle = '#FDBA74';
    ctx.beginPath();
    ctx.arc(0, -26.5, 6.2, 0, Math.PI * 2);
    ctx.fill();

    // Black domino bandit mask
    if (!p.onLadder) {
      ctx.fillStyle = '#09090B';
      ctx.fillRect(-5.8, -28.5, 11.6, 3.4);
      // Expressive white eye dots facing direction
      ctx.fillStyle = '#FAFAFA';
      const ex = p.facing * 2;
      ctx.fillRect(ex - 2.2, -27.5, 1.6, 1.6);
      ctx.fillRect(ex + 1.2, -27.5, 1.6, 1.6);
    }

    // Knit beanie cap
    ctx.fillStyle = '#27272A';
    ctx.beginPath();
    ctx.arc(0, -29, 6.4, Math.PI, 0);
    ctx.fill();
    ctx.fillStyle = '#18181B';
    ctx.fillRect(-6.6, -29.5, 13.2, 2.2);

    // Arms
    ctx.strokeStyle = '#F4F4F5';
    ctx.lineWidth = 3;
    ctx.lineCap = 'round';
    if (p.onLadder) {
      ctx.beginPath();
      ctx.moveTo(-7, -19);
      ctx.lineTo(-9, -25 - climb * 4);
      ctx.moveTo(7, -19);
      ctx.lineTo(9, -25 + climb * 4);
      ctx.stroke();
    } else {
      ctx.beginPath();
      ctx.moveTo(-6, -18);
      ctx.lineTo(-9 - walk * 3, -12);
      ctx.moveTo(6, -18);
      ctx.lineTo(9 + walk * 3, -12);
      ctx.stroke();
    }

    // Carried Money Bag slung over back/shoulder
    if (p.carrying === 'BAG') {
      const bx = p.onLadder ? 0 : -p.facing * 9;
      const by = p.onLadder ? -14 : -13;
      this.drawMoneyBag(ctx, bx, by, elapsed * 4, 0.72);
    }

    // Carried Pickaxe (with swing animation!)
    if (p.carrying === 'PICKAXE') {
      ctx.save();
      ctx.translate(p.facing * 7, -17);
      const swingProg = p.swingTimer > 0 ? 1 - p.swingTimer / 0.26 : 0;
      const angle =
        p.swingTimer > 0
          ? p.facing * (-1.1 + Math.sin(swingProg * Math.PI) * 2.15)
          : p.facing * 0.35;
      ctx.rotate(angle);
      ctx.fillStyle = '#A16207';
      ctx.fillRect(-1.5, -14, 3, 18);
      ctx.strokeStyle = '#F4F4F5';
      ctx.lineWidth = 3.2;
      ctx.beginPath();
      ctx.moveTo(-9, -11);
      ctx.quadraticCurveTo(0, -17, 9, -11);
      ctx.stroke();
      ctx.restore();
    }

    ctx.restore();
  }

  private drawGuard(
    ctx: CanvasRenderingContext2D,
    g: Guard,
    elapsed: number
  ): void {
    ctx.save();
    ctx.translate(g.x, g.y);

    // Volumetric flashlight beam when patrolling or chasing (not on ladder / stunned)
    if (g.state !== 'STUNNED' && !g.onLadder) {
      const beamLen = g.state === 'CHASE' ? 140 : 105;
      const grad = ctx.createLinearGradient(0, -18, g.facing * beamLen, -18);
      if (g.state === 'CHASE') {
        grad.addColorStop(0, 'rgba(248, 113, 113, 0.24)');
        grad.addColorStop(1, 'rgba(248, 113, 113, 0)');
      } else {
        grad.addColorStop(0, 'rgba(254, 249, 195, 0.17)');
        grad.addColorStop(1, 'rgba(254, 249, 195, 0)');
      }
      ctx.fillStyle = grad;
      ctx.beginPath();
      ctx.moveTo(g.facing * 6, -18);
      ctx.lineTo(g.facing * beamLen, -34);
      ctx.lineTo(g.facing * beamLen, -1);
      ctx.closePath();
      ctx.fill();
    }

    const walk = !g.onLadder && g.state !== 'STUNNED' ? Math.sin(g.animTime) : 0;
    const climb = g.onLadder ? Math.sin(g.animTime) : 0;

    // Shadow
    ctx.fillStyle = 'rgba(0,0,0,0.42)';
    ctx.beginPath();
    ctx.ellipse(0, 0, 10, 3, 0, 0, Math.PI * 2);
    ctx.fill();

    if (g.state === 'STUNNED') {
      // Slumped sitting guard
      ctx.fillStyle = '#1E3A8A';
      ctx.fillRect(-10, -8, 20, 7);
      ctx.fillStyle = '#1D4ED8';
      ctx.fillRect(-7.5, -18, 15, 11);
      ctx.fillStyle = '#FDBA74';
      ctx.beginPath();
      ctx.arc(0, -22, 6, 0, Math.PI * 2);
      ctx.fill();
      // Tilted police cap
      ctx.save();
      ctx.translate(2, -26);
      ctx.rotate(0.35);
      ctx.fillStyle = '#1E3A8A';
      ctx.fillRect(-7, -3, 14, 4);
      ctx.fillStyle = '#09090B';
      ctx.fillRect(-5, 0.5, 12, 1.5);
      ctx.restore();

      // Orbiting dizzy stars
      for (let i = 0; i < 3; i++) {
        const a = elapsed * 5.2 + (i * Math.PI * 2) / 3;
        const sx = Math.cos(a) * 11;
        const sy = -33 + Math.sin(a) * 3.5;
        ctx.fillStyle = '#FDE047';
        ctx.beginPath();
        ctx.arc(sx, sy, 2.3, 0, Math.PI * 2);
        ctx.fill();
      }

      // Subtle wake-up progress bar when close to recovering
      if (g.stunTimer < 1.5) {
        const pct = g.stunTimer / 1.5;
        ctx.fillStyle = 'rgba(0,0,0,0.6)';
        ctx.fillRect(-10, -40, 20, 3);
        ctx.fillStyle = '#F59E0B';
        ctx.fillRect(-10, -40, 20 * pct, 3);
      }

      ctx.restore();
      return;
    }

    // Legs
    const leftY = g.onLadder ? climb * 3 : Math.max(0, -walk * 3);
    const rightY = g.onLadder ? -climb * 3 : Math.max(0, walk * 3);
    const leftX = g.onLadder ? -4 : -4 + walk * 3.5;
    const rightX = g.onLadder ? 4 : 4 - walk * 3.5;
    ctx.fillStyle = '#172554';
    ctx.fillRect(leftX - 2.5, -11 - leftY, 5, 8);
    ctx.fillRect(rightX - 2.5, -11 - rightY, 5, 8);
    ctx.fillStyle = '#09090B';
    ctx.fillRect(leftX - 3, -3.5 - leftY, 6, 3.5);
    ctx.fillRect(rightX - 3, -3.5 - rightY, 6, 3.5);

    // Police coat torso
    ctx.fillStyle = g.state === 'CHASE' ? '#2563EB' : '#1E40AF';
    ctx.fillRect(-8, -23, 16, 13);
    // Belt & brass buckle
    ctx.fillStyle = '#09090B';
    ctx.fillRect(-8, -13, 16, 2.5);
    ctx.fillStyle = '#FBBF24';
    ctx.fillRect(-2, -13, 4, 2.5);
    // Brass badge
    ctx.fillStyle = '#FDE047';
    ctx.fillRect(g.facing * 2.5 - 1.2, -20.5, 2.6, 2.6);

    // Head
    ctx.fillStyle = '#FDBA74';
    ctx.beginPath();
    ctx.arc(0, -27, 6, 0, Math.PI * 2);
    ctx.fill();

    // Mustache & eyes
    if (!g.onLadder) {
      ctx.fillStyle = '#09090B';
      ctx.fillRect(g.facing * 2.2 - 1, -28.2, 1.8, 1.8);
      ctx.fillStyle = '#451A03';
      ctx.fillRect(g.facing * 2 - 2.5, -25.2, 5, 1.6);
    }

    // Classic peaked officer cap
    ctx.fillStyle = '#1E3A8A';
    ctx.fillRect(-7.5, -34, 15, 4.5);
    ctx.fillStyle = '#09090B';
    ctx.fillRect(g.facing === 1 ? -6 : -9, -30, 15, 2);
    // Silver cap star
    ctx.fillStyle = '#E4E4E7';
    ctx.fillRect(g.facing * 2 - 1, -33, 2, 2);

    // Flashlight / Baton
    if (!g.onLadder) {
      ctx.fillStyle = '#3F3F46';
      ctx.fillRect(g.facing === 1 ? 5 : -10, -19, 5, 2.6);
      ctx.fillStyle = '#FEF08A';
      ctx.fillRect(g.facing === 1 ? 9.5 : -10.5, -19, 1.5, 2.6);
    }

    // '!' alert sign when player spotted
    if (g.alertTimer > 0) {
      ctx.fillStyle = '#EF4444';
      ctx.beginPath();
      ctx.arc(0, -43, 7, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#FFFFFF';
      ctx.font = 'bold 10px "JetBrains Mono", monospace';
      ctx.textAlign = 'center';
      ctx.fillText('!', 0, -39.5);
    }

    ctx.restore();
  }

  private drawMineCart(
    ctx: CanvasRenderingContext2D,
    cart: MineCart,
    elapsed: number
  ): void {
    const y = (cart.row + 1) * TILE_SIZE - 4;
    ctx.save();
    ctx.translate(cart.x, y);

    // Warning light when about to depart
    if (cart.waitTimer > 0 && cart.waitTimer < 0.8) {
      const blink = Math.floor(elapsed * 12) % 2 === 0;
      if (blink) {
        ctx.fillStyle = 'rgba(239, 68, 68, 0.35)';
        ctx.beginPath();
        ctx.arc(cart.dir * 16, -14, 12, 0, Math.PI * 2);
        ctx.fill();
      }
    }

    // Iron tub
    ctx.fillStyle = '#3F3F46';
    ctx.beginPath();
    ctx.moveTo(-18, -22);
    ctx.lineTo(18, -22);
    ctx.lineTo(14, -6);
    ctx.lineTo(-14, -6);
    ctx.closePath();
    ctx.fill();
    ctx.strokeStyle = '#A1A1AA';
    ctx.lineWidth = 1.6;
    ctx.stroke();

    // Coal/ore heap inside
    ctx.fillStyle = '#27272A';
    ctx.beginPath();
    ctx.arc(-6, -22, 6, Math.PI, 0);
    ctx.arc(4, -22, 7, Math.PI, 0);
    ctx.fill();
    ctx.fillStyle = '#F59E0B';
    ctx.fillRect(2, -26, 3, 2);

    // Front red/amber bumper lamp
    ctx.fillStyle = cart.waitTimer > 0 ? '#EF4444' : '#FBBF24';
    ctx.fillRect(cart.dir * 16 - 2, -16, 4, 4);

    // Spoked steel wheels
    for (const wx of [-9, 9]) {
      ctx.save();
      ctx.translate(wx, -4);
      ctx.rotate(cart.wheelAngle);
      ctx.fillStyle = '#18181B';
      ctx.beginPath();
      ctx.arc(0, 0, 5.5, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = '#D4D4D8';
      ctx.lineWidth = 1.5;
      ctx.stroke();
      ctx.beginPath();
      ctx.moveTo(-4, 0);
      ctx.lineTo(4, 0);
      ctx.moveTo(0, -4);
      ctx.lineTo(0, 4);
      ctx.stroke();
      ctx.restore();
    }

    ctx.restore();
  }
}
