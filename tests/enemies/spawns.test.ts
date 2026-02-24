import { describe, expect, it } from 'vitest';

import {
  DEFAULT_ROOM_SPAWNS,
  RoomSpawnManager,
  getDefaultRoomSpawns,
} from '../../src/enemies';
import type { RoomSpawnTable } from '../../src/enemies';

describe('default room spawns', () => {
  it('includes all rooms in the table', () => {
    expect(Object.keys(DEFAULT_ROOM_SPAWNS).sort()).toEqual([
      'awakening',
      'bossArena',
      'canopyCrossing',
      'flowerBridge',
      'shrine',
      'templeApproach',
      'waterfallClimb',
    ]);
  });

  it('includes boss spawn in boss arena', () => {
    expect(DEFAULT_ROOM_SPAWNS.bossArena).toHaveLength(1);
    expect(DEFAULT_ROOM_SPAWNS.bossArena[0].enemyId).toBe('xochipilli');
  });

  it('returns a clone from getDefaultRoomSpawns', () => {
    const copy = getDefaultRoomSpawns();
    copy.awakening[0].x = 999;
    expect(DEFAULT_ROOM_SPAWNS.awakening[0].x).not.toBe(999);
  });
});

describe('RoomSpawnManager', () => {
  it('returns cloned templates', () => {
    const manager = new RoomSpawnManager();
    const templates = manager.getSpawnTemplates('flowerBridge');

    templates[0].x = -1;
    const templatesAgain = manager.getSpawnTemplates('flowerBridge');
    expect(templatesAgain[0].x).not.toBe(-1);
  });

  it('spawns all non-defeated enemies for a room', () => {
    const manager = new RoomSpawnManager();
    const spawned = manager.spawnRoom('shrine');

    expect(spawned).toHaveLength(DEFAULT_ROOM_SPAWNS.shrine.length);
    expect(spawned.map((enemy) => enemy.enemyId).sort()).toEqual(['stoneSentinel', 'vineLasher'].sort());
  });

  it('applies deterministic room-prefixed ids', () => {
    const manager = new RoomSpawnManager();
    const spawned = manager.spawnRoom('awakening');

    expect(spawned[0].id.startsWith('awakening:')).toBe(true);
  });

  it('marks a spawn as defeated and excludes it later', () => {
    const manager = new RoomSpawnManager();
    manager.markDefeated('flowerBridge', 'flower-bridge-petal-1');

    const spawned = manager.spawnRoom('flowerBridge');
    expect(spawned.some((enemy) => enemy.spawnId === 'flower-bridge-petal-1')).toBe(false);
  });

  it('markEnemyDefeated uses the enemy spawnId', () => {
    const manager = new RoomSpawnManager();
    const [spawnedEnemy] = manager.spawnRoom('awakening');

    manager.markEnemyDefeated(spawnedEnemy, 'awakening');

    const spawnedAgain = manager.spawnRoom('awakening');
    expect(spawnedAgain).toHaveLength(0);
  });

  it('tracks remaining spawn count per room', () => {
    const manager = new RoomSpawnManager();
    expect(manager.getRemainingSpawnCount('flowerBridge')).toBe(2);

    manager.markDefeated('flowerBridge', 'flower-bridge-petal-1');
    expect(manager.getRemainingSpawnCount('flowerBridge')).toBe(1);
  });

  it('reports room cleared when all spawns are defeated', () => {
    const manager = new RoomSpawnManager();
    manager.markDefeated('awakening', 'awakening-petal-1');

    expect(manager.isRoomCleared('awakening')).toBe(true);
  });

  it('reports room not cleared when at least one spawn remains', () => {
    const manager = new RoomSpawnManager();
    manager.markDefeated('flowerBridge', 'flower-bridge-petal-1');

    expect(manager.isRoomCleared('flowerBridge')).toBe(false);
  });

  it('resetRoom clears defeat tracking for one room', () => {
    const manager = new RoomSpawnManager();
    manager.markDefeated('awakening', 'awakening-petal-1');
    manager.resetRoom('awakening');

    expect(manager.getRemainingSpawnCount('awakening')).toBe(1);
  });

  it('resetAllRooms clears defeat tracking globally', () => {
    const manager = new RoomSpawnManager();
    manager.markDefeated('awakening', 'awakening-petal-1');
    manager.markDefeated('flowerBridge', 'flower-bridge-petal-1');
    manager.resetAllRooms();

    expect(manager.getRemainingSpawnCount('awakening')).toBe(1);
    expect(manager.getRemainingSpawnCount('flowerBridge')).toBe(2);
  });

  it('supports custom spawn tables', () => {
    const custom: RoomSpawnTable = {
      awakening: [{ spawnId: 'a1', enemyId: 'petalSprite', x: 0, y: 0 }],
      flowerBridge: [],
      waterfallClimb: [],
      shrine: [],
      canopyCrossing: [],
      templeApproach: [],
      bossArena: [{ spawnId: 'boss', enemyId: 'xochipilli', x: 10, y: 20 }],
    };

    const manager = new RoomSpawnManager(custom);
    const awakening = manager.spawnRoom('awakening');
    const bossArena = manager.spawnRoom('bossArena');

    expect(awakening).toHaveLength(1);
    expect(bossArena).toHaveLength(1);
    expect(bossArena[0].enemyId).toBe('xochipilli');
  });
});
