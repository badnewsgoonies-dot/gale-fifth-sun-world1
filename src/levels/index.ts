import {
  GALE_MAX_HP,
  GALE_START_HP,
  ROOM_MAX_HEIGHT,
  ROOM_MAX_WIDTH,
  TILE_SIZE,
} from '../shared/constants';
import type {
  AbilityId,
  Artifact,
  DialogueSequence,
  EnemyId,
  GameProgress,
  RoomDef,
  RoomId,
  TileType,
} from '../shared/types';

export type RoomTransition = RoomDef['transitions'][number];

export interface ArtifactPlacement {
  artifact: Artifact;
  roomId: RoomId;
  x: number;
  y: number;
}

export interface TransitionGate {
  fromRoom: RoomId;
  toRoom: RoomId;
  requiredAbility: AbilityId;
}

export interface DialogueTrigger {
  id: string;
  roomId: RoomId;
  once: boolean;
  lines: DialogueSequence;
}

export interface LevelDefinition {
  startRoom: RoomId;
  tileSize: number;
  rooms: Record<RoomId, RoomDef>;
  artifactPlacements: Record<Artifact, ArtifactPlacement>;
  transitionGates: readonly TransitionGate[];
  dialogueTriggers: readonly DialogueTrigger[];
}

export interface TransitionCheckResult {
  transition: RoomTransition | null;
  allowed: boolean;
  requiredAbility: AbilityId | null;
}

export interface TransitionAttemptResult {
  transitioned: boolean;
  reason: 'noTransition' | 'missingAbility' | 'transitioned';
  fromRoom: RoomId;
  toRoom?: RoomId;
  toX?: number;
  toY?: number;
  requiredAbility?: AbilityId;
  progress: GameProgress;
}

const SAVE_VERSION = 1 as const;
const DEFAULT_ROOM_WIDTH = 20;
const DEFAULT_ROOM_HEIGHT = 12;

const SIDE_EXIT_HEIGHT = 3;
const SIDE_EXIT_Y = Math.floor((DEFAULT_ROOM_HEIGHT - SIDE_EXIT_HEIGHT) / 2);
const CENTER_EXIT_WIDTH = 2;
const CENTER_EXIT_X = Math.floor((DEFAULT_ROOM_WIDTH - CENTER_EXIT_WIDTH) / 2);

export const ROOM_IDS = [
  'awakening',
  'flowerBridge',
  'waterfallClimb',
  'shrine',
  'canopyCrossing',
  'templeApproach',
  'bossArena',
] as const satisfies readonly RoomId[];

const ROOM_ID_SET = new Set<RoomId>(ROOM_IDS);
const ABILITY_IDS = ['windSlice', 'dash'] as const satisfies readonly AbilityId[];
const ABILITY_ID_SET = new Set<AbilityId>(ABILITY_IDS);

function transitionKey(fromRoom: RoomId, toRoom: RoomId): string {
  return `${fromRoom}->${toRoom}`;
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function createTileGrid(width: number, height: number, fill: TileType = 'empty'): TileType[][] {
  return Array.from({ length: height }, () => Array.from({ length: width }, () => fill));
}

function cloneTileGrid(tiles: TileType[][]): TileType[][] {
  return tiles.map((row) => [...row]);
}

function setTile(tiles: TileType[][], x: number, y: number, tile: TileType): void {
  if (y < 0 || y >= tiles.length) {
    return;
  }

  const row = tiles[y];
  if (x < 0 || x >= row.length) {
    return;
  }

  row[x] = tile;
}

function fillRect(
  tiles: TileType[][],
  x: number,
  y: number,
  width: number,
  height: number,
  tile: TileType,
): void {
  for (let offsetY = 0; offsetY < height; offsetY += 1) {
    for (let offsetX = 0; offsetX < width; offsetX += 1) {
      setTile(tiles, x + offsetX, y + offsetY, tile);
    }
  }
}

function carveTransitionOpenings(tiles: TileType[][], transitions: readonly RoomTransition[]): void {
  for (const transition of transitions) {
    fillRect(tiles, transition.x, transition.y, transition.width, transition.height, 'empty');
  }
}

function assertRoomDimensions(roomId: RoomId, width: number, height: number): void {
  if (width <= 0 || height <= 0) {
    throw new Error(`Room "${roomId}" must have positive width and height.`);
  }

  if (width > ROOM_MAX_WIDTH || height > ROOM_MAX_HEIGHT) {
    throw new Error(
      `Room "${roomId}" exceeds max size ${ROOM_MAX_WIDTH}x${ROOM_MAX_HEIGHT}. Received ${width}x${height}.`,
    );
  }
}

function createBaseRoomTiles(width = DEFAULT_ROOM_WIDTH, height = DEFAULT_ROOM_HEIGHT): TileType[][] {
  const tiles = createTileGrid(width, height, 'empty');

  fillRect(tiles, 0, height - 1, width, 1, 'solid');

  return tiles;
}

function createRoomDef(
  id: RoomId,
  tiles: TileType[][],
  spawns: { enemyId: EnemyId; x: number; y: number }[],
  transitions: RoomTransition[],
): RoomDef {
  const height = tiles.length;
  const width = height === 0 ? 0 : tiles[0].length;

  assertRoomDimensions(id, width, height);

  for (const row of tiles) {
    if (row.length !== width) {
      throw new Error(`Room "${id}" has an inconsistent tile row width.`);
    }
  }

  return {
    id,
    width,
    height,
    tiles,
    spawns,
    transitions,
  };
}

const awakeningTransitions: RoomTransition[] = [
  {
    x: DEFAULT_ROOM_WIDTH - 1,
    y: SIDE_EXIT_Y,
    width: 1,
    height: SIDE_EXIT_HEIGHT,
    toRoom: 'flowerBridge',
    toX: 1,
    toY: SIDE_EXIT_Y + 1,
  },
];

const awakeningTiles = createBaseRoomTiles();
fillRect(awakeningTiles, 4, 8, 4, 1, 'solid');
fillRect(awakeningTiles, 10, 6, 3, 1, 'oneWay');
setTile(awakeningTiles, 2, DEFAULT_ROOM_HEIGHT - 2, 'savePoint');
carveTransitionOpenings(awakeningTiles, awakeningTransitions);

const flowerBridgeTransitions: RoomTransition[] = [
  {
    x: 0,
    y: SIDE_EXIT_Y,
    width: 1,
    height: SIDE_EXIT_HEIGHT,
    toRoom: 'awakening',
    toX: DEFAULT_ROOM_WIDTH - 2,
    toY: SIDE_EXIT_Y + 1,
  },
  {
    x: DEFAULT_ROOM_WIDTH - 1,
    y: SIDE_EXIT_Y,
    width: 1,
    height: SIDE_EXIT_HEIGHT,
    toRoom: 'waterfallClimb',
    toX: 1,
    toY: SIDE_EXIT_Y + 1,
  },
  {
    x: CENTER_EXIT_X,
    y: 0,
    width: CENTER_EXIT_WIDTH,
    height: 1,
    toRoom: 'canopyCrossing',
    toX: CENTER_EXIT_X,
    toY: DEFAULT_ROOM_HEIGHT - 2,
  },
];

const flowerBridgeTiles = createBaseRoomTiles();
fillRect(flowerBridgeTiles, 8, DEFAULT_ROOM_HEIGHT - 1, 4, 1, 'water');
setTile(flowerBridgeTiles, 6, DEFAULT_ROOM_HEIGHT - 2, 'spike');
setTile(flowerBridgeTiles, 13, DEFAULT_ROOM_HEIGHT - 2, 'spike');
fillRect(flowerBridgeTiles, 4, 7, 4, 1, 'oneWay');
fillRect(flowerBridgeTiles, 12, 6, 3, 1, 'oneWay');
carveTransitionOpenings(flowerBridgeTiles, flowerBridgeTransitions);

const waterfallClimbTransitions: RoomTransition[] = [
  {
    x: 0,
    y: SIDE_EXIT_Y,
    width: 1,
    height: SIDE_EXIT_HEIGHT,
    toRoom: 'flowerBridge',
    toX: DEFAULT_ROOM_WIDTH - 2,
    toY: SIDE_EXIT_Y + 1,
  },
  {
    x: CENTER_EXIT_X,
    y: 0,
    width: CENTER_EXIT_WIDTH,
    height: 1,
    toRoom: 'shrine',
    toX: CENTER_EXIT_X,
    toY: DEFAULT_ROOM_HEIGHT - 2,
  },
];

const waterfallClimbTiles = createBaseRoomTiles();
fillRect(waterfallClimbTiles, 2, 8, 3, 3, 'water');
fillRect(waterfallClimbTiles, 6, 9, 3, 1, 'oneWay');
fillRect(waterfallClimbTiles, 9, 7, 3, 1, 'oneWay');
fillRect(waterfallClimbTiles, 12, 5, 3, 1, 'oneWay');
fillRect(waterfallClimbTiles, 15, 3, 2, 1, 'oneWay');
carveTransitionOpenings(waterfallClimbTiles, waterfallClimbTransitions);

const shrineTransitions: RoomTransition[] = [
  {
    x: CENTER_EXIT_X,
    y: DEFAULT_ROOM_HEIGHT - 1,
    width: CENTER_EXIT_WIDTH,
    height: 1,
    toRoom: 'waterfallClimb',
    toX: CENTER_EXIT_X,
    toY: 1,
  },
];

const shrineTiles = createBaseRoomTiles();
fillRect(shrineTiles, 5, 8, 10, 1, 'solid');
setTile(shrineTiles, 3, DEFAULT_ROOM_HEIGHT - 2, 'savePoint');
setTile(shrineTiles, 10, 6, 'artifact');
setTile(shrineTiles, 8, DEFAULT_ROOM_HEIGHT - 2, 'spike');
setTile(shrineTiles, 12, DEFAULT_ROOM_HEIGHT - 2, 'spike');
carveTransitionOpenings(shrineTiles, shrineTransitions);

const canopyCrossingTransitions: RoomTransition[] = [
  {
    x: CENTER_EXIT_X,
    y: DEFAULT_ROOM_HEIGHT - 1,
    width: CENTER_EXIT_WIDTH,
    height: 1,
    toRoom: 'flowerBridge',
    toX: CENTER_EXIT_X,
    toY: 1,
  },
  {
    x: DEFAULT_ROOM_WIDTH - 1,
    y: SIDE_EXIT_Y,
    width: 1,
    height: SIDE_EXIT_HEIGHT,
    toRoom: 'templeApproach',
    toX: 1,
    toY: SIDE_EXIT_Y + 1,
  },
];

const canopyCrossingTiles = createBaseRoomTiles();
fillRect(canopyCrossingTiles, 7, DEFAULT_ROOM_HEIGHT - 1, 6, 1, 'water');
fillRect(canopyCrossingTiles, 4, 8, 3, 1, 'oneWay');
fillRect(canopyCrossingTiles, 13, 7, 3, 1, 'oneWay');
setTile(canopyCrossingTiles, 10, DEFAULT_ROOM_HEIGHT - 2, 'spike');
carveTransitionOpenings(canopyCrossingTiles, canopyCrossingTransitions);

const templeApproachTransitions: RoomTransition[] = [
  {
    x: 0,
    y: SIDE_EXIT_Y,
    width: 1,
    height: SIDE_EXIT_HEIGHT,
    toRoom: 'canopyCrossing',
    toX: DEFAULT_ROOM_WIDTH - 2,
    toY: SIDE_EXIT_Y + 1,
  },
  {
    x: CENTER_EXIT_X,
    y: 0,
    width: CENTER_EXIT_WIDTH,
    height: 1,
    toRoom: 'bossArena',
    toX: CENTER_EXIT_X,
    toY: DEFAULT_ROOM_HEIGHT - 2,
  },
];

const templeApproachTiles = createBaseRoomTiles();
fillRect(templeApproachTiles, 3, 9, 5, 1, 'solid');
fillRect(templeApproachTiles, 11, 7, 5, 1, 'solid');
setTile(templeApproachTiles, 10, 2, 'bossDoor');
setTile(templeApproachTiles, 2, DEFAULT_ROOM_HEIGHT - 2, 'savePoint');
carveTransitionOpenings(templeApproachTiles, templeApproachTransitions);

const bossArenaTransitions: RoomTransition[] = [
  {
    x: CENTER_EXIT_X,
    y: DEFAULT_ROOM_HEIGHT - 1,
    width: CENTER_EXIT_WIDTH,
    height: 1,
    toRoom: 'templeApproach',
    toX: CENTER_EXIT_X,
    toY: 1,
  },
];

const bossArenaTiles = createBaseRoomTiles();
fillRect(bossArenaTiles, 0, 0, DEFAULT_ROOM_WIDTH, 1, 'solid');
fillRect(bossArenaTiles, 2, 8, 16, 1, 'oneWay');
setTile(bossArenaTiles, 10, DEFAULT_ROOM_HEIGHT - 2, 'bossDoor');
carveTransitionOpenings(bossArenaTiles, bossArenaTransitions);

export const LEVEL_ROOMS: Record<RoomId, RoomDef> = {
  awakening: createRoomDef(
    'awakening',
    awakeningTiles,
    [
      { enemyId: 'petalSprite', x: 13, y: DEFAULT_ROOM_HEIGHT - 2 },
    ],
    awakeningTransitions,
  ),
  flowerBridge: createRoomDef(
    'flowerBridge',
    flowerBridgeTiles,
    [
      { enemyId: 'petalSprite', x: 6, y: DEFAULT_ROOM_HEIGHT - 2 },
      { enemyId: 'vineLasher', x: 15, y: DEFAULT_ROOM_HEIGHT - 2 },
    ],
    flowerBridgeTransitions,
  ),
  waterfallClimb: createRoomDef(
    'waterfallClimb',
    waterfallClimbTiles,
    [
      { enemyId: 'hummingbird', x: 11, y: 6 },
      { enemyId: 'vineLasher', x: 16, y: DEFAULT_ROOM_HEIGHT - 2 },
    ],
    waterfallClimbTransitions,
  ),
  shrine: createRoomDef(
    'shrine',
    shrineTiles,
    [
      { enemyId: 'stoneSentinel', x: 10, y: DEFAULT_ROOM_HEIGHT - 2 },
    ],
    shrineTransitions,
  ),
  canopyCrossing: createRoomDef(
    'canopyCrossing',
    canopyCrossingTiles,
    [
      { enemyId: 'hummingbird', x: 9, y: 6 },
      { enemyId: 'vineLasher', x: 16, y: DEFAULT_ROOM_HEIGHT - 2 },
    ],
    canopyCrossingTransitions,
  ),
  templeApproach: createRoomDef(
    'templeApproach',
    templeApproachTiles,
    [
      { enemyId: 'stoneSentinel', x: 8, y: DEFAULT_ROOM_HEIGHT - 2 },
      { enemyId: 'hummingbird', x: 13, y: 5 },
    ],
    templeApproachTransitions,
  ),
  bossArena: createRoomDef(
    'bossArena',
    bossArenaTiles,
    [
      { enemyId: 'xochipilli', x: 10, y: DEFAULT_ROOM_HEIGHT - 3 },
    ],
    bossArenaTransitions,
  ),
};

export const TRANSITION_GATES: readonly TransitionGate[] = [
  {
    fromRoom: 'flowerBridge',
    toRoom: 'canopyCrossing',
    requiredAbility: 'dash',
  },
] as const;

const TRANSITION_GATE_MAP = new Map<string, AbilityId>(
  TRANSITION_GATES.map((gate) => [transitionKey(gate.fromRoom, gate.toRoom), gate.requiredAbility]),
);

export const ARTIFACT_PLACEMENTS: Record<Artifact, ArtifactPlacement> = {
  ehecatlMaskFragment: {
    artifact: 'ehecatlMaskFragment',
    roomId: 'shrine',
    x: 10,
    y: 6,
  },
};

export const DIALOGUE_TRIGGERS: readonly DialogueTrigger[] = [
  {
    id: 'awakening-intro',
    roomId: 'awakening',
    once: true,
    lines: [
      { speaker: 'tez', text: 'Wake, Gale. The Fifth Sun still burns for you.' },
      { speaker: 'gale', text: 'Then I will climb until the wind answers.' },
    ],
  },
  {
    id: 'flowerBridge-warning',
    roomId: 'flowerBridge',
    once: true,
    lines: [
      { speaker: 'tez', text: 'The petals sway with hidden tempo. Trust the beat.' },
      { speaker: 'gale', text: 'I can feel the bridge breathing beneath my steps.' },
    ],
  },
  {
    id: 'waterfallClimb-guidance',
    roomId: 'waterfallClimb',
    once: true,
    lines: [
      { speaker: 'tez', text: 'Ride the spray upward. Pause only on the strong notes.' },
    ],
  },
  {
    id: 'shrine-fragment',
    roomId: 'shrine',
    once: true,
    lines: [
      { speaker: 'gale', text: 'The altar holds an Ehecatl mask fragment.' },
      { speaker: 'tez', text: 'Guard it well. Its song opens the final road.' },
    ],
  },
  {
    id: 'canopyCrossing-gate',
    roomId: 'canopyCrossing',
    once: true,
    lines: [
      { speaker: 'tez', text: 'Only a dash through the wind gap keeps you aloft.' },
    ],
  },
  {
    id: 'templeApproach-omen',
    roomId: 'templeApproach',
    once: true,
    lines: [
      { speaker: 'gale', text: 'The temple hums like a held breath.' },
      { speaker: 'tez', text: 'Beyond this gate waits Xochipilli.' },
    ],
  },
  {
    id: 'bossArena-intro',
    roomId: 'bossArena',
    once: true,
    lines: [
      { speaker: 'xochipilli', text: 'Dancer of storms, show me your rhythm.' },
      { speaker: 'gale', text: 'Then hear the Fifth Sun answer.' },
    ],
  },
] as const;

const DIALOGUE_BY_ROOM = ROOM_IDS.reduce<Record<RoomId, DialogueTrigger[]>>((acc, roomId) => {
  acc[roomId] = DIALOGUE_TRIGGERS.filter((trigger) => trigger.roomId === roomId).map(cloneDialogueTrigger);
  return acc;
}, {
  awakening: [],
  flowerBridge: [],
  waterfallClimb: [],
  shrine: [],
  canopyCrossing: [],
  templeApproach: [],
  bossArena: [],
});

export const MAIN_LEVEL_DEFINITION: LevelDefinition = {
  startRoom: 'awakening',
  tileSize: TILE_SIZE,
  rooms: LEVEL_ROOMS,
  artifactPlacements: ARTIFACT_PLACEMENTS,
  transitionGates: TRANSITION_GATES,
  dialogueTriggers: DIALOGUE_TRIGGERS,
};

function cloneRoomDef(room: RoomDef): RoomDef {
  return {
    id: room.id,
    width: room.width,
    height: room.height,
    tiles: cloneTileGrid(room.tiles),
    spawns: room.spawns.map((spawn) => ({ ...spawn })),
    transitions: room.transitions.map((transition) => ({ ...transition })),
  };
}

function cloneDialogueTrigger(trigger: DialogueTrigger): DialogueTrigger {
  return {
    id: trigger.id,
    roomId: trigger.roomId,
    once: trigger.once,
    lines: trigger.lines.map((line) => ({ ...line })),
  };
}

function uniqueRoomIds(value: unknown): RoomId[] {
  if (!Array.isArray(value)) {
    return [];
  }

  const seen = new Set<RoomId>();
  const result: RoomId[] = [];

  for (const item of value) {
    if (isRoomId(item) && !seen.has(item)) {
      seen.add(item);
      result.push(item);
    }
  }

  return result;
}

function uniqueAbilityIds(value: unknown): AbilityId[] {
  if (!Array.isArray(value)) {
    return [];
  }

  const seen = new Set<AbilityId>();
  const result: AbilityId[] = [];

  for (const item of value) {
    if (isAbilityId(item) && !seen.has(item)) {
      seen.add(item);
      result.push(item);
    }
  }

  return result;
}

function normalizeNumber(value: unknown, fallback: number): number {
  if (typeof value !== 'number' || !Number.isFinite(value)) {
    return fallback;
  }

  return Math.floor(value);
}

export function isRoomId(value: unknown): value is RoomId {
  return typeof value === 'string' && ROOM_ID_SET.has(value as RoomId);
}

export function isAbilityId(value: unknown): value is AbilityId {
  return typeof value === 'string' && ABILITY_ID_SET.has(value as AbilityId);
}

export function getRoom(roomId: RoomId): RoomDef {
  return cloneRoomDef(LEVEL_ROOMS[roomId]);
}

export function getRooms(): RoomDef[] {
  return ROOM_IDS.map((roomId) => getRoom(roomId));
}

export function getRequiredAbilityForTransition(fromRoom: RoomId, toRoom: RoomId): AbilityId | null {
  return TRANSITION_GATE_MAP.get(transitionKey(fromRoom, toRoom)) ?? null;
}

export function getTransitionAt(roomId: RoomId, tileX: number, tileY: number): RoomTransition | null {
  const room = LEVEL_ROOMS[roomId];

  return room.transitions.find((transition) => (
    tileX >= transition.x
    && tileX < transition.x + transition.width
    && tileY >= transition.y
    && tileY < transition.y + transition.height
  )) ?? null;
}

export function canUseTransition(
  progress: Pick<GameProgress, 'unlockedAbilities'>,
  fromRoom: RoomId,
  toRoom: RoomId,
): boolean {
  const requiredAbility = getRequiredAbilityForTransition(fromRoom, toRoom);

  if (requiredAbility === null) {
    return true;
  }

  return progress.unlockedAbilities.includes(requiredAbility);
}

export function checkTransition(
  progress: Pick<GameProgress, 'unlockedAbilities'>,
  roomId: RoomId,
  tileX: number,
  tileY: number,
): TransitionCheckResult {
  const transition = getTransitionAt(roomId, tileX, tileY);

  if (transition === null) {
    return {
      transition: null,
      allowed: false,
      requiredAbility: null,
    };
  }

  const requiredAbility = getRequiredAbilityForTransition(roomId, transition.toRoom);
  if (requiredAbility === null) {
    return {
      transition,
      allowed: true,
      requiredAbility: null,
    };
  }

  return {
    transition,
    allowed: progress.unlockedAbilities.includes(requiredAbility),
    requiredAbility,
  };
}

export function normalizeGameProgress(progress: Partial<GameProgress> = {}): GameProgress {
  const currentRoom = isRoomId(progress.currentRoom) ? progress.currentRoom : 'awakening';

  const maxHealth = Math.max(1, normalizeNumber(progress.maxHealth, GALE_MAX_HP));
  const rawHealth = normalizeNumber(progress.health, GALE_START_HP);
  const health = Math.max(0, Math.min(maxHealth, rawHealth));

  const unlockedAbilities = uniqueAbilityIds(progress.unlockedAbilities);
  if (!unlockedAbilities.includes('windSlice')) {
    unlockedAbilities.unshift('windSlice');
  }

  const savePoints = uniqueRoomIds(progress.savePoints);
  if (savePoints.length === 0) {
    savePoints.push('awakening');
  }

  return {
    currentRoom,
    unlockedAbilities,
    bossDefeated: Boolean(progress.bossDefeated),
    musicianFreed: Boolean(progress.musicianFreed),
    savePoints,
    health,
    maxHealth,
  };
}

export function createInitialProgress(overrides: Partial<GameProgress> = {}): GameProgress {
  return normalizeGameProgress({
    currentRoom: 'awakening',
    unlockedAbilities: ['windSlice'],
    bossDefeated: false,
    musicianFreed: false,
    savePoints: ['awakening'],
    health: GALE_START_HP,
    maxHealth: GALE_MAX_HP,
    ...overrides,
  });
}

export function unlockAbility(progress: GameProgress, ability: AbilityId): GameProgress {
  if (progress.unlockedAbilities.includes(ability)) {
    return normalizeGameProgress(progress);
  }

  return normalizeGameProgress({
    ...progress,
    unlockedAbilities: [...progress.unlockedAbilities, ability],
  });
}

export function activateSavePoint(progress: GameProgress, roomId: RoomId = progress.currentRoom): GameProgress {
  if (progress.savePoints.includes(roomId)) {
    return normalizeGameProgress(progress);
  }

  return normalizeGameProgress({
    ...progress,
    savePoints: [...progress.savePoints, roomId],
  });
}

export function attemptRoomTransition(
  progress: GameProgress,
  tileX: number,
  tileY: number,
): TransitionAttemptResult {
  const normalizedProgress = normalizeGameProgress(progress);
  const fromRoom = normalizedProgress.currentRoom;
  const transition = getTransitionAt(fromRoom, tileX, tileY);

  if (transition === null) {
    return {
      transitioned: false,
      reason: 'noTransition',
      fromRoom,
      progress: normalizedProgress,
    };
  }

  const requiredAbility = getRequiredAbilityForTransition(fromRoom, transition.toRoom);
  if (requiredAbility !== null && !normalizedProgress.unlockedAbilities.includes(requiredAbility)) {
    return {
      transitioned: false,
      reason: 'missingAbility',
      fromRoom,
      toRoom: transition.toRoom,
      toX: transition.toX,
      toY: transition.toY,
      requiredAbility,
      progress: normalizedProgress,
    };
  }

  const nextProgress = normalizeGameProgress({
    ...normalizedProgress,
    currentRoom: transition.toRoom,
  });

  return {
    transitioned: true,
    reason: 'transitioned',
    fromRoom,
    toRoom: transition.toRoom,
    toX: transition.toX,
    toY: transition.toY,
    progress: nextProgress,
  };
}

export function getArtifactAt(roomId: RoomId, tileX: number, tileY: number): Artifact | null {
  const entries = Object.entries(ARTIFACT_PLACEMENTS) as [Artifact, ArtifactPlacement][];

  for (const [artifact, placement] of entries) {
    if (placement.roomId === roomId && placement.x === tileX && placement.y === tileY) {
      return artifact;
    }
  }

  return null;
}

export function getArtifactPlacement(artifact: Artifact): ArtifactPlacement {
  const placement = ARTIFACT_PLACEMENTS[artifact];
  return {
    artifact: placement.artifact,
    roomId: placement.roomId,
    x: placement.x,
    y: placement.y,
  };
}

export function getDialogueTriggersForRoom(roomId: RoomId): DialogueTrigger[] {
  return DIALOGUE_BY_ROOM[roomId].map(cloneDialogueTrigger);
}

export function getDialogueTrigger(triggerId: string): DialogueTrigger | null {
  const trigger = DIALOGUE_TRIGGERS.find((entry) => entry.id === triggerId);
  return trigger ? cloneDialogueTrigger(trigger) : null;
}

export function serializeGameProgress(progress: GameProgress): string {
  const envelope = {
    version: SAVE_VERSION,
    progress: normalizeGameProgress(progress),
  };

  return JSON.stringify(envelope);
}

export function deserializeGameProgress(serialized: string): GameProgress {
  let parsed: unknown;

  try {
    parsed = JSON.parse(serialized);
  } catch {
    throw new Error('Invalid save payload: expected valid JSON.');
  }

  if (!isRecord(parsed)) {
    throw new Error('Invalid save payload: expected an object.');
  }

  const hasProgress = Object.prototype.hasOwnProperty.call(parsed, 'progress');
  const hasVersion = Object.prototype.hasOwnProperty.call(parsed, 'version');

  if (hasProgress || hasVersion) {
    if (hasVersion && parsed.version !== SAVE_VERSION) {
      throw new Error(`Unsupported save version: ${String(parsed.version)}.`);
    }

    if (!hasProgress || !isRecord(parsed.progress)) {
      throw new Error('Invalid save payload: "progress" must be an object.');
    }

    return normalizeGameProgress(parsed.progress as Partial<GameProgress>);
  }

  return normalizeGameProgress(parsed as Partial<GameProgress>);
}

export default MAIN_LEVEL_DEFINITION;
