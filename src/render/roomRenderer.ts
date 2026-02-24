import Phaser from 'phaser';
import { TILE_SIZE } from '../shared/constants';
import type { RoomDef, TileType } from '../shared/types';
import { tileTextureForType, tileTintForType } from './tileVisuals';

export interface RoomPixelSize {
  width: number;
  height: number;
}

export interface RenderedRoom {
  tiles: Phaser.GameObjects.Image[];
  pixelSize: RoomPixelSize;
}

const getTile = (room: RoomDef, x: number, y: number): TileType | null => {
  if (y < 0 || y >= room.height || x < 0 || x >= room.width) {
    return null;
  }

  return room.tiles[y][x];
};

export const getRoomPixelSize = (room: Pick<RoomDef, 'width' | 'height'>, tileSize = TILE_SIZE): RoomPixelSize => ({
  width: room.width * tileSize,
  height: room.height * tileSize,
});

export const renderRoomTiles = (
  scene: Phaser.Scene,
  room: RoomDef,
  parentContainer?: Phaser.GameObjects.Container,
): RenderedRoom => {
  const tiles: Phaser.GameObjects.Image[] = [];
  const pixelSize = getRoomPixelSize(room);

  for (let y = 0; y < room.height; y += 1) {
    for (let x = 0; x < room.width; x += 1) {
      const tile = room.tiles[y][x];
      const texture = tileTextureForType(tile, getTile(room, x, y - 1), getTile(room, x, y + 1));
      if (texture === null) {
        continue;
      }

      const image = scene.add
        .image(
          x * TILE_SIZE + TILE_SIZE / 2,
          y * TILE_SIZE + TILE_SIZE / 2,
          texture,
        )
        .setDisplaySize(TILE_SIZE, TILE_SIZE)
        .setOrigin(0.5)
        .setDepth(0);

      const tint = tileTintForType(tile);
      if (tint !== null) {
        image.setTint(tint);
      }

      if (tile === 'water') {
        image.setAlpha(0.9);
      }

      if (parentContainer) {
        parentContainer.add(image);
      }

      tiles.push(image);
    }
  }

  return {
    tiles,
    pixelSize,
  };
};
