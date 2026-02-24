import { TILE_SIZE } from '../shared/constants';
import type { RoomDef, RoomId } from '../shared/types';

export interface TilePoint {
  x: number;
  y: number;
}

export interface WorldPoint {
  x: number;
  y: number;
}

export interface WorldSize {
  width: number;
  height: number;
}

const ROOM_LABELS: Record<RoomId, string> = {
  awakening: 'Awakening',
  flowerBridge: 'Flower Bridge',
  waterfallClimb: 'Waterfall Climb',
  shrine: 'Shrine',
  canopyCrossing: 'Canopy Crossing',
  templeApproach: 'Temple Approach',
  bossArena: 'Boss Arena',
};

const clamp = (value: number, min: number, max: number): number => Math.min(max, Math.max(min, value));

export const getRoomWorldSize = (room: Pick<RoomDef, 'width' | 'height'>, tileSize = TILE_SIZE): WorldSize => ({
  width: room.width * tileSize,
  height: room.height * tileSize,
});

export const tileToWorldCenter = (tile: TilePoint, tileSize = TILE_SIZE): WorldPoint => ({
  x: tile.x * tileSize + tileSize / 2,
  y: tile.y * tileSize + tileSize / 2,
});

export const worldToTile = (position: WorldPoint, tileSize = TILE_SIZE): TilePoint => ({
  x: Math.floor(position.x / tileSize),
  y: Math.floor(position.y / tileSize),
});

export const clampWorldPositionToRoom = (
  position: WorldPoint,
  room: Pick<RoomDef, 'width' | 'height'>,
  tileSize = TILE_SIZE,
): WorldPoint => {
  const worldSize = getRoomWorldSize(room, tileSize);
  return {
    x: clamp(position.x, tileSize / 2, worldSize.width - tileSize / 2),
    y: clamp(position.y, tileSize / 2, worldSize.height - tileSize / 2),
  };
};

export const defaultGaleSpawnTile = (room: Pick<RoomDef, 'width' | 'height'>): TilePoint => ({
  x: 2,
  y: Math.max(1, room.height - 2),
});

export const formatRoomLabel = (roomId: RoomId): string => ROOM_LABELS[roomId];
