import { describe, expect, it } from 'vitest';
import {
  clampWorldPositionToRoom,
  defaultGaleSpawnTile,
  formatRoomLabel,
  getRoomWorldSize,
  tileToWorldCenter,
  worldToTile,
} from '../../src/scenes/sceneMath';

describe('scene math helpers', () => {
  const room = { width: 20, height: 12 };

  it('computes room world size from tile dimensions', () => {
    expect(getRoomWorldSize(room)).toEqual({ width: 640, height: 384 });
  });

  it('supports custom tile size for world size conversion', () => {
    expect(getRoomWorldSize(room, 16)).toEqual({ width: 320, height: 192 });
  });

  it('converts tile coordinates to centered world position', () => {
    expect(tileToWorldCenter({ x: 2, y: 5 })).toEqual({ x: 80, y: 176 });
  });

  it('converts world position to tile coordinates by flooring', () => {
    expect(worldToTile({ x: 95, y: 65 })).toEqual({ x: 2, y: 2 });
  });

  it('clamps world position against room minimum bounds', () => {
    expect(clampWorldPositionToRoom({ x: -10, y: -4 }, room)).toEqual({ x: 16, y: 16 });
  });

  it('clamps world position against room maximum bounds', () => {
    expect(clampWorldPositionToRoom({ x: 1000, y: 900 }, room)).toEqual({ x: 624, y: 368 });
  });

  it('preserves world position when already inside the room', () => {
    expect(clampWorldPositionToRoom({ x: 200, y: 100 }, room)).toEqual({ x: 200, y: 100 });
  });

  it('returns default Gale spawn near lower-left traversal lane', () => {
    expect(defaultGaleSpawnTile(room)).toEqual({ x: 2, y: 10 });
  });

  it('keeps Gale spawn y at least one tile when room is short', () => {
    expect(defaultGaleSpawnTile({ width: 10, height: 2 })).toEqual({ x: 2, y: 1 });
  });

  it('formats each room id into a readable label', () => {
    expect(formatRoomLabel('awakening')).toBe('Awakening');
    expect(formatRoomLabel('templeApproach')).toBe('Temple Approach');
    expect(formatRoomLabel('bossArena')).toBe('Boss Arena');
  });
});
