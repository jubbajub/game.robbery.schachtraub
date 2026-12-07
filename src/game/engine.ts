import { arcadeAudio } from './audio';
import { LEVEL_DEFINITIONS } from './levels';
import {
  CANVAS_HEIGHT,
  CANVAS_WIDTH,
  Direction,
  Elevator,
  GRID_COLS,
  GRID_ROWS,
  Guard,
  HudSnapshot,
  InputState,
  Lantern,
  MineCart,
  MoneyBag,
  PickaxePickup,
  TILE_SIZE,
  TileType,
  WorldState,
} from './types';

const HIGH_SCORE_KEY = 'schachtraub_highscore_v1';

const PLAYER_SPEED = 148;
const PLAYER_BAG_SPEED = 114;
const PLAYER_CLIMB_SPEED = 116;
const PLAYER_BAG_CLIMB_SPEED = 88;
const GRAVITY = 560;
const MAX_FALL_SPEED = 360;
const PLAYER_HALF_W = 11;
const PLAYER_H = 30;
const PICKAXE_MAX_USES = 6;
const GUARD_BASE_SPEED = 88;
const GUARD_CHASE_SPEED = 108;
const GUARD_CLIMB_SPEED = 72;
const GUARD_STUN_DURATION = 4.6;

export function loadHighScore(): number {
  try {
    const raw = localStorage.getItem(HIGH_SCORE_KEY);
    const val = raw ? parseInt(raw, 10) : 0;
    return Number.isFinite(val) && val > 0 ? val : 0;
  } catch {
    return 0;
  }
}

export function saveHighScore(score: number): void {
  try {
    localStorage.setItem(HIGH_SCORE_KEY, String(Math.floor(score)));
  } catch {
    // Ignore storage quota / privacy errors
  }
}

export function getTile(world: WorldState, col: number, row: number): TileType {
  if (col < 0 || col >= GRID_COLS) return TileType.ROCK;
  if (row < 0) return TileType.SURFACE;
  if (row >= GRID_ROWS) return TileType.ROCK;
  return world.tiles[row][col];
}

export function isSolidBlock(t: TileType): boolean {
  return t === TileType.ROCK || t === TileType.BRICK || t === TileType.CRACKED;
}

export function isStandableTop(t: TileType): boolean {
  return (
    t === TileType.ROCK ||
    t === TileType.BRICK ||
    t === TileType.CRACKED ||
    t === TileType.LADDER_TOP
  );
}

export function isLadderTile(t: TileType): boolean {
  return t === TileType.LADDER || t === TileType.LADDER_TOP;
}

function hash2D(c: number, r: number, seed: number): number {
  const n = Math.sin(c * 127.1 + r * 311.7 + seed * 74.7) * 43758.5453123;
  return n - Math.floor(n);
}

export function buildLevelWorld(
  levelIndex: number,
  prev?: Pick<WorldState, 'score' | 'highScore' | 'lives' | 'stunsCount'>,
  phase: WorldState['phase'] = 'PLAYING'
): WorldState {
  const def = LEVEL_DEFINITIONS[levelIndex % LEVEL_DEFINITIONS.length];
  const loopCount = Math.floor(levelIndex / LEVEL_DEFINITIONS.length);
  const loopSpeedBoost = 1 + loopCount * 0.14;

  const tiles: TileType[][] = [];
  const tileVariants: number[][] = [];
  const guards: Guard[] = [];
  const bags: MoneyBag[] = [];
  const pickaxes: PickaxePickup[] = [];

  let playerSpawn = { x: 6.5 * TILE_SIZE, y: 2 * TILE_SIZE };
  let barrowPos = { x: 2.5 * TILE_SIZE, y: 2 * TILE_SIZE };
  let nextGuardId = 1;
  let nextBagId = 1;
  let nextPickId = 1;

  for (let r = 0; r < GRID_ROWS; r++) {
    const rowTiles: TileType[] = [];
    const rowVars: number[] = [];
    const line = def.grid[r];
    for (let c = 0; c < GRID_COLS; c++) {
      const ch = line[c];
      rowVars.push(hash2D(c, r, levelIndex + 1));
      switch (ch) {
        case '#':
          rowTiles.push(TileType.ROCK);
          break;
        case '=':
          rowTiles.push(TileType.BRICK);
          break;
        case 'H':
          rowTiles.push(TileType.LADDER);
          break;
        case 'L':
          rowTiles.push(TileType.LADDER_TOP);
          break;
        case 'C':
          rowTiles.push(TileType.CRACKED);
          break;
        case 'R':
          rowTiles.push(TileType.RAIL);
          break;
        case 'S':
          rowTiles.push(TileType.SHAFT);
          break;
        case '~':
          rowTiles.push(TileType.SURFACE);
          break;
        case 'B':
          rowTiles.push(TileType.BARROW_ZONE);
          barrowPos = { x: (c + 0.5) * TILE_SIZE, y: (r + 1) * TILE_SIZE };
          break;
        case 'P':
          rowTiles.push(TileType.SURFACE);
          playerSpawn = { x: (c + 0.5) * TILE_SIZE, y: (r + 1) * TILE_SIZE };
          break;
        case 'G':
          rowTiles.push(TileType.EMPTY);
          guards.push({
            id: nextGuardId++,
            x: (c + 0.5) * TILE_SIZE,
            y: (r + 1) * TILE_SIZE,
            vx: 0,
            vy: 0,
            facing: nextGuardId % 2 === 0 ? 1 : -1,
            onGround: true,
            onLadder: false,
            state: 'PATROL',
            stunTimer: 0,
            alertTimer: 0,
            chaseMemory: 0,
            decisionTimer: 0.2 * nextGuardId,
            targetDir: nextGuardId % 2 === 0 ? 'RIGHT' : 'LEFT',
            animTime: nextGuardId * 0.7,
            spawnX: (c + 0.5) * TILE_SIZE,
            spawnY: (r + 1) * TILE_SIZE,
            speedMult: loopSpeedBoost * (0.94 + (nextGuardId % 3) * 0.06),
          });
          break;
        case '$': {
          // If placed in a rail row, keep rail visual underneath
          const hasRailNeighbor =
            (c > 0 && line[c - 1] === 'R') ||
            (c < GRID_COLS - 1 && line[c + 1] === 'R');
          rowTiles.push(hasRailNeighbor ? TileType.RAIL : TileType.EMPTY);
          bags.push({
            id: nextBagId++,
            x: (c + 0.5) * TILE_SIZE,
            y: (r + 1) * TILE_SIZE,
            vy: 0,
            value: 500 + loopCount * 150,
            state: 'GROUND',
            glintPhase: nextBagId * 1.3,
            droppedByPlayer: false,
          });
          break;
        }
        case 'T':
          rowTiles.push(TileType.EMPTY);
          pickaxes.push({
            id: nextPickId++,
            x: (c + 0.5) * TILE_SIZE,
            y: (r + 1) * TILE_SIZE,
            vy: 0,
            active: true,
            respawnTimer: 0,
            usesLeft: PICKAXE_MAX_USES,
          });
          break;
        default:
          rowTiles.push(TileType.EMPTY);
          break;
      }
    }
    tiles.push(rowTiles);
    tileVariants.push(rowVars);
  }

  const elevators: Elevator[] = def.elevators.map((e, idx) => ({
    id: idx + 1,
    col: e.col,
    y: (e.minRow + (idx % 2 === 0 ? 3 : 6)) * TILE_SIZE,
    minY: e.minRow * TILE_SIZE,
    maxY: e.maxRow * TILE_SIZE,
    speed: e.speed * (1 + loopCount * 0.08),
    dir: idx % 2 === 0 ? 1 : -1,
    pauseTimer: 0,
  }));

  const mineCarts: MineCart[] = def.mineCarts.map((m, idx) => ({
    id: idx + 1,
    row: m.row,
    x: (m.minCol + 0.5) * TILE_SIZE,
    minX: (m.minCol + 0.5) * TILE_SIZE,
    maxX: (m.maxCol + 0.5) * TILE_SIZE,
    speed: m.speed * (1 + loopCount * 0.1),
    dir: 1,
    waitTimer: m.waitTime,
    wheelAngle: 0,
  }));

  const lanterns: Lantern[] = def.lanterns.map((l, idx) => ({
    col: l.col,
    row: l.row,
    flickerOffset: idx * 2.17,
  }));

  const highScore = prev?.highScore ?? loadHighScore();

  return {
    phase,
    score: prev?.score ?? 0,
    highScore,
    lives: prev?.lives ?? 3,
    levelIndex,
    tiles,
    tileVariants,
    player: {
      x: playerSpawn.x,
      y: playerSpawn.y,
      vx: 0,
      vy: 0,
      facing: 1,
      onGround: true,
      onLadder: false,
      carrying: 'NONE',
      carriedBagValue: 0,
      swingTimer: 0,
      invulnTimer: 1.5,
      deadTimer: 0,
      animTime: 0,
      stepAccum: 0,
      coyoteTimer: 0,
    },
    playerSpawn,
    barrowPos,
    guards,
    bags,
    pickaxes,
    elevators,
    mineCarts,
    lanterns,
    particles: [],
    floatingTexts: [],
    bagsBanked: 0,
    bagsTotal: bags.length,
    timeBonus: def.timeBonus,
    comboCount: 0,
    comboTimer: 0,
    stunsCount: prev?.stunsCount ?? 0,
    lastLevelBonus: 0,
    shakeTimer: 0,
    shakeIntensity: 0,
    flashTimer: 0,
    elapsed: 0,
    pickaxeUses: 0,
    staticDirty: true,
  };
}

export function getHudSnapshot(world: WorldState): HudSnapshot {
  const def = LEVEL_DEFINITIONS[world.levelIndex % LEVEL_DEFINITIONS.length];
  return {
    phase: world.phase,
    score: Math.floor(world.score),
    highScore: Math.floor(world.highScore),
    lives: world.lives,
    levelIndex: world.levelIndex + 1,
    loopCount: Math.floor(world.levelIndex / LEVEL_DEFINITIONS.length) + 1,
    levelName: def.name,
    bagsBanked: world.bagsBanked,
    bagsTotal: world.bagsTotal,
    carrying: world.player.carrying,
    pickaxeUses: world.pickaxeUses,
    timeBonus: Math.floor(world.timeBonus),
    comboCount: world.comboCount,
    stunsCount: world.stunsCount,
    lastLevelBonus: Math.floor(world.lastLevelBonus),
  };
}

function addScore(world: WorldState, amount: number): void {
  world.score += amount;
  if (world.score > world.highScore) {
    world.highScore = world.score;
    saveHighScore(world.highScore);
  }
}

function spawnParticles(
  world: WorldState,
  x: number,
  y: number,
  color: string,
  count: number,
  speedMin: number,
  speedMax: number,
  gravity = 240,
  sizeMin = 2,
  sizeMax = 4.5
): void {
  for (let i = 0; i < count; i++) {
    const angle = Math.random() * Math.PI * 2;
    const spd = speedMin + Math.random() * (speedMax - speedMin);
    const maxLife = 0.28 + Math.random() * 0.35;
    world.particles.push({
      x,
      y,
      vx: Math.cos(angle) * spd,
      vy: Math.sin(angle) * spd - 40,
      size: sizeMin + Math.random() * (sizeMax - sizeMin),
      color,
      life: maxLife,
      maxLife,
      gravity,
    });
  }
}

function spawnFloatingText(
  world: WorldState,
  x: number,
  y: number,
  text: string,
  color: string
): void {
  world.floatingTexts.push({
    x,
    y,
    text,
    color,
    life: 1.05,
    maxLife: 1.05,
  });
}

function triggerShake(world: WorldState, duration: number, intensity: number): void {
  world.shakeTimer = Math.max(world.shakeTimer, duration);
  world.shakeIntensity = Math.max(world.shakeIntensity, intensity);
}

function findSupportingElevator(
  world: WorldState,
  x: number,
  y: number,
  prevY: number
): Elevator | null {
  for (const el of world.elevators) {
    const left = el.col * TILE_SIZE + 2;
    const right = (el.col + 1) * TILE_SIZE - 2;
    if (x >= left && x <= right) {
      if (prevY <= el.y + 8 && y >= el.y - 6) {
        return el;
      }
    }
  }
  return null;
}

function resolveHorizontal(
  world: WorldState,
  x: number,
  y: number,
  dx: number,
  halfW: number,
  height: number
): { x: number; hitWall: boolean } {
  if (dx === 0) return { x, hitWall: false };
  let nx = x + dx;
  let hitWall = false;

  const topRow = Math.floor((y - height + 4) / TILE_SIZE);
  const botRow = Math.floor((y - 4) / TILE_SIZE);

  if (dx > 0) {
    const rightCol = Math.floor((nx + halfW) / TILE_SIZE);
    for (let r = topRow; r <= botRow; r++) {
      if (isSolidBlock(getTile(world, rightCol, r))) {
        nx = rightCol * TILE_SIZE - halfW - 0.01;
        hitWall = true;
        break;
      }
    }
  } else {
    const leftCol = Math.floor((nx - halfW) / TILE_SIZE);
    for (let r = topRow; r <= botRow; r++) {
      if (isSolidBlock(getTile(world, leftCol, r))) {
        nx = (leftCol + 1) * TILE_SIZE + halfW + 0.01;
        hitWall = true;
        break;
      }
    }
  }

  nx = Math.max(halfW, Math.min(CANVAS_WIDTH - halfW, nx));
  return { x: nx, hitWall };
}

function checkStandingOnFloor(world: WorldState, x: number, y: number, halfW: number): number | null {
  const row = Math.floor((y + 1) / TILE_SIZE);
  const floorY = row * TILE_SIZE;
  if (Math.abs(y - floorY) > 6) return null;

  const leftCol = Math.floor((x - halfW + 2) / TILE_SIZE);
  const rightCol = Math.floor((x + halfW - 2) / TILE_SIZE);
  for (let c = leftCol; c <= rightCol; c++) {
    if (isStandableTop(getTile(world, c, row))) {
      return floorY;
    }
  }
  return null;
}

function hasLadderNear(world: WorldState, x: number, row: number): number | null {
  const col = Math.floor(x / TILE_SIZE);
  const candidates = [col, col - 1, col + 1];
  let bestCol: number | null = null;
  let bestDist = 16; // Generous arcade snap radius
  for (const c of candidates) {
    if (c < 0 || c >= GRID_COLS) continue;
    const t = getTile(world, c, row);
    if (isLadderTile(t)) {
      const center = (c + 0.5) * TILE_SIZE;
      const dist = Math.abs(x - center);
      if (dist <= bestDist) {
        bestDist = dist;
        bestCol = c;
      }
    }
  }
  return bestCol;
}

function stunGuard(world: WorldState, guard: Guard, bonus: number, label: string): void {
  if (guard.state === 'STUNNED' && guard.stunTimer > GUARD_STUN_DURATION - 0.5) return;
  guard.state = 'STUNNED';
  guard.stunTimer = GUARD_STUN_DURATION;
  guard.alertTimer = 0;
  guard.onLadder = false;
  guard.vx = 0;
  world.stunsCount += 1;
  addScore(world, bonus);
  arcadeAudio.guardStun();
  triggerShake(world, 0.16, 4);
  spawnParticles(world, guard.x, guard.y - 22, '#FBBF24', 12, 40, 140, 180, 2, 4);
  spawnFloatingText(world, guard.x, guard.y - 38, `${label} +${bonus}`, '#FCD34D');
}

function killPlayer(world: WorldState): void {
  const p = world.player;
  if (p.deadTimer > 0 || p.invulnTimer > 0) return;

  // Drop carried bag safely where robber stood
  if (p.carrying === 'BAG') {
    world.bags.push({
      id: Date.now() + Math.random(),
      x: p.x,
      y: p.y - 2,
      vy: -60,
      value: p.carriedBagValue || 500,
      state: 'FALLING',
      glintPhase: 0,
      droppedByPlayer: false,
    });
    p.carrying = 'NONE';
    p.carriedBagValue = 0;
  } else if (p.carrying === 'PICKAXE') {
    const existing = world.pickaxes.find((pk) => !pk.active);
    if (existing) {
      existing.x = p.x;
      existing.y = p.y - 2;
      existing.vy = -50;
      existing.active = true;
      existing.usesLeft = Math.max(1, world.pickaxeUses);
    }
    p.carrying = 'NONE';
    world.pickaxeUses = 0;
  }

  p.deadTimer = 1.25;
  p.vx = 0;
  p.vy = -120;
  p.onLadder = false;
  world.comboCount = 0;
  world.comboTimer = 0;
  world.flashTimer = 0.25;
  triggerShake(world, 0.28, 7);
  arcadeAudio.playerHit();
  spawnParticles(world, p.x, p.y - 16, '#EF4444', 18, 60, 190, 260, 2.5, 5);
}

function handlePlayerAction(world: WorldState): void {
  const p = world.player;
  if (p.deadTimer > 0) return;

  if (p.carrying === 'BAG') {
    // Drop the money bag — falls straight down (can stun a guard below!)
    world.bags.push({
      id: Date.now() + Math.random(),
      x: p.x + (p.onLadder ? 0 : p.facing * 8),
      y: p.y - 2,
      vy: 45,
      value: p.carriedBagValue || 500,
      state: 'FALLING',
      glintPhase: 0,
      droppedByPlayer: true,
    });
    p.carrying = 'NONE';
    p.carriedBagValue = 0;
    arcadeAudio.dropBag();
    return;
  }

  if (p.carrying === 'PICKAXE' && p.swingTimer <= 0) {
    // Allow swapping pickaxe directly for a money bag under feet
    for (let i = world.bags.length - 1; i >= 0; i--) {
      const bag = world.bags[i];
      if (bag.state !== 'GROUND') continue;
      if (Math.abs(bag.x - p.x) < 22 && Math.abs(bag.y - p.y) < 20) {
        const slot = world.pickaxes.find((pk) => !pk.active);
        if (slot) {
          slot.x = p.x;
          slot.y = p.y;
          slot.vy = 0;
          slot.active = true;
          slot.respawnTimer = 0;
          slot.usesLeft = Math.max(1, world.pickaxeUses);
        }
        p.carrying = 'BAG';
        p.carriedBagValue = bag.value;
        world.pickaxeUses = 0;
        world.bags.splice(i, 1);
        arcadeAudio.pickupBag();
        return;
      }
    }

    p.swingTimer = 0.26;
    arcadeAudio.swingPickaxe();

    // 1. Check guards in melee reach
    const reachX = p.x + p.facing * 26;
    let hitSomething = false;
    for (const g of world.guards) {
      if (g.state === 'STUNNED') continue;
      if (Math.abs(g.x - reachX) < 26 && Math.abs(g.y - p.y) < 26) {
        stunGuard(world, g, 250, 'TREFFER!');
        hitSomething = true;
      }
    }

    // 2. Check cracked rock wall in front of player (clears stacked pair cleanly)
    const targetCol = Math.floor((p.x + p.facing * 24) / TILE_SIZE);
    const bodyRow = Math.floor((p.y - 14) / TILE_SIZE);
    if (getTile(world, targetCol, bodyRow) === TileType.CRACKED) {
      world.tiles[bodyRow][targetCol] = TileType.EMPTY;
      // Clear stacked cracked tile directly above so 2-tile corridors open in one hit
      if (
        bodyRow > 0 &&
        getTile(world, targetCol, bodyRow - 1) === TileType.CRACKED
      ) {
        world.tiles[bodyRow - 1][targetCol] = TileType.EMPTY;
        spawnParticles(
          world,
          (targetCol + 0.5) * TILE_SIZE,
          (bodyRow - 0.5) * TILE_SIZE,
          '#A1A1AA',
          10,
          45,
          150,
          300,
          3,
          6
        );
      }
      world.staticDirty = true;
      hitSomething = true;
      arcadeAudio.breakRock();
      triggerShake(world, 0.14, 4.5);
      addScore(world, 100);
      spawnParticles(
        world,
        (targetCol + 0.5) * TILE_SIZE,
        (bodyRow + 0.5) * TILE_SIZE,
        '#D4D4D8',
        14,
        50,
        175,
        320,
        3,
        6.5
      );
      spawnFloatingText(
        world,
        (targetCol + 0.5) * TILE_SIZE,
        bodyRow * TILE_SIZE,
        'DURCHBRUCH +100',
        '#E4E4E7'
      );
    }

    if (hitSomething) {
      world.pickaxeUses -= 1;
      if (world.pickaxeUses <= 0) {
        p.carrying = 'NONE';
        const depleted = world.pickaxes.find((pk) => !pk.active && pk.respawnTimer <= 0);
        if (depleted) {
          depleted.respawnTimer = 6.0;
        }
      }
    }
    return;
  }

  // If carrying nothing and standing near a pickaxe, pick it up
  for (const pk of world.pickaxes) {
    if (!pk.active) continue;
    if (Math.abs(pk.x - p.x) < 24 && Math.abs(pk.y - p.y) < 22) {
      pk.active = false;
      p.carrying = 'PICKAXE';
      world.pickaxeUses = pk.usesLeft;
      arcadeAudio.pickupTool();
      spawnFloatingText(world, p.x, p.y - 34, 'SPITZHACKE', '#E4E4E7');
      return;
    }
  }
}

function updateElevators(world: WorldState, dt: number): void {
  for (const el of world.elevators) {
    if (el.pauseTimer > 0) {
      el.pauseTimer -= dt;
      continue;
    }
    el.y += el.dir * el.speed * dt;
    if (el.y >= el.maxY) {
      el.y = el.maxY;
      el.dir = -1;
      el.pauseTimer = 0.65;
    } else if (el.y <= el.minY) {
      el.y = el.minY;
      el.dir = 1;
      el.pauseTimer = 0.65;
    }
  }
}

function updateMineCarts(world: WorldState, dt: number): void {
  for (const cart of world.mineCarts) {
    if (cart.waitTimer > 0) {
      cart.waitTimer -= dt;
      continue;
    }
    cart.x += cart.dir * cart.speed * dt;
    cart.wheelAngle += (cart.dir * cart.speed * dt) / 8;

    if (cart.x >= cart.maxX) {
      cart.x = cart.maxX;
      cart.dir = -1;
      cart.waitTimer = 1.6;
    } else if (cart.x <= cart.minX) {
      cart.x = cart.minX;
      cart.dir = 1;
      cart.waitTimer = 1.6;
    }

    const cartY = (cart.row + 1) * TILE_SIZE;
    // Hit guards
    for (const g of world.guards) {
      if (g.state === 'STUNNED') continue;
      if (Math.abs(g.x - cart.x) < 22 && Math.abs(g.y - cartY) < 16) {
        stunGuard(world, g, 200, 'LORE!');
      }
    }
    // Hit player
    const p = world.player;
    if (
      p.deadTimer <= 0 &&
      Math.abs(p.x - cart.x) < 20 &&
      Math.abs(p.y - cartY) < 14
    ) {
      killPlayer(world);
    }
  }
}

function updatePlayer(world: WorldState, input: InputState, dt: number): void {
  const p = world.player;

  if (p.invulnTimer > 0) p.invulnTimer = Math.max(0, p.invulnTimer - dt);
  if (p.swingTimer > 0) p.swingTimer = Math.max(0, p.swingTimer - dt);

  if (p.deadTimer > 0) {
    p.deadTimer -= dt;
    p.vy += GRAVITY * 0.6 * dt;
    p.y += p.vy * dt;
    if (p.deadTimer <= 0) {
      world.lives -= 1;
      if (world.lives <= 0) {
        world.phase = 'GAME_OVER';
        arcadeAudio.gameOver();
      } else {
        // Respawn player & reset guards back to spawns
        p.x = world.playerSpawn.x;
        p.y = world.playerSpawn.y;
        p.vx = 0;
        p.vy = 0;
        p.onGround = true;
        p.onLadder = false;
        p.invulnTimer = 2.0;
        for (const g of world.guards) {
          g.x = g.spawnX;
          g.y = g.spawnY;
          g.vx = 0;
          g.vy = 0;
          g.onLadder = false;
          g.state = 'PATROL';
          g.stunTimer = 0;
          g.alertTimer = 0;
          g.chaseMemory = 0;
        }
      }
    }
    return;
  }

  if (input.actionJustPressed) {
    handlePlayerAction(world);
  }

  const moveSpeed = p.carrying === 'BAG' ? PLAYER_BAG_SPEED : PLAYER_SPEED;
  const climbSpeed =
    p.carrying === 'BAG' ? PLAYER_BAG_CLIMB_SPEED : PLAYER_CLIMB_SPEED;

  const bodyRow = Math.floor((p.y - 12) / TILE_SIZE);
  const feetRow = Math.floor((p.y + 2) / TILE_SIZE);
  const prevY = p.y;

  // Check if player wants to grab a ladder
  if (!p.onLadder) {
    if (input.up) {
      const ladCol = hasLadderNear(world, p.x, bodyRow);
      if (ladCol !== null) {
        p.onLadder = true;
        p.x = (ladCol + 0.5) * TILE_SIZE;
        p.vy = 0;
      }
    } else if (input.down) {
      const ladCol = hasLadderNear(world, p.x, feetRow);
      if (ladCol !== null) {
        p.onLadder = true;
        p.x = (ladCol + 0.5) * TILE_SIZE;
        p.y += 3;
        p.vy = 0;
      }
    }
  }

  if (p.onLadder) {
    const ladCol = Math.floor(p.x / TILE_SIZE);
    const centerX = (ladCol + 0.5) * TILE_SIZE;
    // Gently pull to ladder center
    p.x += (centerX - p.x) * Math.min(1, dt * 18);

    let vy = 0;
    if (input.up) vy = -climbSpeed;
    else if (input.down) vy = climbSpeed;

    p.vy = vy;
    p.y += vy * dt;

    // Step animation sound on ladder
    if (Math.abs(vy) > 10) {
      p.animTime += dt * 7;
      p.stepAccum += Math.abs(vy) * dt;
      if (p.stepAccum >= 22) {
        p.stepAccum = 0;
        arcadeAudio.step(true);
      }
    }

    // Exit cleanly onto top of ladder
    const headTileRow = Math.floor((p.y - 2) / TILE_SIZE);
    const belowRow = Math.floor((p.y + 1) / TILE_SIZE);
    if (
      vy < 0 &&
      !isLadderTile(getTile(world, ladCol, headTileRow)) &&
      getTile(world, ladCol, belowRow) === TileType.LADDER_TOP
    ) {
      p.y = belowRow * TILE_SIZE;
      p.onLadder = false;
      p.onGround = true;
      p.vy = 0;
    }

    // Stop at solid floor below ladder
    if (vy > 0) {
      const checkRow = Math.floor(p.y / TILE_SIZE);
      const t = getTile(world, ladCol, checkRow);
      if (isSolidBlock(t)) {
        p.y = checkRow * TILE_SIZE;
        p.onLadder = false;
        p.onGround = true;
        p.vy = 0;
      }
    }

    // Allow stepping off left/right whenever aligned with a floor level (within 10px)
    if ((input.left || input.right) && Math.abs(vy) < 1) {
      const nearFloorRow = Math.round(p.y / TILE_SIZE);
      const nearFloorY = nearFloorRow * TILE_SIZE;
      const dir: Direction = input.right ? 1 : -1;
      const sideCol = ladCol + dir;
      if (
        Math.abs(p.y - nearFloorY) <= 10 &&
        !isSolidBlock(getTile(world, sideCol, nearFloorRow - 1)) &&
        (isStandableTop(getTile(world, sideCol, nearFloorRow)) ||
          getTile(world, sideCol, nearFloorRow) === TileType.SHAFT)
      ) {
        p.y = nearFloorY;
        p.onLadder = false;
        p.facing = dir;
        const res = resolveHorizontal(
          world,
          p.x,
          p.y,
          dir * moveSpeed * dt,
          PLAYER_HALF_W,
          PLAYER_H
        );
        p.x = res.x;
      }
    } else if (input.left || input.right) {
      // Allow jumping/stepping off ladder horizontally if diagonal held near floor
      const nearFloorRow = Math.round(p.y / TILE_SIZE);
      const nearFloorY = nearFloorRow * TILE_SIZE;
      const dir: Direction = input.right ? 1 : -1;
      const sideCol = ladCol + dir;
      if (
        Math.abs(p.y - nearFloorY) <= 5 &&
        !isSolidBlock(getTile(world, sideCol, nearFloorRow - 1)) &&
        isStandableTop(getTile(world, sideCol, nearFloorRow))
      ) {
        p.y = nearFloorY;
        p.onLadder = false;
        p.facing = dir;
      }
    }

    // If somehow no longer on any ladder tile
    const curBodyRow = Math.floor((p.y - 10) / TILE_SIZE);
    const curFeetRow = Math.floor((p.y + 2) / TILE_SIZE);
    if (
      !isLadderTile(getTile(world, ladCol, curBodyRow)) &&
      !isLadderTile(getTile(world, ladCol, curFeetRow))
    ) {
      p.onLadder = false;
    }
  } else {
    // Horizontal movement
    let moveDir = 0;
    if (input.left) moveDir -= 1;
    if (input.right) moveDir += 1;
    if (moveDir !== 0) {
      p.facing = moveDir as Direction;
    }
    p.vx = moveDir * moveSpeed;

    const hRes = resolveHorizontal(
      world,
      p.x,
      p.y,
      p.vx * dt,
      PLAYER_HALF_W,
      PLAYER_H
    );
    p.x = hRes.x;

    // Gravity & floor/elevator collision
    const standingFloor = checkStandingOnFloor(world, p.x, p.y, PLAYER_HALF_W);
    const standingEl = findSupportingElevator(world, p.x, p.y, prevY);

    if (standingEl && p.vy >= 0) {
      p.y = standingEl.y;
      p.vy = 0;
      p.onGround = true;
    } else if (standingFloor !== null && p.vy >= 0) {
      p.y = standingFloor;
      p.vy = 0;
      p.onGround = true;
    } else {
      p.onGround = false;
      p.vy = Math.min(MAX_FALL_SPEED, p.vy + GRAVITY * dt);
      p.y += p.vy * dt;

      // Swept elevator catch
      const caughtEl = findSupportingElevator(world, p.x, p.y, prevY);
      if (caughtEl) {
        p.y = caughtEl.y;
        p.vy = 0;
        p.onGround = true;
      } else {
        // Check floor landing
        const landedRow = Math.floor(p.y / TILE_SIZE);
        const leftCol = Math.floor((p.x - PLAYER_HALF_W + 2) / TILE_SIZE);
        const rightCol = Math.floor((p.x + PLAYER_HALF_W - 2) / TILE_SIZE);
        for (let c = leftCol; c <= rightCol; c++) {
          if (
            prevY <= landedRow * TILE_SIZE + 8 &&
            isStandableTop(getTile(world, c, landedRow))
          ) {
            if (p.vy > 220) {
              spawnParticles(world, p.x, landedRow * TILE_SIZE, '#A1A1AA', 5, 15, 65, 180, 1.5, 3);
            }
            p.y = landedRow * TILE_SIZE;
            p.vy = 0;
            p.onGround = true;
            break;
          }
        }
      }
    }

    if (p.onGround && Math.abs(p.vx) > 10) {
      p.animTime += dt * (p.carrying === 'BAG' ? 8 : 11);
      p.stepAccum += Math.abs(p.vx) * dt;
      if (p.stepAccum >= 30) {
        p.stepAccum = 0;
        arcadeAudio.step(false);
      }
    }
  }

  // Clamp vertically inside canvas
  p.y = Math.min(CANVAS_HEIGHT - TILE_SIZE, Math.max(TILE_SIZE, p.y));

  // Auto-pickup money bags when empty-handed
  if (p.carrying === 'NONE') {
    for (let i = world.bags.length - 1; i >= 0; i--) {
      const bag = world.bags[i];
      if (bag.state !== 'GROUND') continue;
      if (Math.abs(bag.x - p.x) < 20 && Math.abs(bag.y - p.y) < 18) {
        p.carrying = 'BAG';
        p.carriedBagValue = bag.value;
        world.bags.splice(i, 1);
        arcadeAudio.pickupBag();
        spawnParticles(world, bag.x, bag.y - 10, '#FBBF24', 8, 25, 90, 120, 2, 3.5);
        break;
      }
    }
  }

  // Auto-pickup pickaxe when empty-handed (if not already picked a bag)
  if (p.carrying === 'NONE') {
    for (const pk of world.pickaxes) {
      if (!pk.active) continue;
      if (Math.abs(pk.x - p.x) < 18 && Math.abs(pk.y - p.y) < 18) {
        pk.active = false;
        p.carrying = 'PICKAXE';
        world.pickaxeUses = pk.usesLeft;
        arcadeAudio.pickupTool();
        spawnFloatingText(world, p.x, p.y - 34, 'SPITZHACKE', '#E4E4E7');
        break;
      }
    }
  }

  // Swap pickaxe for bag if pressing action near a bag? Also let player run over wheelbarrow to bank!
  if (
    p.carrying === 'BAG' &&
    Math.abs(p.x - world.barrowPos.x) < 34 &&
    Math.abs(p.y - world.barrowPos.y) < 22
  ) {
    world.comboCount = world.comboTimer > 0 ? world.comboCount + 1 : 1;
    world.comboTimer = 14;
    const comboBonus = (world.comboCount - 1) * 150;
    const total = p.carriedBagValue + comboBonus;

    p.carrying = 'NONE';
    p.carriedBagValue = 0;
    world.bagsBanked += 1;
    addScore(world, total);
    arcadeAudio.bankBag(world.comboCount);
    spawnParticles(
      world,
      world.barrowPos.x,
      world.barrowPos.y - 18,
      '#F59E0B',
      20,
      55,
      190,
      280,
      2.5,
      5
    );
    const label =
      world.comboCount > 1
        ? `+$${total} (x${world.comboCount})`
        : `+$${total}`;
    spawnFloatingText(
      world,
      world.barrowPos.x,
      world.barrowPos.y - 38,
      label,
      '#FDE68A'
    );

    if (world.bagsBanked >= world.bagsTotal) {
      world.lastLevelBonus = Math.floor(world.timeBonus);
      addScore(world, world.lastLevelBonus);
      world.phase = 'LEVEL_CLEAR';
      arcadeAudio.levelClear();
    }
  }
}

function updateBagsAndPickaxes(world: WorldState, dt: number): void {
  for (const bag of world.bags) {
    bag.glintPhase += dt * 3.2;
    if (bag.state === 'FALLING') {
      const prevY = bag.y;
      bag.vy = Math.min(MAX_FALL_SPEED, bag.vy + GRAVITY * dt);
      bag.y += bag.vy * dt;

      // Falling bag stuns any patrolling guard it hits!
      if (bag.vy > 80) {
        for (const g of world.guards) {
          if (g.state === 'STUNNED') continue;
          if (Math.abs(g.x - bag.x) < 22 && Math.abs(g.y - 14 - (bag.y - 8)) < 20) {
            stunGuard(world, g, 300, 'K.O.!');
          }
        }
      }

      const landedRow = Math.floor(bag.y / TILE_SIZE);
      const col = Math.floor(bag.x / TILE_SIZE);
      const caughtEl = findSupportingElevator(world, bag.x, bag.y, prevY);
      if (caughtEl) {
        bag.y = caughtEl.y;
        bag.vy = 0;
        bag.state = 'GROUND';
        bag.droppedByPlayer = false;
        arcadeAudio.bagLand();
      } else if (
        prevY <= landedRow * TILE_SIZE + 10 &&
        isStandableTop(getTile(world, col, landedRow))
      ) {
        bag.y = landedRow * TILE_SIZE;
        bag.vy = 0;
        bag.state = 'GROUND';
        bag.droppedByPlayer = false;
        arcadeAudio.bagLand();
        spawnParticles(world, bag.x, bag.y, '#D97706', 6, 20, 70, 160, 1.5, 3);
      }
    } else if (bag.state === 'GROUND') {
      // Ride elevator if resting on one
      const col = Math.floor(bag.x / TILE_SIZE);
      const el = world.elevators.find((e) => e.col === col);
      if (el && Math.abs(bag.y - el.y) < 12) {
        bag.y = el.y;
      }
    }
  }

  for (const pk of world.pickaxes) {
    if (!pk.active && pk.respawnTimer > 0) {
      pk.respawnTimer -= dt;
      if (pk.respawnTimer <= 0) {
        pk.active = true;
        pk.usesLeft = PICKAXE_MAX_USES;
        spawnParticles(world, pk.x, pk.y - 12, '#E4E4E7', 10, 30, 90, 100, 2, 3.5);
      }
    } else if (pk.active) {
      const col = Math.floor(pk.x / TILE_SIZE);
      const row = Math.floor((pk.y + 1) / TILE_SIZE);
      if (!isStandableTop(getTile(world, col, row))) {
        pk.vy = Math.min(MAX_FALL_SPEED, pk.vy + GRAVITY * dt);
        pk.y += pk.vy * dt;
        const lr = Math.floor(pk.y / TILE_SIZE);
        if (isStandableTop(getTile(world, col, lr))) {
          pk.y = lr * TILE_SIZE;
          pk.vy = 0;
        }
      }
    }
  }
}

function hasLineOfSight(world: WorldState, g: Guard): boolean {
  const p = world.player;
  if (p.deadTimer > 0) return false;
  if (Math.abs(p.y - g.y) > 28) return false;

  const dist = p.x - g.x;
  const absDist = Math.abs(dist);
  if (absDist > 260) return false;

  // Guard notices player behind only if very close (<55px), otherwise needs to face player
  if (absDist > 55 && Math.sign(dist) !== g.facing) return false;

  const row = Math.floor((g.y - 14) / TILE_SIZE);
  const startCol = Math.floor(Math.min(g.x, p.x) / TILE_SIZE);
  const endCol = Math.floor(Math.max(g.x, p.x) / TILE_SIZE);
  for (let c = startCol; c <= endCol; c++) {
    if (isSolidBlock(getTile(world, c, row))) return false;
  }
  return true;
}

/** Lightweight BFS on the 22x14 tile grid to find the next direction toward the player */
function computeNextChaseDir(
  world: WorldState,
  gCol: number,
  gRow: number,
  pCol: number,
  pRow: number
): 'LEFT' | 'RIGHT' | 'UP' | 'DOWN' | 'NONE' {
  if (gCol === pCol && gRow === pRow) return 'NONE';

  const visited = new Uint8Array(GRID_COLS * GRID_ROWS);
  const firstStep = new Int8Array(GRID_COLS * GRID_ROWS); // 1=L,2=R,3=U,4=D
  const queue: number[] = [];

  const startIdx = gRow * GRID_COLS + gCol;
  visited[startIdx] = 1;
  queue.push(startIdx);

  const canStandAt = (c: number, r: number): boolean => {
    if (c < 0 || c >= GRID_COLS || r < 1 || r >= GRID_ROWS) return false;
    const t = getTile(world, c, r);
    if (isSolidBlock(t)) return false;
    const below = getTile(world, c, r + 1);
    return isStandableTop(below) || isLadderTile(t) || isLadderTile(below);
  };

  let head = 0;
  let bestFallbackDir: 'LEFT' | 'RIGHT' | 'UP' | 'DOWN' | 'NONE' = 'NONE';
  let bestFallbackDist = Infinity;

  while (head < queue.length) {
    const idx = queue[head++];
    const r = Math.floor(idx / GRID_COLS);
    const c = idx % GRID_COLS;
    const step = firstStep[idx];

    const manhattan = Math.abs(c - pCol) + Math.abs(r - pRow) * 1.4;
    if (step !== 0 && manhattan < bestFallbackDist) {
      bestFallbackDist = manhattan;
      bestFallbackDir =
        step === 1 ? 'LEFT' : step === 2 ? 'RIGHT' : step === 3 ? 'UP' : 'DOWN';
    }

    if (c === pCol && r === pRow) {
      return step === 1
        ? 'LEFT'
        : step === 2
        ? 'RIGHT'
        : step === 3
        ? 'UP'
        : 'DOWN';
    }

    const curTile = getTile(world, c, r);
    const belowTile = getTile(world, c, r + 1);

    const neighbors: Array<[number, number, number]> = [];
    // Horizontal only if standing on solid/ladder top
    if (isStandableTop(belowTile)) {
      if (canStandAt(c - 1, r)) neighbors.push([c - 1, r, 1]);
      if (canStandAt(c + 1, r)) neighbors.push([c + 1, r, 2]);
    }
    // Up ladder (guards stay below surface row 1 unless player is on row 1)
    if (isLadderTile(curTile) && r - 1 >= 1 && !isSolidBlock(getTile(world, c, r - 1))) {
      neighbors.push([c, r - 1, 3]);
    }
    // Down ladder
    if (
      (isLadderTile(curTile) || isLadderTile(belowTile)) &&
      r + 1 < GRID_ROWS - 1 &&
      !isSolidBlock(getTile(world, c, r + 1))
    ) {
      neighbors.push([c, r + 1, 4]);
    }

    for (const [nc, nr, dirCode] of neighbors) {
      const nIdx = nr * GRID_COLS + nc;
      if (visited[nIdx]) continue;
      visited[nIdx] = 1;
      firstStep[nIdx] = step === 0 ? dirCode : step;
      queue.push(nIdx);
    }
  }

  return bestFallbackDir;
}

function updateGuards(world: WorldState, dt: number): void {
  const p = world.player;
  const pCol = Math.max(0, Math.min(GRID_COLS - 1, Math.floor(p.x / TILE_SIZE)));
  const pRow = Math.max(1, Math.min(GRID_ROWS - 2, Math.floor((p.y - 8) / TILE_SIZE)));

  for (const g of world.guards) {
    if (g.alertTimer > 0) g.alertTimer = Math.max(0, g.alertTimer - dt);

    if (g.state === 'STUNNED') {
      g.stunTimer -= dt;
      g.animTime += dt * 6;
      // Apply gravity if stunned mid-ladder
      const floorY = checkStandingOnFloor(world, g.x, g.y, 10);
      if (floorY === null) {
        g.vy = Math.min(MAX_FALL_SPEED, g.vy + GRAVITY * dt);
        g.y += g.vy * dt;
        const lr = Math.floor(g.y / TILE_SIZE);
        const col = Math.floor(g.x / TILE_SIZE);
        if (isStandableTop(getTile(world, col, lr))) {
          g.y = lr * TILE_SIZE;
          g.vy = 0;
        }
      }
      if (g.stunTimer <= 0) {
        g.state = 'PATROL';
        g.decisionTimer = 0;
      }
      continue;
    }

    // Detection check
    const seesPlayer = hasLineOfSight(world, g);
    if (seesPlayer) {
      if (g.state !== 'CHASE') {
        g.state = 'CHASE';
        g.alertTimer = 1.1;
        arcadeAudio.guardAlert();
      }
      g.chaseMemory = 4.2;
    } else if (g.state === 'CHASE') {
      g.chaseMemory -= dt;
      if (g.chaseMemory <= 0) {
        g.state = 'PATROL';
      }
    }

    const gCol = Math.max(0, Math.min(GRID_COLS - 1, Math.floor(g.x / TILE_SIZE)));
    const gRow = Math.max(1, Math.min(GRID_ROWS - 2, Math.floor((g.y - 8) / TILE_SIZE)));
    const tileCenterX = (gCol + 0.5) * TILE_SIZE;
    const alignedX = Math.abs(g.x - tileCenterX) < 5;
    const floorRow = Math.round(g.y / TILE_SIZE);
    const alignedY = Math.abs(g.y - floorRow * TILE_SIZE) < 5;

    g.decisionTimer -= dt;
    if (g.state === 'CHASE' && g.decisionTimer <= 0 && (alignedX || !g.onLadder)) {
      g.decisionTimer = 0.25;
      const next = computeNextChaseDir(world, gCol, gRow, pCol, pRow);
      if (next !== 'NONE') {
        g.targetDir = next;
      }
    } else if (g.state === 'PATROL' && alignedX && alignedY && g.decisionTimer <= 0) {
      const curT = getTile(world, gCol, gRow);
      const belowT = getTile(world, gCol, floorRow);
      const canUp = isLadderTile(curT) && gRow > 2; // Guards prefer patrolling inside the mine
      const canDown = isLadderTile(belowT) && floorRow < GRID_ROWS - 2;
      if ((canUp || canDown) && Math.random() < 0.32) {
        g.targetDir = canUp && canDown ? (Math.random() < 0.5 ? 'UP' : 'DOWN') : canUp ? 'UP' : 'DOWN';
        g.decisionTimer = 0.9;
      } else {
        g.decisionTimer = 0.45;
      }
    }

    const walkSpd =
      (g.state === 'CHASE' ? GUARD_CHASE_SPEED : GUARD_BASE_SPEED) * g.speedMult;
    const climbSpd =
      GUARD_CLIMB_SPEED * g.speedMult * (g.state === 'CHASE' ? 1.15 : 1);

    // Enter ladder if targetDir is vertical
    if (!g.onLadder && (g.targetDir === 'UP' || g.targetDir === 'DOWN')) {
      const checkRow = g.targetDir === 'UP' ? gRow : Math.floor((g.y + 2) / TILE_SIZE);
      const ladCol = hasLadderNear(world, g.x, checkRow);
      if (ladCol !== null) {
        g.onLadder = true;
        g.x = (ladCol + 0.5) * TILE_SIZE;
        if (g.targetDir === 'DOWN') g.y += 2;
      } else {
        g.targetDir = g.facing === 1 ? 'RIGHT' : 'LEFT';
      }
    }

    if (g.onLadder) {
      const ladCol = Math.floor(g.x / TILE_SIZE);
      g.x = (ladCol + 0.5) * TILE_SIZE;
      const vy = g.targetDir === 'UP' ? -climbSpd : climbSpd;
      g.y += vy * dt;
      g.animTime += dt * 5.5;

      const headRow = Math.floor((g.y - 2) / TILE_SIZE);
      const belowRow = Math.floor((g.y + 1) / TILE_SIZE);
      if (
        vy < 0 &&
        !isLadderTile(getTile(world, ladCol, headRow)) &&
        getTile(world, ladCol, belowRow) === TileType.LADDER_TOP
      ) {
        g.y = belowRow * TILE_SIZE;
        g.onLadder = false;
        g.targetDir = p.x >= g.x ? 'RIGHT' : 'LEFT';
        g.decisionTimer = 0.2;
      } else if (vy > 0 && isSolidBlock(getTile(world, ladCol, Math.floor(g.y / TILE_SIZE)))) {
        g.y = Math.floor(g.y / TILE_SIZE) * TILE_SIZE;
        g.onLadder = false;
        g.targetDir = p.x >= g.x ? 'RIGHT' : 'LEFT';
        g.decisionTimer = 0.2;
      } else if (
        (g.targetDir === 'LEFT' || g.targetDir === 'RIGHT') &&
        alignedY
      ) {
        g.y = floorRow * TILE_SIZE;
        g.onLadder = false;
      }
    } else {
      const dir: Direction = g.targetDir === 'LEFT' ? -1 : 1;
      g.facing = dir;

      // Turn around before empty elevator shafts or ledges so guards don't fall blindly
      const aheadX = g.x + dir * 16;
      const aheadCol = Math.floor(aheadX / TILE_SIZE);
      const underAhead = getTile(world, aheadCol, Math.floor((g.y + 2) / TILE_SIZE));
      const wallAhead = isSolidBlock(
        getTile(world, aheadCol, Math.floor((g.y - 14) / TILE_SIZE))
      );

      if (wallAhead || !isStandableTop(underAhead)) {
        g.facing = (dir * -1) as Direction;
        g.targetDir = g.facing === 1 ? 'RIGHT' : 'LEFT';
      } else {
        const res = resolveHorizontal(world, g.x, g.y, dir * walkSpd * dt, 10, 30);
        g.x = res.x;
        if (res.hitWall) {
          g.facing = (dir * -1) as Direction;
          g.targetDir = g.facing === 1 ? 'RIGHT' : 'LEFT';
        }
      }

      const standingFloor = checkStandingOnFloor(world, g.x, g.y, 10);
      if (standingFloor !== null) {
        g.y = standingFloor;
        g.vy = 0;
        g.onGround = true;
      } else {
        g.vy = Math.min(MAX_FALL_SPEED, g.vy + GRAVITY * dt);
        g.y += g.vy * dt;
        const lr = Math.floor(g.y / TILE_SIZE);
        const col = Math.floor(g.x / TILE_SIZE);
        if (isStandableTop(getTile(world, col, lr))) {
          g.y = lr * TILE_SIZE;
          g.vy = 0;
          g.onGround = true;
        }
      }

      g.animTime += dt * (g.state === 'CHASE' ? 9.5 : 6.8);
    }

    // Check catch player
    if (
      p.deadTimer <= 0 &&
      p.invulnTimer <= 0 &&
      Math.abs(g.x - p.x) < 17 &&
      Math.abs(g.y - p.y) < 22
    ) {
      killPlayer(world);
    }
  }
}

export function stepWorld(
  world: WorldState,
  input: InputState,
  rawDt: number
): void {
  const dt = Math.min(0.05, Math.max(0, rawDt));
  world.elapsed += dt;

  // Update visual FX even on overlays for subtle life
  if (world.shakeTimer > 0) world.shakeTimer = Math.max(0, world.shakeTimer - dt);
  if (world.flashTimer > 0) world.flashTimer = Math.max(0, world.flashTimer - dt);

  for (let i = world.particles.length - 1; i >= 0; i--) {
    const pt = world.particles[i];
    pt.life -= dt;
    if (pt.life <= 0) {
      world.particles.splice(i, 1);
      continue;
    }
    pt.vy += pt.gravity * dt;
    pt.x += pt.vx * dt;
    pt.y += pt.vy * dt;
  }

  for (let i = world.floatingTexts.length - 1; i >= 0; i--) {
    const ft = world.floatingTexts[i];
    ft.life -= dt;
    if (ft.life <= 0) {
      world.floatingTexts.splice(i, 1);
      continue;
    }
    ft.y -= 34 * dt;
  }

  if (world.phase !== 'PLAYING') {
    input.actionJustPressed = false;
    return;
  }

  // Drain time bonus gently
  world.timeBonus = Math.max(0, world.timeBonus - 22 * dt);
  if (world.comboTimer > 0) {
    world.comboTimer -= dt;
    if (world.comboTimer <= 0) world.comboCount = 0;
  }

  updateElevators(world, dt);
  updatePlayer(world, input, dt);
  updateBagsAndPickaxes(world, dt);
  updateGuards(world, dt);
  updateMineCarts(world, dt);

  input.actionJustPressed = false;
}
