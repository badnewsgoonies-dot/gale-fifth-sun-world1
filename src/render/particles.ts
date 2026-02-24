import Phaser from 'phaser';
import { TEXTURE_KEYS } from './textureKeys';
import type { RoomPixelSize } from './roomRenderer';

export interface GameplayParticles {
  windSlice: Phaser.GameObjects.Particles.ParticleEmitter;
  dash: Phaser.GameObjects.Particles.ParticleEmitter;
  petals: Phaser.GameObjects.Particles.ParticleEmitter;
  waterfall: Phaser.GameObjects.Particles.ParticleEmitter;
  hitSparks: Phaser.GameObjects.Particles.ParticleEmitter;
}

const withDepth = (
  emitter: Phaser.GameObjects.Particles.ParticleEmitter,
  depth: number,
): Phaser.GameObjects.Particles.ParticleEmitter => {
  emitter.setDepth(depth);
  return emitter;
};

export const createGameplayParticles = (
  scene: Phaser.Scene,
  roomSize: RoomPixelSize,
): GameplayParticles => {
  const petals = withDepth(
    scene.add.particles(0, 0, TEXTURE_KEYS.particlePetal, {
      x: { min: 0, max: roomSize.width },
      y: { min: -10, max: 0 },
      speedX: { min: -20, max: 25 },
      speedY: { min: 22, max: 58 },
      lifespan: { min: 2200, max: 3000 },
      quantity: 1,
      frequency: 400,
      alpha: { start: 0.78, end: 0.1 },
      scale: { start: 0.95, end: 0.25 },
    }),
    2,
  );

  const waterfall = withDepth(
    scene.add.particles(roomSize.width * 0.1, roomSize.height * 0.55, TEXTURE_KEYS.particleWater, {
      x: { min: -6, max: 6 },
      y: { min: -50, max: 24 },
      speedY: { min: 120, max: 220 },
      speedX: { min: -14, max: 14 },
      lifespan: { min: 380, max: 650 },
      quantity: 2,
      frequency: 80,
      scale: { start: 0.7, end: 0.15 },
      alpha: { start: 0.75, end: 0 },
      blendMode: Phaser.BlendModes.SCREEN,
    }),
    3,
  );

  const windSlice = withDepth(
    scene.add.particles(0, 0, TEXTURE_KEYS.particleWind, {
      speedX: { min: 120, max: 280 },
      speedY: { min: -35, max: 35 },
      lifespan: { min: 220, max: 360 },
      quantity: 0,
      frequency: -1,
      scale: { start: 0.95, end: 0.1 },
      alpha: { start: 0.9, end: 0 },
      blendMode: Phaser.BlendModes.ADD,
    }),
    30,
  );

  const dash = withDepth(
    scene.add.particles(0, 0, TEXTURE_KEYS.particleDash, {
      speed: { min: 100, max: 220 },
      angle: { min: 150, max: 210 },
      lifespan: { min: 180, max: 280 },
      quantity: 0,
      frequency: -1,
      scale: { start: 0.95, end: 0.05 },
      alpha: { start: 0.85, end: 0 },
      blendMode: Phaser.BlendModes.ADD,
    }),
    30,
  );

  const hitSparks = withDepth(
    scene.add.particles(0, 0, TEXTURE_KEYS.particleHit, {
      speed: { min: 80, max: 260 },
      angle: { min: 0, max: 360 },
      lifespan: { min: 120, max: 230 },
      quantity: 0,
      frequency: -1,
      scale: { start: 0.9, end: 0.15 },
      alpha: { start: 0.95, end: 0 },
      blendMode: Phaser.BlendModes.ADD,
    }),
    31,
  );

  return {
    windSlice,
    dash,
    petals,
    waterfall,
    hitSparks,
  };
};

export const emitWindSliceParticles = (
  particles: GameplayParticles,
  x: number,
  y: number,
  facing: -1 | 1,
): void => {
  particles.windSlice.explode(16, x + facing * 18, y - 2);
};

export const emitDashParticles = (
  particles: GameplayParticles,
  x: number,
  y: number,
): void => {
  particles.dash.explode(18, x, y);
};

export const emitHitSparks = (
  particles: GameplayParticles,
  x: number,
  y: number,
): void => {
  particles.hitSparks.explode(14, x, y);
};

export const destroyGameplayParticles = (particles: GameplayParticles): void => {
  particles.windSlice.destroy();
  particles.dash.destroy();
  particles.petals.destroy();
  particles.waterfall.destroy();
  particles.hitSparks.destroy();
};
