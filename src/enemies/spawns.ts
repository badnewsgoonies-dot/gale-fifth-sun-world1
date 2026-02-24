import type { RoomId } from '../shared/types';
import { createEnemyState } from './stateMachine';
import type { EnemySpawnTemplate, EnemyState, RoomSpawnTable } from './types';

const ROOM_IDS: readonly RoomId[] = [
  'awakening',
  'flowerBridge',
  'waterfallClimb',
  'shrine',
  'canopyCrossing',
  'templeApproach',
  'bossArena',
];

const cloneTemplate = (template: EnemySpawnTemplate): EnemySpawnTemplate => ({
  spawnId: template.spawnId,
  enemyId: template.enemyId,
  x: template.x,
  y: template.y,
  patrolRadius: template.patrolRadius,
  direction: template.direction,
});

const cloneRoomSpawnTable = (table: RoomSpawnTable): RoomSpawnTable => {
  const cloned = {} as Record<RoomId, EnemySpawnTemplate[]>;

  for (const roomId of ROOM_IDS) {
    cloned[roomId] = table[roomId].map(cloneTemplate);
  }

  return cloned;
};

export const DEFAULT_ROOM_SPAWNS: RoomSpawnTable = {
  awakening: [
    { spawnId: 'awakening-petal-1', enemyId: 'petalSprite', x: 160, y: 224, patrolRadius: 36 },
  ],
  flowerBridge: [
    { spawnId: 'flower-bridge-petal-1', enemyId: 'petalSprite', x: 220, y: 224, patrolRadius: 40 },
    { spawnId: 'flower-bridge-vine-1', enemyId: 'vineLasher', x: 360, y: 208 },
  ],
  waterfallClimb: [
    { spawnId: 'waterfall-hummingbird-1', enemyId: 'hummingbird', x: 180, y: 150, patrolRadius: 60 },
    { spawnId: 'waterfall-petal-1', enemyId: 'petalSprite', x: 320, y: 224, patrolRadius: 24 },
  ],
  shrine: [
    { spawnId: 'shrine-sentinel-1', enemyId: 'stoneSentinel', x: 260, y: 224, patrolRadius: 52 },
    { spawnId: 'shrine-vine-1', enemyId: 'vineLasher', x: 120, y: 200 },
  ],
  canopyCrossing: [
    { spawnId: 'canopy-hummingbird-1', enemyId: 'hummingbird', x: 260, y: 138, patrolRadius: 72 },
    { spawnId: 'canopy-sentinel-1', enemyId: 'stoneSentinel', x: 380, y: 224, patrolRadius: 44 },
    { spawnId: 'canopy-petal-1', enemyId: 'petalSprite', x: 120, y: 224, patrolRadius: 30 },
  ],
  templeApproach: [
    { spawnId: 'approach-sentinel-1', enemyId: 'stoneSentinel', x: 200, y: 224, patrolRadius: 38 },
    { spawnId: 'approach-vine-1', enemyId: 'vineLasher', x: 300, y: 210 },
    { spawnId: 'approach-hummingbird-1', enemyId: 'hummingbird', x: 420, y: 148, patrolRadius: 80 },
  ],
  bossArena: [
    { spawnId: 'boss-xochipilli', enemyId: 'xochipilli', x: 320, y: 180 },
  ],
};

export class RoomSpawnManager {
  private readonly spawnTable: RoomSpawnTable;

  private readonly defeatedSpawnIdsByRoom = new Map<RoomId, Set<string>>();

  constructor(spawnTable: RoomSpawnTable = DEFAULT_ROOM_SPAWNS) {
    this.spawnTable = cloneRoomSpawnTable(spawnTable);
  }

  getSpawnTemplates(roomId: RoomId): EnemySpawnTemplate[] {
    return this.spawnTable[roomId].map(cloneTemplate);
  }

  spawnRoom(roomId: RoomId): EnemyState[] {
    const defeated = this.defeatedSpawnIdsByRoom.get(roomId) ?? new Set<string>();

    return this.spawnTable[roomId]
      .filter((template) => !defeated.has(template.spawnId))
      .map((template) =>
        createEnemyState(template.enemyId, {
          id: `${roomId}:${template.spawnId}`,
          spawnId: template.spawnId,
          x: template.x,
          y: template.y,
          patrolRadius: template.patrolRadius,
          direction: template.direction,
        }),
      );
  }

  markDefeated(roomId: RoomId, spawnId: string): void {
    if (!this.defeatedSpawnIdsByRoom.has(roomId)) {
      this.defeatedSpawnIdsByRoom.set(roomId, new Set<string>());
    }

    this.defeatedSpawnIdsByRoom.get(roomId)?.add(spawnId);
  }

  markEnemyDefeated(enemyState: EnemyState, roomId: RoomId): void {
    if (enemyState.spawnId) {
      this.markDefeated(roomId, enemyState.spawnId);
    }
  }

  getRemainingSpawnCount(roomId: RoomId): number {
    const defeated = this.defeatedSpawnIdsByRoom.get(roomId);
    if (!defeated) {
      return this.spawnTable[roomId].length;
    }

    return this.spawnTable[roomId].filter((template) => !defeated.has(template.spawnId)).length;
  }

  isRoomCleared(roomId: RoomId): boolean {
    return this.getRemainingSpawnCount(roomId) === 0;
  }

  resetRoom(roomId: RoomId): void {
    this.defeatedSpawnIdsByRoom.delete(roomId);
  }

  resetAllRooms(): void {
    this.defeatedSpawnIdsByRoom.clear();
  }
}

export const getDefaultRoomSpawns = (): RoomSpawnTable => cloneRoomSpawnTable(DEFAULT_ROOM_SPAWNS);
