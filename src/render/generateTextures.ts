import Phaser from 'phaser';
import { TEXTURE_KEYS } from './textureKeys';

type GraphicsPainter = (graphics: Phaser.GameObjects.Graphics) => void;

interface GeneratedTextureSpec {
  key: string;
  width: number;
  height: number;
  draw: GraphicsPainter;
}

const makeTexture = (scene: Phaser.Scene, spec: GeneratedTextureSpec): void => {
  if (scene.textures.exists(spec.key)) {
    return;
  }

  const graphics = scene.add.graphics({ x: 0, y: 0 });
  graphics.setVisible(false);
  spec.draw(graphics);
  graphics.generateTexture(spec.key, spec.width, spec.height);
  graphics.destroy();
};

const textureSpecs: readonly GeneratedTextureSpec[] = [
  {
    key: TEXTURE_KEYS.gale,
    width: 32,
    height: 32,
    draw: (graphics) => {
      graphics.fillStyle(0x1fa96a, 1);
      graphics.fillRoundedRect(6, 5, 20, 22, 6);
      graphics.fillStyle(0x0f9d9e, 1);
      graphics.fillRect(8, 14, 16, 5);
      graphics.fillStyle(0xe6c467, 1);
      graphics.fillCircle(16, 9, 3);
      graphics.lineStyle(2, 0x0e4f40, 1);
      graphics.strokeRoundedRect(6, 5, 20, 22, 6);
    },
  },
  {
    key: TEXTURE_KEYS.enemyPetalSprite,
    width: 28,
    height: 28,
    draw: (graphics) => {
      graphics.fillStyle(0xff7db3, 1);
      graphics.fillEllipse(14, 8, 9, 12);
      graphics.fillEllipse(20, 14, 9, 12);
      graphics.fillEllipse(14, 20, 9, 12);
      graphics.fillEllipse(8, 14, 9, 12);
      graphics.fillStyle(0xf5d05f, 1);
      graphics.fillCircle(14, 14, 5);
      graphics.lineStyle(1.5, 0x8c3a63, 1);
      graphics.strokeCircle(14, 14, 5.5);
    },
  },
  {
    key: TEXTURE_KEYS.enemyVineLasher,
    width: 32,
    height: 32,
    draw: (graphics) => {
      graphics.lineStyle(5, 0x2d8e55, 1);
      graphics.beginPath();
      graphics.moveTo(6, 28);
      graphics.lineTo(12, 18);
      graphics.lineTo(8, 11);
      graphics.lineTo(18, 4);
      graphics.lineTo(27, 10);
      graphics.strokePath();
      graphics.fillStyle(0x77c55d, 1);
      graphics.fillCircle(26, 10, 4);
      graphics.fillStyle(0xb8e67a, 1);
      graphics.fillCircle(11, 17, 3);
    },
  },
  {
    key: TEXTURE_KEYS.enemyStoneSentinel,
    width: 36,
    height: 36,
    draw: (graphics) => {
      graphics.fillStyle(0x77808b, 1);
      graphics.fillRect(5, 5, 26, 26);
      graphics.lineStyle(2, 0x4b535c, 1);
      graphics.strokeRect(5, 5, 26, 26);
      graphics.fillStyle(0x2ec4b6, 1);
      graphics.fillRect(10, 13, 6, 4);
      graphics.fillRect(20, 13, 6, 4);
      graphics.fillStyle(0xcaa95d, 1);
      graphics.fillRect(14, 21, 8, 4);
    },
  },
  {
    key: TEXTURE_KEYS.enemyHummingbird,
    width: 30,
    height: 30,
    draw: (graphics) => {
      graphics.fillStyle(0x2ec4b6, 1);
      graphics.fillEllipse(15, 15, 14, 10);
      graphics.fillStyle(0x20b66a, 1);
      graphics.fillTriangle(11, 10, 4, 4, 16, 6);
      graphics.fillTriangle(19, 10, 26, 4, 14, 6);
      graphics.fillStyle(0xecc866, 1);
      graphics.fillTriangle(20, 16, 27, 14, 27, 18);
      graphics.fillStyle(0x0c3f52, 1);
      graphics.fillCircle(17, 14, 1.5);
    },
  },
  {
    key: TEXTURE_KEYS.enemyXochipilli,
    width: 48,
    height: 48,
    draw: (graphics) => {
      graphics.fillStyle(0x1b6b5f, 1);
      graphics.fillRoundedRect(8, 10, 32, 28, 8);
      graphics.fillStyle(0xd0b463, 1);
      graphics.fillRect(12, 14, 24, 6);
      graphics.fillRect(14, 28, 20, 5);
      graphics.fillStyle(0x38b6a4, 1);
      graphics.fillCircle(18, 23, 4);
      graphics.fillCircle(30, 23, 4);
      graphics.lineStyle(2, 0xe57a50, 1);
      graphics.strokeCircle(24, 24, 15);
      graphics.lineStyle(2, 0x133541, 1);
      graphics.strokeRoundedRect(8, 10, 32, 28, 8);
    },
  },
  {
    key: TEXTURE_KEYS.tileStone,
    width: 32,
    height: 32,
    draw: (graphics) => {
      graphics.fillStyle(0x5b636f, 1);
      graphics.fillRect(0, 0, 32, 32);
      graphics.lineStyle(2, 0x4a515c, 1);
      graphics.strokeRect(1, 1, 30, 30);
      graphics.lineStyle(1, 0x838c97, 0.5);
      graphics.strokeLineShape(new Phaser.Geom.Line(4, 10, 28, 10));
      graphics.strokeLineShape(new Phaser.Geom.Line(7, 22, 25, 22));
    },
  },
  {
    key: TEXTURE_KEYS.tileGrass,
    width: 32,
    height: 32,
    draw: (graphics) => {
      graphics.fillStyle(0x3d7b49, 1);
      graphics.fillRect(0, 0, 32, 32);
      graphics.fillStyle(0x5aa660, 1);
      graphics.fillRect(0, 0, 32, 8);
      graphics.lineStyle(1, 0x79c56a, 0.9);
      for (let x = 3; x < 32; x += 5) {
        graphics.beginPath();
        graphics.moveTo(x, 8);
        graphics.lineTo(x - 1, 3);
        graphics.strokePath();
      }
    },
  },
  {
    key: TEXTURE_KEYS.tileFlower,
    width: 32,
    height: 32,
    draw: (graphics) => {
      graphics.fillStyle(0x336747, 1);
      graphics.fillRect(0, 0, 32, 32);
      graphics.fillStyle(0xf276b6, 1);
      graphics.fillCircle(12, 12, 4);
      graphics.fillCircle(20, 12, 4);
      graphics.fillCircle(12, 20, 4);
      graphics.fillCircle(20, 20, 4);
      graphics.fillStyle(0xf4d56f, 1);
      graphics.fillCircle(16, 16, 4);
      graphics.fillStyle(0x6ec070, 0.9);
      graphics.fillRect(15, 18, 2, 9);
    },
  },
  {
    key: TEXTURE_KEYS.tileWater,
    width: 32,
    height: 32,
    draw: (graphics) => {
      graphics.fillStyle(0x1f6ea8, 1);
      graphics.fillRect(0, 0, 32, 32);
      graphics.fillStyle(0x4aa4d8, 0.7);
      graphics.fillRect(0, 3, 32, 5);
      graphics.fillStyle(0x79c8eb, 0.5);
      graphics.fillRect(0, 14, 32, 4);
      graphics.fillRect(0, 24, 32, 3);
    },
  },
  {
    key: TEXTURE_KEYS.tileWaterfall,
    width: 32,
    height: 32,
    draw: (graphics) => {
      graphics.fillStyle(0x2a87c5, 1);
      graphics.fillRect(0, 0, 32, 32);
      graphics.fillStyle(0x88d5f4, 0.75);
      for (let x = 4; x < 32; x += 8) {
        graphics.fillRect(x, 0, 4, 32);
      }
      graphics.fillStyle(0xc9f0ff, 0.6);
      graphics.fillRect(0, 26, 32, 4);
    },
  },
  {
    key: TEXTURE_KEYS.uiHealthFrame,
    width: 164,
    height: 22,
    draw: (graphics) => {
      graphics.fillStyle(0x06151f, 0.9);
      graphics.fillRoundedRect(0, 0, 164, 22, 8);
      graphics.lineStyle(2, 0x5fc9b7, 1);
      graphics.strokeRoundedRect(1, 1, 162, 20, 8);
      graphics.lineStyle(1, 0xe5c972, 0.8);
      graphics.strokeRoundedRect(3, 3, 158, 16, 6);
    },
  },
  {
    key: TEXTURE_KEYS.uiHealthFill,
    width: 154,
    height: 12,
    draw: (graphics) => {
      graphics.fillStyle(0x2ecc71, 1);
      graphics.fillRoundedRect(0, 0, 154, 12, 4);
      graphics.fillStyle(0xffffff, 0.22);
      graphics.fillRect(2, 1, 150, 3);
    },
  },
  {
    key: TEXTURE_KEYS.uiBeatRing,
    width: 42,
    height: 42,
    draw: (graphics) => {
      graphics.lineStyle(4, 0x66dfd3, 1);
      graphics.strokeCircle(21, 21, 17);
      graphics.lineStyle(2, 0xefd06d, 0.75);
      graphics.strokeCircle(21, 21, 12);
    },
  },
  {
    key: TEXTURE_KEYS.particleWind,
    width: 10,
    height: 10,
    draw: (graphics) => {
      graphics.fillStyle(0x87f5f6, 1);
      graphics.fillTriangle(1, 5, 9, 2, 9, 8);
    },
  },
  {
    key: TEXTURE_KEYS.particleDash,
    width: 8,
    height: 8,
    draw: (graphics) => {
      graphics.fillStyle(0x5de2cb, 1);
      graphics.fillCircle(4, 4, 3.5);
    },
  },
  {
    key: TEXTURE_KEYS.particlePetal,
    width: 8,
    height: 8,
    draw: (graphics) => {
      graphics.fillStyle(0xff8fcb, 1);
      graphics.fillEllipse(4, 4, 6, 8);
    },
  },
  {
    key: TEXTURE_KEYS.particleWater,
    width: 8,
    height: 8,
    draw: (graphics) => {
      graphics.fillStyle(0x8de9ff, 1);
      graphics.fillCircle(4, 4, 3);
    },
  },
  {
    key: TEXTURE_KEYS.particleHit,
    width: 10,
    height: 10,
    draw: (graphics) => {
      graphics.fillStyle(0xffdc8a, 1);
      graphics.fillTriangle(5, 0, 8, 8, 2, 8);
      graphics.fillStyle(0xff8b6a, 1);
      graphics.fillCircle(5, 5, 2);
    },
  },
];

export const REQUIRED_BOOT_TEXTURES = textureSpecs.map((spec) => spec.key);

export const generateGameTextures = (scene: Phaser.Scene): readonly string[] => {
  for (const spec of textureSpecs) {
    makeTexture(scene, spec);
  }

  return REQUIRED_BOOT_TEXTURES;
};
