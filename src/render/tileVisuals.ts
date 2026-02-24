import { TEXTURE_KEYS } from './textureKeys';
import type { TileType } from '../shared/types';

const WATERFALL_ELIGIBLE_TILE: TileType = 'water';

export const tileTextureForType = (
  tile: TileType,
  tileAbove: TileType | null,
  tileBelow: TileType | null,
): string | null => {
  if (tile === 'empty') {
    return null;
  }

  if (tile === 'solid') {
    return tileAbove === 'empty' || tileAbove === null
      ? TEXTURE_KEYS.tileGrass
      : TEXTURE_KEYS.tileStone;
  }

  if (tile === WATERFALL_ELIGIBLE_TILE) {
    return tileBelow === 'empty' || tileBelow === null
      ? TEXTURE_KEYS.tileWaterfall
      : TEXTURE_KEYS.tileWater;
  }

  if (tile === 'oneWay' || tile === 'savePoint' || tile === 'artifact') {
    return TEXTURE_KEYS.tileFlower;
  }

  if (tile === 'spike') {
    return TEXTURE_KEYS.tileStone;
  }

  if (tile === 'bossDoor') {
    return TEXTURE_KEYS.tileStone;
  }

  return TEXTURE_KEYS.tileStone;
};

export const tileTintForType = (tile: TileType): number | null => {
  if (tile === 'spike') {
    return 0xc4d7e3;
  }

  if (tile === 'savePoint') {
    return 0xffeb99;
  }

  if (tile === 'artifact') {
    return 0xffd389;
  }

  if (tile === 'bossDoor') {
    return 0xbf8a63;
  }

  return null;
};
