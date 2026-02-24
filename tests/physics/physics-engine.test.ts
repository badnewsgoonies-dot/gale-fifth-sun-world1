import { describe, expect, it } from 'vitest';

import { GRAVITY, TILE_SIZE } from '../../src/shared/constants';
import type { AABB, TileType } from '../../src/shared/types';
import { PhysicsEngine, intersectsAABB, type PhysicsBody } from '../../src/physics';

function createTiles(width = 6, height = 6, fill: TileType = 'empty'): TileType[][] {
  return Array.from({ length: height }, () => Array.from({ length: width }, () => fill));
}

function setTile(tiles: TileType[][], tileX: number, tileY: number, type: TileType): void {
  tiles[tileY][tileX] = type;
}

function createBody(bounds: AABB, velocityX = 0, velocityY = 0, accelerationX = 0, accelerationY = 0): PhysicsBody {
  return {
    bounds,
    velocity: { x: velocityX, y: velocityY },
    acceleration: { x: accelerationX, y: accelerationY },
  };
}

function box(x: number, y: number, width = 20, height = 20): AABB {
  return { x, y, width, height };
}

describe('intersectsAABB', () => {
  it('returns true for overlapping boxes', () => {
    expect(intersectsAABB(box(0, 0, 10, 10), box(5, 5, 10, 10))).toBe(true);
  });

  it('returns false for separated boxes', () => {
    expect(intersectsAABB(box(0, 0, 10, 10), box(20, 20, 5, 5))).toBe(false);
  });

  it('returns false when edges only touch', () => {
    expect(intersectsAABB(box(0, 0, 10, 10), box(10, 0, 10, 10))).toBe(false);
  });
});

describe('integration', () => {
  it('applies acceleration and gravity', () => {
    const engine = new PhysicsEngine();
    const body = createBody(box(0, 0, 8, 8), 10, 20, 5, -10);

    const integrated = engine.integrate(body, 2);

    expect(integrated.velocity.x).toBeCloseTo(20);
    expect(integrated.velocity.y).toBeCloseTo(1960);
    expect(integrated.bounds.x).toBeCloseTo(40);
    expect(integrated.bounds.y).toBeCloseTo(3920);
  });

  it('can integrate without gravity', () => {
    const engine = new PhysicsEngine();
    const body = createBody(box(2, 3, 8, 8), 1, 2, 3, 4);

    const integrated = engine.integrate(body, 1, false);

    expect(integrated.velocity.x).toBeCloseTo(4);
    expect(integrated.velocity.y).toBeCloseTo(6);
    expect(integrated.bounds.x).toBeCloseTo(6);
    expect(integrated.bounds.y).toBeCloseTo(9);
  });

  it('clamps negative deltaSeconds to zero', () => {
    const engine = new PhysicsEngine();
    const body = createBody(box(7, 9, 8, 8), 3, 4, 5, 6);

    const integrated = engine.integrate(body, -1);

    expect(integrated.bounds).toEqual(body.bounds);
    expect(integrated.velocity).toEqual(body.velocity);
  });
});

describe('push-out and response helpers', () => {
  it('pushes out along the smallest overlap by default', () => {
    const engine = new PhysicsEngine();
    const pushed = engine.pushOut(box(0, 0, 10, 10), box(8, 0, 10, 10));

    expect(pushed.bounds.x).toBeCloseTo(-2);
    expect(pushed.bounds.y).toBeCloseTo(0);
    expect(pushed.side).toBe('right');
  });

  it('pushes out along preferred y axis', () => {
    const engine = new PhysicsEngine();
    const pushed = engine.pushOut(box(0, 0, 10, 10), box(0, 8, 10, 10), 'y');

    expect(pushed.bounds.x).toBeCloseTo(0);
    expect(pushed.bounds.y).toBeCloseTo(-2);
    expect(pushed.side).toBe('bottom');
  });

  it('returns no correction for non-overlapping boxes', () => {
    const engine = new PhysicsEngine();
    const pushed = engine.pushOut(box(0, 0, 10, 10), box(30, 0, 10, 10));

    expect(pushed.side).toBeNull();
    expect(pushed.correction).toEqual({ x: 0, y: 0 });
  });

  it('landing response zeroes downward velocity', () => {
    const engine = new PhysicsEngine();
    expect(engine.applyLandingResponse({ x: 4, y: 15 })).toEqual({ x: 4, y: 0 });
  });

  it('landing response preserves upward velocity', () => {
    const engine = new PhysicsEngine();
    expect(engine.applyLandingResponse({ x: 4, y: -15 })).toEqual({ x: 4, y: -15 });
  });

  it('wall contact response zeroes velocity into left wall', () => {
    const engine = new PhysicsEngine();
    expect(engine.applyWallContactResponse({ x: -10, y: 7 }, 'left')).toEqual({ x: 0, y: 7 });
  });

  it('wall contact response keeps velocity moving away from left wall', () => {
    const engine = new PhysicsEngine();
    expect(engine.applyWallContactResponse({ x: 10, y: 7 }, 'left')).toEqual({ x: 10, y: 7 });
  });

  it('ceiling bonk response zeroes upward velocity', () => {
    const engine = new PhysicsEngine();
    expect(engine.applyCeilingBonkResponse({ x: 1, y: -9 })).toEqual({ x: 1, y: 0 });
  });

  it('ceiling bonk response keeps downward velocity', () => {
    const engine = new PhysicsEngine();
    expect(engine.applyCeilingBonkResponse({ x: 1, y: 9 })).toEqual({ x: 1, y: 9 });
  });
});

describe('tile collision resolution', () => {
  it('lands on a solid tile when falling', () => {
    const tiles = createTiles(4, 4);
    setTile(tiles, 1, 1, 'solid');

    const engine = new PhysicsEngine();
    const result = engine.resolvePlayerTileCollisions(createBody(box(34, 0), 0, 100), tiles, 0.2);

    expect(result.bounds.y).toBeCloseTo(TILE_SIZE - 20);
    expect(result.velocity.y).toBe(0);
    expect(result.landed).toBe(true);
    expect(result.grounded).toBe(true);
    expect(result.contacts.some((contact) => contact.side === 'bottom' && contact.tileType === 'solid')).toBe(true);
  });

  it('ceiling bonks against a solid tile', () => {
    const tiles = createTiles(4, 4);
    setTile(tiles, 1, 1, 'solid');

    const engine = new PhysicsEngine();
    const result = engine.resolvePlayerTileCollisions(createBody(box(34, 70), 0, -600), tiles, 0.1);

    expect(result.bounds.y).toBeCloseTo(TILE_SIZE * 2);
    expect(result.velocity.y).toBe(0);
    expect(result.ceilingBonk).toBe(true);
    expect(result.contacts.some((contact) => contact.side === 'top')).toBe(true);
  });

  it('stops at a solid wall on the right', () => {
    const tiles = createTiles(5, 4);
    setTile(tiles, 2, 1, 'solid');

    const engine = new PhysicsEngine({ gravity: 0 });
    const result = engine.resolvePlayerTileCollisions(createBody(box(40, 36), 300, 0), tiles, 0.1);

    expect(result.bounds.x).toBeCloseTo(TILE_SIZE * 2 - 20);
    expect(result.velocity.x).toBe(0);
    expect(result.wallContact.right).toBe(true);
  });

  it('stops at a solid wall on the left', () => {
    const tiles = createTiles(5, 4);
    setTile(tiles, 1, 1, 'solid');

    const engine = new PhysicsEngine({ gravity: 0 });
    const result = engine.resolvePlayerTileCollisions(createBody(box(70, 36), -300, 0), tiles, 0.1);

    expect(result.bounds.x).toBeCloseTo(TILE_SIZE * 2);
    expect(result.velocity.x).toBe(0);
    expect(result.wallContact.left).toBe(true);
  });

  it('does not collide with empty tiles', () => {
    const tiles = createTiles(4, 4);

    const engine = new PhysicsEngine({ gravity: 0 });
    const result = engine.resolvePlayerTileCollisions(createBody(box(10, 10), 30, 0), tiles, 0.2);

    expect(result.bounds.x).toBeCloseTo(16);
    expect(result.contacts).toHaveLength(0);
    expect(result.wallContact.left).toBe(false);
    expect(result.wallContact.right).toBe(false);
  });

  it('allows moving upward through one-way platforms', () => {
    const tiles = createTiles(4, 4);
    setTile(tiles, 1, 1, 'oneWay');

    const engine = new PhysicsEngine();
    const result = engine.resolvePlayerTileCollisions(createBody(box(34, 50), 0, -300), tiles, 0.1);

    expect(result.bounds.y).toBeLessThan(50);
    expect(result.velocity.y).toBeCloseTo(-300 + GRAVITY * 0.1);
    expect(result.ceilingBonk).toBe(false);
    expect(result.contacts.some((contact) => contact.tileType === 'oneWay')).toBe(false);
  });

  it('lands on one-way platforms from above', () => {
    const tiles = createTiles(4, 4);
    setTile(tiles, 1, 1, 'oneWay');

    const engine = new PhysicsEngine();
    const result = engine.resolvePlayerTileCollisions(createBody(box(34, 0), 0, 150), tiles, 0.2);

    expect(result.bounds.y).toBeCloseTo(TILE_SIZE - 20);
    expect(result.velocity.y).toBe(0);
    expect(result.landed).toBe(true);
    expect(result.contacts.some((contact) => contact.tileType === 'oneWay' && contact.side === 'bottom')).toBe(true);
  });

  it('does not block horizontal movement against one-way platforms', () => {
    const tiles = createTiles(5, 4);
    setTile(tiles, 2, 1, 'oneWay');

    const engine = new PhysicsEngine({ gravity: 0 });
    const result = engine.resolvePlayerTileCollisions(createBody(box(40, 36), 300, 0), tiles, 0.1);

    expect(result.bounds.x).toBeCloseTo(70);
    expect(result.velocity.x).toBe(300);
    expect(result.wallContact.right).toBe(false);
  });

  it('pushes out when spawned overlapping a solid tile', () => {
    const tiles = createTiles(4, 4);
    setTile(tiles, 1, 1, 'solid');

    const engine = new PhysicsEngine({ gravity: 0 });
    const result = engine.resolvePlayerTileCollisions(createBody(box(40, 40, 30, 30)), tiles, 0);

    const tile = box(TILE_SIZE, TILE_SIZE, TILE_SIZE, TILE_SIZE);
    expect(intersectsAABB(result.bounds, tile)).toBe(false);
  });

  it('reports not grounded while airborne', () => {
    const engine = new PhysicsEngine();
    const tiles = createTiles(4, 4);

    expect(engine.checkGrounded(box(20, 0), tiles)).toBe(false);
  });
});

describe('ground and wall checks', () => {
  it('checkGrounded detects solid ground', () => {
    const tiles = createTiles(4, 4);
    setTile(tiles, 1, 1, 'solid');

    const engine = new PhysicsEngine();
    expect(engine.checkGrounded(box(34, 12), tiles)).toBe(true);
  });

  it('checkGrounded detects one-way ground from above', () => {
    const tiles = createTiles(4, 4);
    setTile(tiles, 1, 1, 'oneWay');

    const engine = new PhysicsEngine();
    expect(engine.checkGrounded(box(34, 12), tiles)).toBe(true);
  });

  it('checkGrounded ignores one-way platform when below it', () => {
    const tiles = createTiles(4, 4);
    setTile(tiles, 1, 1, 'oneWay');

    const engine = new PhysicsEngine();
    expect(engine.checkGrounded(box(34, 40), tiles)).toBe(false);
  });

  it('isGrounded mirrors checkGrounded', () => {
    const tiles = createTiles(4, 4);
    setTile(tiles, 1, 1, 'solid');

    const engine = new PhysicsEngine();
    expect(engine.isGrounded(box(34, 12), tiles)).toBe(true);
  });

  it('checkWallContacts detects a solid wall on the left', () => {
    const tiles = createTiles(4, 4);
    setTile(tiles, 1, 1, 'solid');

    const engine = new PhysicsEngine();
    const contacts = engine.checkWallContacts(box(64, 32), tiles);

    expect(contacts.left).toBe(true);
    expect(contacts.right).toBe(false);
  });

  it('checkWallContacts detects a solid wall on the right', () => {
    const tiles = createTiles(5, 4);
    setTile(tiles, 2, 1, 'solid');

    const engine = new PhysicsEngine();
    const contacts = engine.checkWallContacts(box(44, 32), tiles);

    expect(contacts.left).toBe(false);
    expect(contacts.right).toBe(true);
  });

  it('checkWallContacts ignores one-way tiles as walls', () => {
    const tiles = createTiles(5, 4);
    setTile(tiles, 2, 1, 'oneWay');

    const engine = new PhysicsEngine();
    const contacts = engine.checkWallContacts(box(44, 32), tiles);

    expect(contacts.right).toBe(false);
  });

  it('getWallContacts mirrors checkWallContacts', () => {
    const tiles = createTiles(5, 4);
    setTile(tiles, 2, 1, 'solid');

    const engine = new PhysicsEngine();
    const contacts = engine.getWallContacts(box(44, 32), tiles);

    expect(contacts.right).toBe(true);
  });
});

describe('entity collision detection', () => {
  it('detectPlayerEnemyCollisions returns hit indices', () => {
    const engine = new PhysicsEngine();
    const player = box(0, 0, 12, 12);
    const enemies = [box(2, 2, 12, 12), box(40, 40, 12, 12), box(6, 0, 12, 12)];

    expect(engine.detectPlayerEnemyCollisions(player, enemies)).toEqual([0, 2]);
  });

  it('detectPlayerEnemyCollisions returns an empty array when no enemies overlap', () => {
    const engine = new PhysicsEngine();

    expect(engine.detectPlayerEnemyCollisions(box(0, 0, 10, 10), [box(20, 20, 5, 5)])).toEqual([]);
  });

  it('detectAttacksVsEnemies returns all overlapping pairs', () => {
    const engine = new PhysicsEngine();
    const attacks = [box(0, 0, 10, 10), box(20, 0, 10, 10)];
    const enemies = [box(5, 0, 10, 10), box(20, 0, 10, 10)];

    expect(engine.detectAttacksVsEnemies(attacks, enemies)).toEqual([
      { sourceIndex: 0, targetIndex: 0 },
      { sourceIndex: 1, targetIndex: 1 },
    ]);
  });

  it('detectEnemyAttacksVsPlayer returns hit attack indices', () => {
    const engine = new PhysicsEngine();
    const enemyAttacks = [box(0, 0, 8, 8), box(40, 40, 8, 8), box(4, 4, 2, 2)];

    expect(engine.detectEnemyAttacksVsPlayer(enemyAttacks, box(0, 0, 10, 10))).toEqual([0, 2]);
  });
});

describe('player step', () => {
  it('returns integrated player state plus all collision channels', () => {
    const tiles = createTiles(5, 4);
    setTile(tiles, 1, 1, 'solid');

    const engine = new PhysicsEngine();

    const result = engine.stepPlayer({
      body: createBody(box(34, 0), 0, 100),
      tiles,
      deltaSeconds: 0.2,
      enemies: [box(34, 12, 20, 20), box(90, 12, 20, 20)],
      playerAttacks: [box(90, 12, 10, 10), box(0, 0, 5, 5)],
      enemyAttacks: [box(34, 12, 6, 6), box(300, 300, 5, 5)],
    });

    expect(result.body.bounds.y).toBeCloseTo(TILE_SIZE - 20);
    expect(result.tile.landed).toBe(true);
    expect(result.playerEnemyCollisions).toEqual([0]);
    expect(result.attackEnemyCollisions).toEqual([{ sourceIndex: 0, targetIndex: 1 }]);
    expect(result.enemyAttackCollisions).toEqual([0]);
  });
});
