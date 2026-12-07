import { GRID_COLS, GRID_ROWS, LevelDefinition } from './types';

/**
 * Tile legend (22 cols x 14 rows):
 * '~' = Surface sky
 * 'B' = Wheelbarrow deposit zone (surface)
 * 'P' = Player spawn
 * 'G' = Police guard spawn
 * '$' = Money bag
 * 'T' = Pickaxe tool pickup
 * '#' = Solid cave rock
 * '=' = Timber / stone platform floor
 * 'H' = Ladder
 * 'L' = Ladder top (in floor row: walkable across top, climbable up/down)
 * 'C' = Cracked breakable rock wall (destroyable with pickaxe)
 * 'R' = Mine cart rail (walkable gallery)
 * 'S' = Elevator shaft
 * '.' = Empty cave corridor
 */

export const LEVEL_DEFINITIONS: LevelDefinition[] = [
  {
    name: 'Der Hauptstollen',
    subtitle: 'Schacht I · Goldmine',
    timeBonus: 3000,
    // prettier-ignore
    grid: [
      '~~~~~~~~~~~~~~~~~~~~~~', // 0
      '~~B~~~P~~~~~~~~~~~~~~~', // 1
      '######L=====S=====L###', // 2
      '#.....H.....S.....H..#', // 3
      '#..$..H..T..S..G..H$.#', // 4
      '#===L=====#=S=#=====L#', // 5
      '#...H.....C.S.......H#', // 6
      '#...H..$..C.S....$..H#', // 7
      '#=======L===S===L====#', // 8
      '#.......H...S...H....#', // 9
      '#..G....H...S...H..$.#', // 10
      '#=======L===#===L====#', // 11
      '#.......H...$...H....#', // 12
      '######################', // 13
    ],
    elevators: [{ col: 12, minRow: 2, maxRow: 11, speed: 68 }],
    mineCarts: [],
    lanterns: [
      { col: 3, row: 3 },
      { col: 15, row: 3 },
      { col: 6, row: 6 },
      { col: 17, row: 6 },
      { col: 4, row: 9 },
      { col: 19, row: 9 },
      { col: 11, row: 12 },
    ],
  },
  {
    name: 'Die Loren-Galerie',
    subtitle: 'Schacht II · Eisenbahn',
    timeBonus: 4000,
    // prettier-ignore
    grid: [
      '~~~~~~~~~~~~~~~~~~~~~~', // 0
      '~~~~~~P~~~~~~~~~~~B~~~', // 1
      '####L======L======L###', // 2
      '#...H......H......H..#', // 3
      '#.$CH...G..H..T...H$.#', // 4
      '#===L======L======L==#', // 5
      '#...H......H......H..#', // 6
      '#.$RHRRRRRRHRRRRRRHR.#', // 7
      '#===L====L====L===L==#', // 8
      '#...H....H....H...H..#', // 9
      '#G..H.$..H..$.H.G.H$.#', // 10
      '#===L====L====L===L==#', // 11
      '#.$CH....H....H...HC$#', // 12
      '######################', // 13
    ],
    elevators: [],
    mineCarts: [
      { row: 7, minCol: 2, maxCol: 19, speed: 118, waitTime: 1.6 },
    ],
    lanterns: [
      { col: 7, row: 3 },
      { col: 15, row: 3 },
      { col: 6, row: 6 },
      { col: 13, row: 6 },
      { col: 19, row: 6 },
      { col: 6, row: 9 },
      { col: 16, row: 9 },
      { col: 11, row: 12 },
    ],
  },
  {
    name: 'Der Tresorschacht',
    subtitle: 'Schacht III · Tiefenkammer',
    timeBonus: 5000,
    // prettier-ignore
    grid: [
      '~~~~~~~~~~~~~~~~~~~~~~', // 0
      '~~~~~~~~~B~~P~~~~~~~~~', // 1
      '###L==S====L====S==L##', // 2
      '#..H..S....H....S..H.#', // 3
      '#$.H..S.T..H..G.S..H$#', // 4
      '#==L==S====L====S==L=#', // 5
      '#..H..S....H....S..H.#', // 6
      '#..HRRSR$RRHRR$RSRRH.#', // 7
      '#==L==S====L====S==L=#', // 8
      '#..H..S..C...C..S..H.#', // 9
      '#G.H$.S.TC.$.CT.S.$H.#', // 10
      '#==L==#====L====#==L=#', // 11
      '#.$H..G....H..$....H$#', // 12
      '######################', // 13
    ],
    elevators: [
      { col: 6, minRow: 2, maxRow: 11, speed: 74 },
      { col: 16, minRow: 2, maxRow: 11, speed: 60 },
    ],
    mineCarts: [
      { row: 7, minCol: 3, maxCol: 18, speed: 132, waitTime: 1.9 },
    ],
    lanterns: [
      { col: 4, row: 3 },
      { col: 11, row: 3 },
      { col: 18, row: 3 },
      { col: 8, row: 6 },
      { col: 14, row: 6 },
      { col: 4, row: 9 },
      { col: 17, row: 9 },
      { col: 10, row: 12 },
    ],
  },
];

for (const lvl of LEVEL_DEFINITIONS) {
  if (lvl.grid.length !== GRID_ROWS) {
    throw new Error(`Level "${lvl.name}" must have ${GRID_ROWS} rows.`);
  }
  lvl.grid.forEach((row, rIdx) => {
    if (row.length !== GRID_COLS) {
      throw new Error(
        `Level "${lvl.name}" row ${rIdx} must have ${GRID_COLS} cols (got ${row.length}).`
      );
    }
  });
}
