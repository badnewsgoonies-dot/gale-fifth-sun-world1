import { describe, expect, it } from 'vitest';
import { TEXTURE_KEYS } from '../../src/render/textureKeys';
import { tileTextureForType, tileTintForType } from '../../src/render/tileVisuals';

describe('tile visual mapping', () => {
  it('does not render a texture for empty tiles', () => {
    expect(tileTextureForType('empty', null, null)).toBeNull();
  });

  it('uses grass texture for top-facing solid surfaces', () => {
    expect(tileTextureForType('solid', 'empty', 'solid')).toBe(TEXTURE_KEYS.tileGrass);
  });

  it('uses stone texture for buried solid tiles', () => {
    expect(tileTextureForType('solid', 'solid', 'solid')).toBe(TEXTURE_KEYS.tileStone);
  });

  it('uses waterfall texture when water has empty space below', () => {
    expect(tileTextureForType('water', 'water', 'empty')).toBe(TEXTURE_KEYS.tileWaterfall);
  });

  it('uses still water texture when water is supported from below', () => {
    expect(tileTextureForType('water', 'water', 'solid')).toBe(TEXTURE_KEYS.tileWater);
  });

  it('maps one-way tiles to flower tiles for readability', () => {
    expect(tileTextureForType('oneWay', 'empty', 'empty')).toBe(TEXTURE_KEYS.tileFlower);
  });

  it('maps special interaction tiles to flower or stone textures', () => {
    expect(tileTextureForType('savePoint', 'empty', 'solid')).toBe(TEXTURE_KEYS.tileFlower);
    expect(tileTextureForType('artifact', 'empty', 'solid')).toBe(TEXTURE_KEYS.tileFlower);
    expect(tileTextureForType('bossDoor', 'solid', 'solid')).toBe(TEXTURE_KEYS.tileStone);
  });

  it('returns no tint for common walkable tiles', () => {
    expect(tileTintForType('solid')).toBeNull();
    expect(tileTintForType('water')).toBeNull();
    expect(tileTintForType('oneWay')).toBeNull();
  });

  it('returns distinct tints for hazard and key interactables', () => {
    expect(tileTintForType('spike')).toBe(0xc4d7e3);
    expect(tileTintForType('savePoint')).toBe(0xffeb99);
    expect(tileTintForType('artifact')).toBe(0xffd389);
    expect(tileTintForType('bossDoor')).toBe(0xbf8a63);
  });
});
