import { GRAVITY, TILE_SIZE } from '../shared/constants';
import type { AABB, TileType, Vector2 } from '../shared/types';

export type CollisionSide = 'left' | 'right' | 'top' | 'bottom';
export type CollisionAxis = 'x' | 'y';

type CollidableTileType = Extract<TileType, 'solid' | 'oneWay'>;

const DEFAULT_EPSILON = 0.001;
const PROBE_DEPTH = 1;
const SOLID_TILE_TYPES: readonly CollidableTileType[] = ['solid'];
const PLAYER_TILE_TYPES: readonly CollidableTileType[] = ['solid', 'oneWay'];

export interface PhysicsConfig {
  gravity: number;
  tileSize: number;
  epsilon: number;
}

export interface PhysicsBody {
  bounds: AABB;
  velocity: Vector2;
  acceleration: Vector2;
}

export interface WallContacts {
  left: boolean;
  right: boolean;
}

export interface TileCollision {
  tileX: number;
  tileY: number;
  tileType: CollidableTileType;
  side: CollisionSide;
}

export interface PushOutResult {
  bounds: AABB;
  side: CollisionSide | null;
  correction: Vector2;
}

export interface PlayerTileCollisionResult {
  bounds: AABB;
  velocity: Vector2;
  contacts: TileCollision[];
  landed: boolean;
  wallContact: WallContacts;
  ceilingBonk: boolean;
  grounded: boolean;
}

export interface PairCollision {
  sourceIndex: number;
  targetIndex: number;
}

export interface PlayerStepInput {
  body: PhysicsBody;
  tiles: TileType[][];
  deltaSeconds: number;
  enemies?: readonly AABB[];
  playerAttacks?: readonly AABB[];
  enemyAttacks?: readonly AABB[];
}

export interface PlayerStepResult {
  body: PhysicsBody;
  tile: PlayerTileCollisionResult;
  playerEnemyCollisions: number[];
  attackEnemyCollisions: PairCollision[];
  enemyAttackCollisions: number[];
}

interface TileCell {
  x: number;
  y: number;
  type: CollidableTileType;
  bounds: AABB;
}

function cloneAABB(aabb: AABB): AABB {
  return {
    x: aabb.x,
    y: aabb.y,
    width: aabb.width,
    height: aabb.height,
  };
}

function cloneVector(vector: Vector2): Vector2 {
  return {
    x: vector.x,
    y: vector.y,
  };
}

function combineAABBs(first: AABB, second: AABB): AABB {
  const minX = Math.min(first.x, second.x);
  const minY = Math.min(first.y, second.y);
  const maxX = Math.max(first.x + first.width, second.x + second.width);
  const maxY = Math.max(first.y + first.height, second.y + second.height);

  return {
    x: minX,
    y: minY,
    width: maxX - minX,
    height: maxY - minY,
  };
}

function tileToAABB(tileX: number, tileY: number, tileSize: number): AABB {
  return {
    x: tileX * tileSize,
    y: tileY * tileSize,
    width: tileSize,
    height: tileSize,
  };
}

function isCollidableTileType(tile: TileType): tile is CollidableTileType {
  return tile === 'solid' || tile === 'oneWay';
}

function sortTileCells(cells: TileCell[], axis: CollisionAxis, velocity: number): void {
  if (velocity === 0) {
    return;
  }

  if (axis === 'x') {
    if (velocity > 0) {
      cells.sort((a, b) => a.x - b.x || a.y - b.y);
      return;
    }

    cells.sort((a, b) => b.x - a.x || a.y - b.y);
    return;
  }

  if (velocity > 0) {
    cells.sort((a, b) => a.y - b.y || a.x - b.x);
    return;
  }

  cells.sort((a, b) => b.y - a.y || a.x - b.x);
}

export function intersectsAABB(first: AABB, second: AABB): boolean {
  return (
    first.x < second.x + second.width
    && first.x + first.width > second.x
    && first.y < second.y + second.height
    && first.y + first.height > second.y
  );
}

export class PhysicsEngine {
  readonly config: PhysicsConfig;

  constructor(config: Partial<PhysicsConfig> = {}) {
    this.config = {
      gravity: config.gravity ?? GRAVITY,
      tileSize: config.tileSize ?? TILE_SIZE,
      epsilon: config.epsilon ?? DEFAULT_EPSILON,
    };
  }

  integrate(body: PhysicsBody, deltaSeconds: number, useGravity = true): PhysicsBody {
    const step = Math.max(0, deltaSeconds);
    const nextVelocity = this.integrateVelocity(body.velocity, body.acceleration, step, useGravity);

    return {
      bounds: {
        x: body.bounds.x + nextVelocity.x * step,
        y: body.bounds.y + nextVelocity.y * step,
        width: body.bounds.width,
        height: body.bounds.height,
      },
      velocity: nextVelocity,
      acceleration: cloneVector(body.acceleration),
    };
  }

  integrateVelocity(velocity: Vector2, acceleration: Vector2, deltaSeconds: number, useGravity = true): Vector2 {
    const step = Math.max(0, deltaSeconds);
    const gravityY = useGravity ? this.config.gravity : 0;

    return {
      x: velocity.x + acceleration.x * step,
      y: velocity.y + (acceleration.y + gravityY) * step,
    };
  }

  pushOut(dynamicBody: AABB, staticBody: AABB, axisPreference?: CollisionAxis): PushOutResult {
    if (!intersectsAABB(dynamicBody, staticBody)) {
      return {
        bounds: cloneAABB(dynamicBody),
        side: null,
        correction: { x: 0, y: 0 },
      };
    }

    const moveLeft = -(dynamicBody.x + dynamicBody.width - staticBody.x);
    const moveRight = staticBody.x + staticBody.width - dynamicBody.x;
    const moveUp = -(dynamicBody.y + dynamicBody.height - staticBody.y);
    const moveDown = staticBody.y + staticBody.height - dynamicBody.y;

    const xCorrection = Math.abs(moveLeft) <= Math.abs(moveRight) ? moveLeft : moveRight;
    const yCorrection = Math.abs(moveUp) <= Math.abs(moveDown) ? moveUp : moveDown;

    const chooseXAxis = axisPreference === 'x'
      || (axisPreference === undefined && Math.abs(xCorrection) <= Math.abs(yCorrection));

    if (chooseXAxis) {
      const corrected = {
        x: dynamicBody.x + xCorrection,
        y: dynamicBody.y,
        width: dynamicBody.width,
        height: dynamicBody.height,
      };

      return {
        bounds: corrected,
        side: xCorrection < 0 ? 'right' : 'left',
        correction: {
          x: xCorrection,
          y: 0,
        },
      };
    }

    const corrected = {
      x: dynamicBody.x,
      y: dynamicBody.y + yCorrection,
      width: dynamicBody.width,
      height: dynamicBody.height,
    };

    return {
      bounds: corrected,
      side: yCorrection < 0 ? 'bottom' : 'top',
      correction: {
        x: 0,
        y: yCorrection,
      },
    };
  }

  applyLandingResponse(velocity: Vector2): Vector2 {
    return {
      x: velocity.x,
      y: velocity.y > 0 ? 0 : velocity.y,
    };
  }

  applyWallContactResponse(velocity: Vector2, wall: 'left' | 'right'): Vector2 {
    if (wall === 'left' && velocity.x < 0) {
      return {
        x: 0,
        y: velocity.y,
      };
    }

    if (wall === 'right' && velocity.x > 0) {
      return {
        x: 0,
        y: velocity.y,
      };
    }

    return cloneVector(velocity);
  }

  applyCeilingBonkResponse(velocity: Vector2): Vector2 {
    return {
      x: velocity.x,
      y: velocity.y < 0 ? 0 : velocity.y,
    };
  }

  resolvePlayerTileCollisions(
    body: PhysicsBody,
    tiles: TileType[][],
    deltaSeconds: number,
  ): PlayerTileCollisionResult {
    const step = Math.max(0, deltaSeconds);
    const previousBounds = cloneAABB(body.bounds);
    let velocity = this.integrateVelocity(body.velocity, body.acceleration, step, true);

    const contacts: TileCollision[] = [];
    let wallLeft = false;
    let wallRight = false;
    let landed = false;
    let ceilingBonk = false;

    let horizontalBounds = {
      x: previousBounds.x + velocity.x * step,
      y: previousBounds.y,
      width: previousBounds.width,
      height: previousBounds.height,
    };

    const horizontalSweep = combineAABBs(previousBounds, horizontalBounds);
    const horizontalTiles = this.collectTiles(horizontalSweep, tiles, SOLID_TILE_TYPES);
    sortTileCells(horizontalTiles, 'x', velocity.x);

    for (const tile of horizontalTiles) {
      if (!intersectsAABB(horizontalBounds, tile.bounds)) {
        continue;
      }

      if (velocity.x > 0) {
        horizontalBounds = {
          x: tile.bounds.x - horizontalBounds.width,
          y: horizontalBounds.y,
          width: horizontalBounds.width,
          height: horizontalBounds.height,
        };

        velocity = this.applyWallContactResponse(velocity, 'right');
        wallRight = true;
        contacts.push({ tileX: tile.x, tileY: tile.y, tileType: tile.type, side: 'right' });
        continue;
      }

      if (velocity.x < 0) {
        horizontalBounds = {
          x: tile.bounds.x + tile.bounds.width,
          y: horizontalBounds.y,
          width: horizontalBounds.width,
          height: horizontalBounds.height,
        };

        velocity = this.applyWallContactResponse(velocity, 'left');
        wallLeft = true;
        contacts.push({ tileX: tile.x, tileY: tile.y, tileType: tile.type, side: 'left' });
        continue;
      }

      const pushed = this.pushOut(horizontalBounds, tile.bounds, 'x');
      horizontalBounds = pushed.bounds;

      if (pushed.side === 'left') {
        wallLeft = true;
      }

      if (pushed.side === 'right') {
        wallRight = true;
      }

      if (pushed.side !== null) {
        contacts.push({ tileX: tile.x, tileY: tile.y, tileType: tile.type, side: pushed.side });
      }
    }

    let verticalBounds = {
      x: horizontalBounds.x,
      y: previousBounds.y + velocity.y * step,
      width: horizontalBounds.width,
      height: horizontalBounds.height,
    };

    const verticalStart = {
      x: horizontalBounds.x,
      y: previousBounds.y,
      width: horizontalBounds.width,
      height: horizontalBounds.height,
    };

    const verticalSweep = combineAABBs(verticalStart, verticalBounds);
    const verticalTiles = this.collectTiles(verticalSweep, tiles, PLAYER_TILE_TYPES);
    sortTileCells(verticalTiles, 'y', velocity.y);

    for (const tile of verticalTiles) {
      const intersects = intersectsAABB(verticalBounds, tile.bounds);
      const crossesTileTop = this.crossesTileTop(previousBounds, verticalBounds, tile.bounds);
      const crossesTileBottom = this.crossesTileBottom(previousBounds, verticalBounds, tile.bounds);

      if (!intersects && !crossesTileTop && !crossesTileBottom) {
        continue;
      }

      if (
        tile.type === 'oneWay'
        && !this.canLandOnOneWay(previousBounds, verticalBounds, velocity.y, tile.bounds)
      ) {
        continue;
      }

      if (velocity.y > 0) {
        verticalBounds = {
          x: verticalBounds.x,
          y: tile.bounds.y - verticalBounds.height,
          width: verticalBounds.width,
          height: verticalBounds.height,
        };

        velocity = this.applyLandingResponse(velocity);
        landed = true;
        contacts.push({ tileX: tile.x, tileY: tile.y, tileType: tile.type, side: 'bottom' });
        continue;
      }

      if (velocity.y < 0) {
        if (tile.type === 'oneWay') {
          continue;
        }

        verticalBounds = {
          x: verticalBounds.x,
          y: tile.bounds.y + tile.bounds.height,
          width: verticalBounds.width,
          height: verticalBounds.height,
        };

        velocity = this.applyCeilingBonkResponse(velocity);
        ceilingBonk = true;
        contacts.push({ tileX: tile.x, tileY: tile.y, tileType: tile.type, side: 'top' });
        continue;
      }

      if (tile.type === 'oneWay') {
        continue;
      }

      const pushed = this.pushOut(verticalBounds, tile.bounds, 'y');
      verticalBounds = pushed.bounds;

      if (pushed.side === 'bottom') {
        velocity = this.applyLandingResponse(velocity);
        landed = true;
      }

      if (pushed.side === 'top') {
        velocity = this.applyCeilingBonkResponse(velocity);
        ceilingBonk = true;
      }

      if (pushed.side !== null) {
        contacts.push({ tileX: tile.x, tileY: tile.y, tileType: tile.type, side: pushed.side });
      }
    }

    const probeWalls = this.checkWallContacts(verticalBounds, tiles);
    const wallContact = {
      left: wallLeft || probeWalls.left,
      right: wallRight || probeWalls.right,
    };

    const grounded = landed || this.checkGrounded(verticalBounds, tiles);

    return {
      bounds: verticalBounds,
      velocity,
      contacts,
      landed,
      wallContact,
      ceilingBonk,
      grounded,
    };
  }

  checkGrounded(bounds: AABB, tiles: TileType[][]): boolean {
    const probe = {
      x: bounds.x + this.config.epsilon,
      y: bounds.y + bounds.height,
      width: Math.max(bounds.width - this.config.epsilon * 2, this.config.epsilon),
      height: PROBE_DEPTH,
    };

    const candidates = this.collectTiles(probe, tiles, PLAYER_TILE_TYPES);

    for (const tile of candidates) {
      if (!intersectsAABB(probe, tile.bounds)) {
        continue;
      }

      if (tile.type === 'oneWay') {
        const feet = bounds.y + bounds.height;

        if (feet > tile.bounds.y + this.config.epsilon) {
          continue;
        }
      }

      return true;
    }

    return false;
  }

  isGrounded(bounds: AABB, tiles: TileType[][]): boolean {
    return this.checkGrounded(bounds, tiles);
  }

  checkWallContacts(bounds: AABB, tiles: TileType[][]): WallContacts {
    const probeHeight = Math.max(bounds.height - this.config.epsilon * 2, this.config.epsilon);

    const leftProbe = {
      x: bounds.x - PROBE_DEPTH,
      y: bounds.y + this.config.epsilon,
      width: PROBE_DEPTH,
      height: probeHeight,
    };

    const rightProbe = {
      x: bounds.x + bounds.width,
      y: bounds.y + this.config.epsilon,
      width: PROBE_DEPTH,
      height: probeHeight,
    };

    return {
      left: this.probeSolidAt(leftProbe, tiles),
      right: this.probeSolidAt(rightProbe, tiles),
    };
  }

  getWallContacts(bounds: AABB, tiles: TileType[][]): WallContacts {
    return this.checkWallContacts(bounds, tiles);
  }

  detectPlayerEnemyCollisions(player: AABB, enemies: readonly AABB[]): number[] {
    const hits: number[] = [];

    for (let enemyIndex = 0; enemyIndex < enemies.length; enemyIndex += 1) {
      if (intersectsAABB(player, enemies[enemyIndex])) {
        hits.push(enemyIndex);
      }
    }

    return hits;
  }

  detectAttacksVsEnemies(attacks: readonly AABB[], enemies: readonly AABB[]): PairCollision[] {
    const collisions: PairCollision[] = [];

    for (let attackIndex = 0; attackIndex < attacks.length; attackIndex += 1) {
      for (let enemyIndex = 0; enemyIndex < enemies.length; enemyIndex += 1) {
        if (intersectsAABB(attacks[attackIndex], enemies[enemyIndex])) {
          collisions.push({ sourceIndex: attackIndex, targetIndex: enemyIndex });
        }
      }
    }

    return collisions;
  }

  detectEnemyAttacksVsPlayer(enemyAttacks: readonly AABB[], player: AABB): number[] {
    const hits: number[] = [];

    for (let attackIndex = 0; attackIndex < enemyAttacks.length; attackIndex += 1) {
      if (intersectsAABB(enemyAttacks[attackIndex], player)) {
        hits.push(attackIndex);
      }
    }

    return hits;
  }

  stepPlayer(input: PlayerStepInput): PlayerStepResult {
    const tile = this.resolvePlayerTileCollisions(input.body, input.tiles, input.deltaSeconds);
    const body: PhysicsBody = {
      bounds: cloneAABB(tile.bounds),
      velocity: cloneVector(tile.velocity),
      acceleration: cloneVector(input.body.acceleration),
    };

    const enemies = input.enemies ?? [];
    const playerAttacks = input.playerAttacks ?? [];
    const enemyAttacks = input.enemyAttacks ?? [];

    return {
      body,
      tile,
      playerEnemyCollisions: this.detectPlayerEnemyCollisions(body.bounds, enemies),
      attackEnemyCollisions: this.detectAttacksVsEnemies(playerAttacks, enemies),
      enemyAttackCollisions: this.detectEnemyAttacksVsPlayer(enemyAttacks, body.bounds),
    };
  }

  private canLandOnOneWay(previousBounds: AABB, currentBounds: AABB, velocityY: number, tileBounds: AABB): boolean {
    if (velocityY <= 0) {
      return false;
    }

    const previousFeet = previousBounds.y + previousBounds.height;
    const currentFeet = currentBounds.y + currentBounds.height;

    return (
      previousFeet <= tileBounds.y + this.config.epsilon
      && currentFeet >= tileBounds.y
    );
  }

  private crossesTileTop(previousBounds: AABB, currentBounds: AABB, tileBounds: AABB): boolean {
    const previousFeet = previousBounds.y + previousBounds.height;
    const currentFeet = currentBounds.y + currentBounds.height;

    return (
      this.overlapsHorizontally(currentBounds, tileBounds)
      && previousFeet <= tileBounds.y + this.config.epsilon
      && currentFeet >= tileBounds.y
    );
  }

  private crossesTileBottom(previousBounds: AABB, currentBounds: AABB, tileBounds: AABB): boolean {
    const previousHead = previousBounds.y;
    const currentHead = currentBounds.y;
    const tileBottom = tileBounds.y + tileBounds.height;

    return (
      this.overlapsHorizontally(currentBounds, tileBounds)
      && previousHead >= tileBottom - this.config.epsilon
      && currentHead <= tileBottom
    );
  }

  private overlapsHorizontally(first: AABB, second: AABB): boolean {
    return (
      first.x < second.x + second.width - this.config.epsilon
      && first.x + first.width > second.x + this.config.epsilon
    );
  }

  private probeSolidAt(probe: AABB, tiles: TileType[][]): boolean {
    const candidates = this.collectTiles(probe, tiles, SOLID_TILE_TYPES);

    for (const candidate of candidates) {
      if (intersectsAABB(probe, candidate.bounds)) {
        return true;
      }
    }

    return false;
  }

  private collectTiles(bounds: AABB, tiles: TileType[][], allowedTypes: readonly CollidableTileType[]): TileCell[] {
    if (tiles.length === 0) {
      return [];
    }

    const gridHeight = tiles.length;
    const gridWidth = tiles[0]?.length ?? 0;

    if (gridWidth === 0) {
      return [];
    }

    const rawMinTileX = Math.floor(bounds.x / this.config.tileSize);
    const rawMaxTileX = Math.floor((bounds.x + bounds.width - this.config.epsilon) / this.config.tileSize);
    const rawMinTileY = Math.floor(bounds.y / this.config.tileSize);
    const rawMaxTileY = Math.floor((bounds.y + bounds.height - this.config.epsilon) / this.config.tileSize);

    if (rawMaxTileX < 0 || rawMaxTileY < 0 || rawMinTileX >= gridWidth || rawMinTileY >= gridHeight) {
      return [];
    }

    const minTileX = Math.max(0, rawMinTileX);
    const maxTileX = Math.min(gridWidth - 1, rawMaxTileX);
    const minTileY = Math.max(0, rawMinTileY);
    const maxTileY = Math.min(gridHeight - 1, rawMaxTileY);

    if (maxTileX < minTileX || maxTileY < minTileY) {
      return [];
    }

    const collected: TileCell[] = [];

    for (let tileY = minTileY; tileY <= maxTileY; tileY += 1) {
      for (let tileX = minTileX; tileX <= maxTileX; tileX += 1) {
        const tileType = tiles[tileY]?.[tileX] ?? 'empty';

        if (!isCollidableTileType(tileType)) {
          continue;
        }

        if (!allowedTypes.includes(tileType)) {
          continue;
        }

        collected.push({
          x: tileX,
          y: tileY,
          type: tileType,
          bounds: tileToAABB(tileX, tileY, this.config.tileSize),
        });
      }
    }

    return collected;
  }
}
