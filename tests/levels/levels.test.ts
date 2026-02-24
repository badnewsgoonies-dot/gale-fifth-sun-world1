import { describe, expect, it } from 'vitest';

import { ROOM_MAX_HEIGHT, ROOM_MAX_WIDTH } from '../../src/shared/constants';
import type { AbilityId, GameProgress, RoomId, TileType } from '../../src/shared/types';
import {
  ARTIFACT_PLACEMENTS,
  DIALOGUE_TRIGGERS,
  LEVEL_ROOMS,
  MAIN_LEVEL_DEFINITION,
  ROOM_IDS,
  TRANSITION_GATES,
  activateSavePoint,
  attemptRoomTransition,
  canUseTransition,
  checkTransition,
  createInitialProgress,
  deserializeGameProgress,
  getArtifactAt,
  getArtifactPlacement,
  getDialogueTrigger,
  getDialogueTriggersForRoom,
  getRequiredAbilityForTransition,
  getRoom,
  getRooms,
  getTransitionAt,
  isAbilityId,
  isRoomId,
  normalizeGameProgress,
  serializeGameProgress,
  unlockAbility,
} from '../../src/levels/index';

function countTileType(tiles: TileType[][], tileType: TileType): number {
  return tiles.reduce((total, row) => {
    return total + row.filter((tile) => tile === tileType).length;
  }, 0);
}

function findTransition(fromRoom: RoomId, toRoom: RoomId): { x: number; y: number } {
  const transition = LEVEL_ROOMS[fromRoom].transitions.find((entry) => entry.toRoom === toRoom);
  if (!transition) {
    throw new Error(`Transition ${fromRoom} -> ${toRoom} does not exist.`);
  }

  return { x: transition.x, y: transition.y };
}

describe('level definitions', () => {
  it('defines exactly seven room ids', () => {
    expect(ROOM_IDS).toHaveLength(7);
    expect(new Set(ROOM_IDS).size).toBe(7);
  });

  it('has a room object for every room id', () => {
    for (const roomId of ROOM_IDS) {
      expect(LEVEL_ROOMS[roomId].id).toBe(roomId);
    }
  });

  it('keeps every room within shared max dimensions', () => {
    for (const roomId of ROOM_IDS) {
      const room = LEVEL_ROOMS[roomId];
      expect(room.width).toBeGreaterThan(0);
      expect(room.height).toBeGreaterThan(0);
      expect(room.width).toBeLessThanOrEqual(ROOM_MAX_WIDTH);
      expect(room.height).toBeLessThanOrEqual(ROOM_MAX_HEIGHT);
    }
  });

  it('keeps tile grid dimensions consistent with room width/height', () => {
    for (const roomId of ROOM_IDS) {
      const room = LEVEL_ROOMS[roomId];
      expect(room.tiles).toHaveLength(room.height);
      for (const row of room.tiles) {
        expect(row).toHaveLength(room.width);
      }
    }
  });

  it('has at least one enemy spawn in every room', () => {
    for (const roomId of ROOM_IDS) {
      expect(LEVEL_ROOMS[roomId].spawns.length).toBeGreaterThan(0);
    }
  });

  it('has transitions that always target valid room ids', () => {
    for (const roomId of ROOM_IDS) {
      for (const transition of LEVEL_ROOMS[roomId].transitions) {
        expect(isRoomId(transition.toRoom)).toBe(true);
      }
    }
  });

  it('forms a connected room graph from awakening', () => {
    const visited = new Set<RoomId>();
    const queue: RoomId[] = ['awakening'];

    while (queue.length > 0) {
      const next = queue.shift();
      if (!next || visited.has(next)) {
        continue;
      }

      visited.add(next);
      for (const transition of LEVEL_ROOMS[next].transitions) {
        if (!visited.has(transition.toRoom)) {
          queue.push(transition.toRoom);
        }
      }
    }

    expect(visited.size).toBe(ROOM_IDS.length);
  });

  it('places the artifact tile in shrine', () => {
    const placement = ARTIFACT_PLACEMENTS.ehecatlMaskFragment;
    expect(placement.roomId).toBe('shrine');
    expect(LEVEL_ROOMS.shrine.tiles[placement.y][placement.x]).toBe('artifact');
  });

  it('places xochipilli spawn in boss arena', () => {
    expect(LEVEL_ROOMS.bossArena.spawns.some((spawn) => spawn.enemyId === 'xochipilli')).toBe(true);
  });

  it('includes at least one save point tile in the world', () => {
    const saveTileCount = ROOM_IDS.reduce((total, roomId) => {
      return total + countTileType(LEVEL_ROOMS[roomId].tiles, 'savePoint');
    }, 0);

    expect(saveTileCount).toBeGreaterThan(0);
  });

  it('returns cloned room data from getRoom', () => {
    const room = getRoom('awakening');
    room.tiles[0][0] = 'spike';

    expect(LEVEL_ROOMS.awakening.tiles[0][0]).not.toBe('spike');
  });

  it('returns all seven rooms from getRooms', () => {
    expect(getRooms()).toHaveLength(7);
  });

  it('exports the main level definition with awakening start', () => {
    expect(MAIN_LEVEL_DEFINITION.startRoom).toBe('awakening');
    expect(MAIN_LEVEL_DEFINITION.rooms).toBe(LEVEL_ROOMS);
  });
});

describe('transition and gate logic', () => {
  it('finds awakening right-edge transition to flowerBridge', () => {
    const transition = getTransitionAt('awakening', LEVEL_ROOMS.awakening.width - 1, 4);
    expect(transition?.toRoom).toBe('flowerBridge');
  });

  it('returns null when no transition exists at tile', () => {
    expect(getTransitionAt('awakening', 5, 5)).toBeNull();
  });

  it('marks flowerBridge -> canopyCrossing as dash-gated', () => {
    expect(getRequiredAbilityForTransition('flowerBridge', 'canopyCrossing')).toBe('dash');
  });

  it('does not gate canopyCrossing -> flowerBridge return path', () => {
    expect(getRequiredAbilityForTransition('canopyCrossing', 'flowerBridge')).toBeNull();
  });

  it('checks transition use as false without required dash', () => {
    const progress = createInitialProgress({ unlockedAbilities: ['windSlice'] });
    expect(canUseTransition(progress, 'flowerBridge', 'canopyCrossing')).toBe(false);
  });

  it('checks transition use as true when dash is unlocked', () => {
    const progress = createInitialProgress({ unlockedAbilities: ['windSlice', 'dash'] });
    expect(canUseTransition(progress, 'flowerBridge', 'canopyCrossing')).toBe(true);
  });

  it('reports gate requirement via checkTransition', () => {
    const gateTile = findTransition('flowerBridge', 'canopyCrossing');
    const progress = createInitialProgress({ currentRoom: 'flowerBridge' });

    const result = checkTransition(progress, 'flowerBridge', gateTile.x, gateTile.y);
    expect(result.allowed).toBe(false);
    expect(result.requiredAbility).toBe('dash');
    expect(result.transition?.toRoom).toBe('canopyCrossing');
  });

  it('allows gated transition after dash unlock', () => {
    const gateTile = findTransition('flowerBridge', 'canopyCrossing');
    const progress = createInitialProgress({
      currentRoom: 'flowerBridge',
      unlockedAbilities: ['windSlice', 'dash'],
    });

    const result = checkTransition(progress, 'flowerBridge', gateTile.x, gateTile.y);
    expect(result.allowed).toBe(true);
    expect(result.requiredAbility).toBe('dash');
  });

  it('keeps progress unchanged when attempting transition from non-exit tile', () => {
    const progress = createInitialProgress();
    const result = attemptRoomTransition(progress, 5, 5);

    expect(result.transitioned).toBe(false);
    expect(result.reason).toBe('noTransition');
    expect(result.progress.currentRoom).toBe('awakening');
  });

  it('blocks flowerBridge -> canopyCrossing without dash', () => {
    const gateTile = findTransition('flowerBridge', 'canopyCrossing');
    const progress = createInitialProgress({
      currentRoom: 'flowerBridge',
      unlockedAbilities: ['windSlice'],
    });

    const result = attemptRoomTransition(progress, gateTile.x, gateTile.y);
    expect(result.transitioned).toBe(false);
    expect(result.reason).toBe('missingAbility');
    expect(result.requiredAbility).toBe('dash');
    expect(result.progress.currentRoom).toBe('flowerBridge');
  });

  it('moves to canopyCrossing when dash is available', () => {
    const gateTile = findTransition('flowerBridge', 'canopyCrossing');
    const progress = createInitialProgress({
      currentRoom: 'flowerBridge',
      unlockedAbilities: ['windSlice', 'dash'],
    });

    const result = attemptRoomTransition(progress, gateTile.x, gateTile.y);
    expect(result.transitioned).toBe(true);
    expect(result.reason).toBe('transitioned');
    expect(result.toRoom).toBe('canopyCrossing');
    expect(result.progress.currentRoom).toBe('canopyCrossing');
  });

  it('can transition awakening -> flowerBridge -> awakening', () => {
    const toFlowerTile = findTransition('awakening', 'flowerBridge');
    const first = attemptRoomTransition(createInitialProgress(), toFlowerTile.x, toFlowerTile.y);

    expect(first.transitioned).toBe(true);
    expect(first.progress.currentRoom).toBe('flowerBridge');

    const toAwakeningTile = findTransition('flowerBridge', 'awakening');
    const second = attemptRoomTransition(first.progress, toAwakeningTile.x, toAwakeningTile.y);

    expect(second.transitioned).toBe(true);
    expect(second.progress.currentRoom).toBe('awakening');
  });

  it('has transition gate entries with valid abilities', () => {
    for (const gate of TRANSITION_GATES) {
      expect(isAbilityId(gate.requiredAbility)).toBe(true);
    }
  });
});

describe('progress and save system', () => {
  it('creates initial progress defaults', () => {
    const progress = createInitialProgress();

    expect(progress.currentRoom).toBe('awakening');
    expect(progress.unlockedAbilities).toContain('windSlice');
    expect(progress.savePoints).toContain('awakening');
    expect(progress.health).toBeGreaterThan(0);
    expect(progress.maxHealth).toBeGreaterThanOrEqual(progress.health);
  });

  it('normalizes health and maxHealth bounds', () => {
    const progress = normalizeGameProgress({
      health: 500,
      maxHealth: 80,
    });

    expect(progress.maxHealth).toBe(80);
    expect(progress.health).toBe(80);
  });

  it('ensures windSlice is always present after normalization', () => {
    const progress = normalizeGameProgress({
      unlockedAbilities: ['dash'],
    });

    expect(progress.unlockedAbilities).toContain('windSlice');
    expect(progress.unlockedAbilities).toContain('dash');
  });

  it('filters invalid room ids and abilities during normalization', () => {
    const progress = normalizeGameProgress({
      unlockedAbilities: ['dash', 'dash', 'bogus' as AbilityId],
      savePoints: ['awakening', 'bad-room' as RoomId],
    });

    expect(progress.unlockedAbilities).toEqual(['windSlice', 'dash']);
    expect(progress.savePoints).toEqual(['awakening']);
  });

  it('adds save point once and does not duplicate', () => {
    const progress = createInitialProgress({ currentRoom: 'flowerBridge' });
    const first = activateSavePoint(progress);
    const second = activateSavePoint(first, 'flowerBridge');

    expect(first.savePoints).toContain('flowerBridge');
    expect(second.savePoints.filter((roomId) => roomId === 'flowerBridge')).toHaveLength(1);
  });

  it('unlocks dash once and keeps list unique', () => {
    const progress = createInitialProgress();
    const first = unlockAbility(progress, 'dash');
    const second = unlockAbility(first, 'dash');

    expect(first.unlockedAbilities).toContain('dash');
    expect(second.unlockedAbilities.filter((ability) => ability === 'dash')).toHaveLength(1);
  });

  it('serializes and deserializes progress with round-trip stability', () => {
    const progress = createInitialProgress({
      currentRoom: 'templeApproach',
      unlockedAbilities: ['windSlice', 'dash'],
      savePoints: ['awakening', 'flowerBridge', 'templeApproach'],
      health: 67,
      maxHealth: 120,
    });

    const serialized = serializeGameProgress(progress);
    const restored = deserializeGameProgress(serialized);

    expect(restored).toEqual(normalizeGameProgress(progress));
  });

  it('deserializes legacy raw progress objects', () => {
    const legacy = JSON.stringify({
      currentRoom: 'shrine',
      unlockedAbilities: ['windSlice'],
      savePoints: ['awakening', 'shrine'],
      health: 50,
      maxHealth: 100,
      bossDefeated: false,
      musicianFreed: true,
    } satisfies GameProgress);

    const restored = deserializeGameProgress(legacy);
    expect(restored.currentRoom).toBe('shrine');
    expect(restored.musicianFreed).toBe(true);
  });

  it('throws on invalid JSON during deserialize', () => {
    expect(() => deserializeGameProgress('{this is not valid json')).toThrowError('Invalid save payload: expected valid JSON.');
  });

  it('throws when payload is not an object', () => {
    expect(() => deserializeGameProgress('"hello"')).toThrowError('Invalid save payload: expected an object.');
  });

  it('throws when save version is unsupported', () => {
    const payload = JSON.stringify({
      version: 99,
      progress: createInitialProgress(),
    });

    expect(() => deserializeGameProgress(payload)).toThrowError('Unsupported save version: 99.');
  });

  it('throws when progress field is missing in versioned save', () => {
    const payload = JSON.stringify({ version: 1 });
    expect(() => deserializeGameProgress(payload)).toThrowError('Invalid save payload: "progress" must be an object.');
  });
});

describe('artifact and dialogue triggers', () => {
  it('returns ehecatl mask fragment at shrine artifact location', () => {
    const placement = getArtifactPlacement('ehecatlMaskFragment');
    expect(getArtifactAt(placement.roomId, placement.x, placement.y)).toBe('ehecatlMaskFragment');
  });

  it('returns null when querying artifact at wrong room or tile', () => {
    const placement = getArtifactPlacement('ehecatlMaskFragment');
    expect(getArtifactAt('awakening', placement.x, placement.y)).toBeNull();
    expect(getArtifactAt(placement.roomId, placement.x + 1, placement.y)).toBeNull();
  });

  it('registers at least one dialogue trigger per room', () => {
    for (const roomId of ROOM_IDS) {
      expect(getDialogueTriggersForRoom(roomId).length).toBeGreaterThan(0);
    }
  });

  it('returns cloned dialogue trigger data', () => {
    const original = getDialogueTriggersForRoom('awakening');
    original[0].lines[0].text = 'changed';

    const fresh = getDialogueTriggersForRoom('awakening');
    expect(fresh[0].lines[0].text).not.toBe('changed');
  });

  it('looks up dialogue trigger by id', () => {
    const trigger = getDialogueTrigger('bossArena-intro');

    expect(trigger?.roomId).toBe('bossArena');
    expect(trigger?.lines.some((line) => line.speaker === 'xochipilli')).toBe(true);
  });

  it('returns null for unknown dialogue trigger id', () => {
    expect(getDialogueTrigger('missing-trigger-id')).toBeNull();
  });

  it('contains shrine dialogue that references the fragment', () => {
    const shrineDialogue = getDialogueTriggersForRoom('shrine');
    const hasFragmentMention = shrineDialogue.some((trigger) => {
      return trigger.lines.some((line) => line.text.toLowerCase().includes('fragment'));
    });

    expect(hasFragmentMention).toBe(true);
  });

  it('exports dialogue trigger list for all rooms', () => {
    expect(DIALOGUE_TRIGGERS.length).toBeGreaterThanOrEqual(ROOM_IDS.length);
  });
});
