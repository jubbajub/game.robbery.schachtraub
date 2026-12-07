export type GamePhase =
  | 'TITLE_MENU'
  | 'PLAYING'
  | 'PAUSED'
  | 'LEVEL_CLEAR'
  | 'GAME_OVER';

export enum TileType {
  EMPTY = 0,
  ROCK = 1,
  BRICK = 2, // Solid floor/support timber platform
  LADDER = 3, // Climbable wooden ladder (passable from sides/top)
  LADDER_TOP = 4, // Top of ladder that acts as solid floor unless climbing down
  CRACKED = 5, // Breakable cave rock wall (requires pickaxe)
  RAIL = 6, // Background mine-cart rail (walkable floor below)
  SURFACE = 7, // Open night sky above the mine
  BARROW_ZONE = 8, // Wheelbarrow deposit area at surface
  SHAFT = 9, // Vertical elevator shaft guide
}

export type Direction = -1 | 1;

export type CarryItem = 'NONE' | 'BAG' | 'PICKAXE';

export interface InputState {
  left: boolean;
  right: boolean;
  up: boolean;
  down: boolean;
  actionJustPressed: boolean;
}

export interface Player {
  x: number; // pixel center-x in logical coords
  y: number; // pixel feet-y in logical coords
  vx: number;
  vy: number;
  facing: Direction;
  onGround: boolean;
  onLadder: boolean;
  carrying: CarryItem;
  carriedBagValue: number;
  swingTimer: number; // >0 while swinging pickaxe
  invulnTimer: number; // >0 after respawn
  deadTimer: number; // >0 during death animation
  animTime: number;
  stepAccum: number;
  coyoteTimer: number;
}

export type GuardAIState = 'PATROL' | 'CHASE' | 'STUNNED';

export interface Guard {
  id: number;
  x: number;
  y: number;
  vx: number;
  vy: number;
  facing: Direction;
  onGround: boolean;
  onLadder: boolean;
  state: GuardAIState;
  stunTimer: number;
  alertTimer: number; // Shows '!' indicator
  chaseMemory: number; // Seconds guard remembers player after losing LOS
  decisionTimer: number;
  targetDir: 'LEFT' | 'RIGHT' | 'UP' | 'DOWN' | 'NONE';
  animTime: number;
  spawnX: number;
  spawnY: number;
  speedMult: number;
}

export interface MoneyBag {
  id: number;
  x: number;
  y: number;
  vy: number;
  value: number;
  state: 'GROUND' | 'FALLING' | 'BANKED';
  glintPhase: number;
  droppedByPlayer: boolean;
}

export interface PickaxePickup {
  id: number;
  x: number;
  y: number;
  vy: number;
  active: boolean;
  respawnTimer: number;
  usesLeft: number;
}

export interface Elevator {
  id: number;
  col: number;
  y: number; // platform top pixel y
  minY: number;
  maxY: number;
  speed: number;
  dir: 1 | -1;
  pauseTimer: number;
}

export interface MineCart {
  id: number;
  row: number;
  x: number;
  minX: number;
  maxX: number;
  speed: number;
  dir: 1 | -1;
  waitTimer: number;
  wheelAngle: number;
}

export interface Lantern {
  col: number;
  row: number;
  flickerOffset: number;
}

export interface Particle {
  x: number;
  y: number;
  vx: number;
  vy: number;
  size: number;
  color: string;
  life: number;
  maxLife: number;
  gravity: number;
}

export interface FloatingText {
  x: number;
  y: number;
  text: string;
  color: string;
  life: number;
  maxLife: number;
}

export interface LevelDefinition {
  name: string;
  subtitle: string;
  timeBonus: number;
  grid: string[]; // 14 rows x 22 cols
  elevators: Array<{
    col: number;
    minRow: number;
    maxRow: number;
    speed: number;
  }>;
  mineCarts: Array<{
    row: number;
    minCol: number;
    maxCol: number;
    speed: number;
    waitTime: number;
  }>;
  lanterns: Array<{ col: number; row: number }>;
}

export interface HudSnapshot {
  phase: GamePhase;
  score: number;
  highScore: number;
  lives: number;
  levelIndex: number;
  loopCount: number;
  levelName: string;
  bagsBanked: number;
  bagsTotal: number;
  carrying: CarryItem;
  pickaxeUses: number;
  timeBonus: number;
  comboCount: number;
  stunsCount: number;
  lastLevelBonus: number;
}

export interface WorldState {
  phase: GamePhase;
  score: number;
  highScore: number;
  lives: number;
  levelIndex: number; // 0-based absolute level index (loops through definitions)
  tiles: TileType[][];
  tileVariants: number[][];
  player: Player;
  playerSpawn: { x: number; y: number };
  barrowPos: { x: number; y: number };
  guards: Guard[];
  bags: MoneyBag[];
  pickaxes: PickaxePickup[];
  elevators: Elevator[];
  mineCarts: MineCart[];
  lanterns: Lantern[];
  particles: Particle[];
  floatingTexts: FloatingText[];
  bagsBanked: number;
  bagsTotal: number;
  timeBonus: number;
  comboCount: number;
  comboTimer: number;
  stunsCount: number;
  lastLevelBonus: number;
  shakeTimer: number;
  shakeIntensity: number;
  flashTimer: number;
  elapsed: number;
  pickaxeUses: number;
  staticDirty: boolean;
}

export const GRID_COLS = 22;
export const GRID_ROWS = 14;
export const TILE_SIZE = 40;
export const CANVAS_WIDTH = GRID_COLS * TILE_SIZE; // 880
export const CANVAS_HEIGHT = GRID_ROWS * TILE_SIZE; // 560
