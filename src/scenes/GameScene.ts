import Phaser from 'phaser';
import { AudioManager, type AudioSfxId } from '../audio';
import { BeatManager } from '../beat';
import CombatEngine, { type DirectionalInput } from '../combat';
import {
  applyEnemyDamage,
  createEnemyState,
  RoomSpawnManager,
  tickEnemyAI,
  type EnemyAttackEvent,
  type EnemyState,
  type EnemySummonEvent,
} from '../enemies';
import InputStateManager, { type InputStateSnapshot } from '../input';
import { attemptRoomTransition, createInitialProgress, getRoom } from '../levels';
import { PhysicsEngine, type PairCollision, type PhysicsBody } from '../physics';
import {
  createGameplayParticles,
  destroyGameplayParticles,
  emitDashParticles,
  emitHitSparks,
  emitWindSliceParticles,
  ENEMY_TEXTURE_BY_ID,
  renderRoomTiles,
  TEXTURE_KEYS,
  type GameplayParticles,
} from '../render';
import { DASH_SPEED, JUMP_VELOCITY, PLAYER_SPEED, TILE_SIZE } from '../shared/constants';
import type { AABB, EnemyId, GameProgress, RoomDef, RoomId, TimingResult, Vector2 } from '../shared/types';
import { HudOverlay } from '../ui';
import { SCENE_KEYS } from './keys';
import {
  clampWorldPositionToRoom,
  defaultGaleSpawnTile,
  getRoomWorldSize,
  tileToWorldCenter,
  worldToTile,
  type TilePoint,
} from './sceneMath';

interface ActionKeys {
  pause: Phaser.Input.Keyboard.Key;
  bossIntro: Phaser.Input.Keyboard.Key;
  musician: Phaser.Input.Keyboard.Key;
}

interface EnemyBinding {
  state: EnemyState;
  sprite: Phaser.GameObjects.Sprite;
}

interface EnemyAttackEnvelope {
  binding: EnemyBinding;
  event: EnemyAttackEvent;
}

interface EnemyFrameStep {
  enemyBounds: AABB[];
  enemyBindingsByIndex: EnemyBinding[];
  enemyAttackBounds: AABB[];
  enemyAttackEnvelopes: EnemyAttackEnvelope[];
}

interface PendingPlayerAttack {
  timing: TimingResult;
  directionInput: DirectionalInput;
  fallbackDirection: 'left' | 'right';
  attackBounds: AABB;
}

const PLAYER_HITBOX_WIDTH = 20;
const PLAYER_HITBOX_HEIGHT = 28;
const ATTACK_BOX_WIDTH = TILE_SIZE * 1.3;
const ATTACK_BOX_HEIGHT = TILE_SIZE * 0.9;
const ATTACK_REACH = TILE_SIZE * 1.2;
const CONTACT_DAMAGE = 6;

const ENEMY_HIT_SFX: Record<EnemyId, AudioSfxId> = {
  petalSprite: 'petalSpriteHit',
  vineLasher: 'vineLasherHit',
  stoneSentinel: 'stoneSentinelHit',
  hummingbird: 'hummingbirdHit',
  xochipilli: 'stoneSentinelHit',
};

const ENEMY_DEATH_SFX: Record<EnemyId, AudioSfxId> = {
  petalSprite: 'petalSpriteDeath',
  vineLasher: 'vineLasherDeath',
  stoneSentinel: 'stoneSentinelDeath',
  hummingbird: 'hummingbirdDeath',
  xochipilli: 'bossPhaseChange',
};

export class GameScene extends Phaser.Scene {
  private progress: GameProgress = createInitialProgress({
    unlockedAbilities: ['windSlice', 'dash'],
  });

  private currentRoom: RoomDef = getRoom(this.progress.currentRoom);

  private gale!: Phaser.GameObjects.Sprite;

  private hud!: HudOverlay;

  private beatManager!: BeatManager;

  private audioManager!: AudioManager;

  private readonly physicsEngine = new PhysicsEngine({ tileSize: TILE_SIZE });

  private readonly inputStateManager = new InputStateManager();

  private combatEngine = new CombatEngine({
    health: this.progress.health,
    maxHealth: this.progress.maxHealth,
  });

  private readonly spawnManager = new RoomSpawnManager();

  private roomTiles: Phaser.GameObjects.Image[] = [];

  private enemies: EnemyBinding[] = [];

  private particles: GameplayParticles | null = null;

  private actionKeys: ActionKeys | null = null;

  private roomWorldSize = getRoomWorldSize(this.currentRoom);

  private playerBody: PhysicsBody = {
    bounds: {
      x: 0,
      y: 0,
      width: PLAYER_HITBOX_WIDTH,
      height: PLAYER_HITBOX_HEIGHT,
    },
    velocity: { x: 0, y: 0 },
    acceleration: { x: 0, y: 0 },
  };

  private galeFacing: -1 | 1 = 1;

  private playerGrounded = false;

  private playerTouchingWall = false;

  private wasGrounded = false;

  private currentBeatNumber = 0;

  private readonly processedEnemyAttackKeys = new Set<string>();

  private readonly processedSummonKeys = new Set<string>();

  private offBeatListener: (() => void) | null = null;

  private readonly onKeyboardDown = (event: KeyboardEvent): void => {
    this.inputStateManager.applyKeyboardEvent({
      type: 'keydown',
      key: event.key,
      code: event.code,
    });
  };

  private readonly onKeyboardUp = (event: KeyboardEvent): void => {
    this.inputStateManager.applyKeyboardEvent({
      type: 'keyup',
      key: event.key,
      code: event.code,
    });
  };

  constructor() {
    super(SCENE_KEYS.game);
  }

  create(): void {
    this.cameras.main.setBackgroundColor(0x071c27);

    this.gale = this.add.sprite(0, 0, TEXTURE_KEYS.gale).setDepth(25);
    this.gale.setScale(1.05);

    this.hud = new HudOverlay(this);

    this.beatManager = new BeatManager({
      startTime: this.time.now / 1000,
      getCurrentTime: () => this.time.now / 1000,
    });

    this.audioManager = new AudioManager({
      onBpmChange: (bpm) => this.beatManager.setBpm(bpm, this.time.now / 1000),
    });
    this.offBeatListener = this.beatManager.onBeat((event) => this.audioManager.handleBeat(event));

    this.syncHealthFromCombat();
    this.setRoom(this.progress.currentRoom, defaultGaleSpawnTile(this.currentRoom));
    this.configureInput();
    this.exposeDebugHooks();

    this.events.once(Phaser.Scenes.Events.SHUTDOWN, () => this.cleanup());
    this.events.once(Phaser.Scenes.Events.DESTROY, () => this.cleanup());
  }

  update(time: number, delta: number): void {
    const nowSeconds = time / 1000;

    this.beatManager.update(nowSeconds);
    this.audioManager.update();

    const beatNumber = this.beatManager.getCurrentBeat(nowSeconds);
    if (beatNumber !== this.currentBeatNumber) {
      this.currentBeatNumber = beatNumber;
      this.processedEnemyAttackKeys.clear();
      this.processedSummonKeys.clear();
    }

    this.hud.setBeat(this.beatManager.getVisualTiming(nowSeconds), this.beatManager.getBpm(nowSeconds));

    if (this.handleSceneShortcuts()) {
      return;
    }

    const inputSnapshot = this.inputStateManager.update({
      now: time,
      grounded: this.playerGrounded,
      touchingWall: this.playerTouchingWall,
      verticalVelocity: this.playerBody.velocity.y,
      abilities: this.progress.unlockedAbilities,
    });

    const pendingAttack = this.applyPlayerIntent(inputSnapshot, time, nowSeconds);
    const enemyFrame = this.stepEnemies(delta, time);

    const physicsStep = this.physicsEngine.stepPlayer({
      body: this.playerBody,
      tiles: this.currentRoom.tiles,
      deltaSeconds: Math.max(0, Math.min(0.05, delta / 1000)),
      enemies: enemyFrame.enemyBounds,
      playerAttacks: pendingAttack ? [pendingAttack.attackBounds] : [],
      enemyAttacks: enemyFrame.enemyAttackBounds,
    });

    this.playerBody = physicsStep.body;
    this.clampPlayerToRoom();

    this.playerGrounded = physicsStep.tile.grounded;
    this.playerTouchingWall = physicsStep.tile.wallContact.left || physicsStep.tile.wallContact.right;

    if (physicsStep.tile.landed && !this.wasGrounded) {
      this.audioManager.playSfx('land', { velocity: 0.65 });
    }
    this.wasGrounded = this.playerGrounded;

    this.resolvePlayerAttackHits(
      physicsStep.attackEnemyCollisions,
      enemyFrame.enemyBindingsByIndex,
      pendingAttack,
      time,
    );

    this.resolveEnemyAttackHits(
      physicsStep.enemyAttackCollisions,
      enemyFrame.enemyAttackEnvelopes,
      inputSnapshot.justPressed.parry,
      time,
    );

    this.resolveContactDamage(physicsStep.playerEnemyCollisions, enemyFrame.enemyBindingsByIndex, time);

    this.syncPlayerSpriteToBody();
    this.tryRoomTransition();
  }

  private configureInput(): void {
    const keyboard = this.input.keyboard;
    if (!keyboard) {
      return;
    }

    this.actionKeys = {
      pause: keyboard.addKey(Phaser.Input.Keyboard.KeyCodes.ESC),
      bossIntro: keyboard.addKey(Phaser.Input.Keyboard.KeyCodes.B),
      musician: keyboard.addKey(Phaser.Input.Keyboard.KeyCodes.M),
    };

    keyboard.on('keydown', this.onKeyboardDown);
    keyboard.on('keyup', this.onKeyboardUp);

    const resumeAudio = (): void => {
      void this.audioManager.resume();
    };

    this.input.once('pointerdown', resumeAudio);
    keyboard.once('keydown', resumeAudio);
  }

  private handleSceneShortcuts(): boolean {
    if (!this.actionKeys) {
      return false;
    }

    if (Phaser.Input.Keyboard.JustDown(this.actionKeys.pause)) {
      this.scene.launch(SCENE_KEYS.pause);
      this.scene.pause();
      return true;
    }

    if (Phaser.Input.Keyboard.JustDown(this.actionKeys.bossIntro)) {
      this.scene.launch(SCENE_KEYS.bossIntro, { resumeScene: SCENE_KEYS.game });
      this.scene.pause();
      return true;
    }

    if (Phaser.Input.Keyboard.JustDown(this.actionKeys.musician)) {
      this.scene.launch(SCENE_KEYS.musician, { resumeScene: SCENE_KEYS.game });
      this.scene.pause();
      return true;
    }

    return false;
  }

  private applyPlayerIntent(snapshot: InputStateSnapshot, nowMs: number, nowSeconds: number): PendingPlayerAttack | null {
    const axisX = Number(snapshot.actions.moveRight) - Number(snapshot.actions.moveLeft);
    this.playerBody.velocity.x = axisX * PLAYER_SPEED;

    if (axisX !== 0) {
      this.galeFacing = axisX > 0 ? 1 : -1;
    }

    if (snapshot.justPressed.jump && this.playerGrounded) {
      this.playerBody.velocity.y = JUMP_VELOCITY;
      this.audioManager.playSfx('jump');
    }

    if (snapshot.justPressed.dash && this.progress.unlockedAbilities.includes('dash')) {
      const timing = this.beatManager.getTimingAccuracy(nowSeconds);
      this.combatEngine.applyDashIframes(timing.rating, nowMs);

      const dashDirection = axisX !== 0 ? (axisX > 0 ? 1 : -1) : this.galeFacing;
      this.playerBody.velocity.x = dashDirection * DASH_SPEED;
      this.playerBody.velocity.y *= 0.35;

      this.galeFacing = dashDirection;

      if (this.particles) {
        emitDashParticles(this.particles, this.getPlayerCenter().x, this.getPlayerCenter().y);
      }

      this.audioManager.playSfx('dash', { pan: dashDirection * 0.25 });
    }

    if (!snapshot.justPressed.attack || !this.progress.unlockedAbilities.includes('windSlice')) {
      return null;
    }

    const timing = this.beatManager.getTimingAccuracy(nowSeconds);
    const directionInput: DirectionalInput = {
      left: snapshot.actions.moveLeft,
      right: snapshot.actions.moveRight,
      up: snapshot.actions.moveUp,
      down: snapshot.actions.moveDown,
    };
    const fallbackDirection = this.galeFacing > 0 ? 'right' : 'left';
    const direction = this.combatEngine.resolveWindSliceDirection(directionInput, fallbackDirection);

    const playerCenter = this.getPlayerCenter();
    const attackCenter = {
      x: playerCenter.x,
      y: playerCenter.y,
    };

    if (direction === 'left') {
      attackCenter.x -= ATTACK_REACH;
    } else if (direction === 'right') {
      attackCenter.x += ATTACK_REACH;
    } else if (direction === 'up') {
      attackCenter.y -= ATTACK_REACH;
    } else {
      attackCenter.y += ATTACK_REACH;
    }

    const attackBounds: AABB = {
      x: attackCenter.x - ATTACK_BOX_WIDTH / 2,
      y: attackCenter.y - ATTACK_BOX_HEIGHT / 2,
      width: ATTACK_BOX_WIDTH,
      height: ATTACK_BOX_HEIGHT,
    };

    if (this.particles) {
      const particleFacing = direction === 'left' ? -1 : direction === 'right' ? 1 : this.galeFacing;
      emitWindSliceParticles(this.particles, playerCenter.x, playerCenter.y, particleFacing);
    }

    this.audioManager.playWindSlice(undefined, {
      pan: this.galeFacing * 0.2,
      velocity: timing.rating === 'perfect' ? 1.15 : 1,
    });

    if (timing.rating === 'perfect') {
      this.audioManager.playSfx('perfectBeatChime', { velocity: 0.8 });
    }

    return {
      timing,
      directionInput,
      fallbackDirection,
      attackBounds,
    };
  }

  private stepEnemies(deltaMs: number, nowMs: number): EnemyFrameStep {
    const measureBeat = this.beatManager.getCurrentMeasureBeat(nowMs / 1000);
    const playerPosition = this.getPlayerCenter();

    const enemyBounds: AABB[] = [];
    const enemyBindingsByIndex: EnemyBinding[] = [];
    const enemyAttackBounds: AABB[] = [];
    const enemyAttackEnvelopes: EnemyAttackEnvelope[] = [];

    const nextEnemies: EnemyBinding[] = [];

    for (const enemy of this.enemies) {
      if (!enemy.sprite.active) {
        continue;
      }

      const result = tickEnemyAI(enemy.state, {
        deltaMs,
        nowMs,
        measureBeat,
        playerPosition,
        playerContact: this.overlaps(this.enemyBoundsFor(enemy.state), this.playerBody.bounds),
      });

      enemy.state = result.state;
      enemy.sprite.setPosition(result.state.position.x, result.state.position.y);

      if (result.state.velocity.x !== 0) {
        enemy.sprite.setFlipX(result.state.velocity.x < 0);
      }

      if (result.summons.length > 0) {
        this.spawnSummonedEnemies(enemy.state, result.summons, nowMs);
      }

      if (!result.state.alive) {
        this.finalizeEnemyDefeat(enemy);
        continue;
      }

      nextEnemies.push(enemy);

      enemyBounds.push(this.enemyBoundsFor(result.state));
      enemyBindingsByIndex.push(enemy);

      for (const attackEvent of result.attacks) {
        const dedupeKey = `${enemy.state.id}:${attackEvent.moveId}:${this.currentBeatNumber}`;
        if (this.processedEnemyAttackKeys.has(dedupeKey)) {
          continue;
        }

        this.processedEnemyAttackKeys.add(dedupeKey);

        enemyAttackBounds.push(this.enemyAttackBoundsFor(enemy.state, attackEvent));
        enemyAttackEnvelopes.push({
          binding: enemy,
          event: attackEvent,
        });
      }
    }

    this.enemies = nextEnemies;

    return {
      enemyBounds,
      enemyBindingsByIndex,
      enemyAttackBounds,
      enemyAttackEnvelopes,
    };
  }

  private resolvePlayerAttackHits(
    collisions: readonly PairCollision[],
    enemyBindingsByIndex: readonly EnemyBinding[],
    pendingAttack: PendingPlayerAttack | null,
    nowMs: number,
  ): void {
    if (!pendingAttack) {
      return;
    }

    const hitIndices = new Set<number>();
    for (const collision of collisions) {
      hitIndices.add(collision.targetIndex);
    }

    if (hitIndices.size === 0) {
      this.inputStateManager.reportAttackResult('miss', nowMs, false);
      return;
    }

    const firstIndex = [...hitIndices][0];
    const firstTarget = enemyBindingsByIndex[firstIndex];

    if (!firstTarget) {
      this.inputStateManager.reportAttackResult('miss', nowMs, false);
      return;
    }

    const sliceResult = this.combatEngine.windSlice({
      target: firstTarget.state.id,
      timing: pendingAttack.timing,
      directionInput: pendingAttack.directionInput,
      fallbackDirection: pendingAttack.fallbackDirection,
    });

    this.inputStateManager.reportAttackResult('hit', nowMs, pendingAttack.timing.rating !== 'miss');

    for (const enemyIndex of hitIndices) {
      const binding = enemyBindingsByIndex[enemyIndex];
      if (!binding || !binding.state.alive) {
        continue;
      }

      const damageResult = applyEnemyDamage(binding.state, sliceResult.totalDamage);
      binding.state = damageResult.state;

      this.audioManager.playSfx(ENEMY_HIT_SFX[binding.state.enemyId], { velocity: 0.95 });

      if (this.particles) {
        emitHitSparks(this.particles, binding.state.position.x, binding.state.position.y);
      }

      if (damageResult.phaseChanged !== null) {
        this.audioManager.playSfx('bossPhaseChange', { velocity: 0.9 });
        this.audioManager.setBossPhase(damageResult.phaseChanged);
      }

      if (damageResult.defeated) {
        this.finalizeEnemyDefeat(binding);
      }
    }
  }

  private resolveEnemyAttackHits(
    hitIndices: readonly number[],
    envelopes: readonly EnemyAttackEnvelope[],
    parryPressed: boolean,
    nowMs: number,
  ): void {
    if (hitIndices.length === 0) {
      return;
    }

    const pending = new Set<number>(hitIndices);

    if (parryPressed) {
      let parryIndex: number | null = null;

      for (const index of pending) {
        const event = envelopes[index];
        if (event?.event.attack.parryable) {
          parryIndex = index;
          break;
        }
      }

      if (parryIndex === null) {
        parryIndex = [...pending][0] ?? null;
      }

      if (parryIndex !== null) {
        const envelope = envelopes[parryIndex];
        if (envelope) {
          const parryResult = this.combatEngine.attemptParry({
            attack: envelope.event.attack,
            attackTimestamp: nowMs,
            inputTimestamp: nowMs,
          });

          if (parryResult.success) {
            this.audioManager.playSfx('parrySuccess', { velocity: 0.95 });

            if (this.particles) {
              const center = this.getPlayerCenter();
              emitHitSparks(this.particles, center.x, center.y - 8);
            }

            if (parryResult.rewardTriggered || parryResult.timing.rating === 'perfect') {
              this.audioManager.playSfx('perfectBeatChime', { velocity: 0.7 });
            }

            if (parryResult.burstDamage > 0 && envelope.binding.state.alive) {
              const damageResult = applyEnemyDamage(envelope.binding.state, parryResult.burstDamage);
              envelope.binding.state = damageResult.state;
              if (damageResult.defeated) {
                this.finalizeEnemyDefeat(envelope.binding);
              }
            }
          } else {
            this.audioManager.playSfx('parryFail', { velocity: 0.9 });
            this.applyPlayerDamage(envelope.event.attack.damage, envelope.binding.state.position, nowMs);
          }
        }

        pending.delete(parryIndex);
      }
    }

    for (const index of pending) {
      const envelope = envelopes[index];
      if (!envelope) {
        continue;
      }

      this.applyPlayerDamage(envelope.event.attack.damage, envelope.binding.state.position, nowMs);
    }
  }

  private resolveContactDamage(
    hitEnemyIndices: readonly number[],
    enemyBindingsByIndex: readonly EnemyBinding[],
    nowMs: number,
  ): void {
    if (hitEnemyIndices.length === 0) {
      return;
    }

    const firstIndex = hitEnemyIndices[0];
    const enemy = enemyBindingsByIndex[firstIndex];
    if (!enemy) {
      return;
    }

    this.applyPlayerDamage(CONTACT_DAMAGE, enemy.state.position, nowMs);
  }

  private applyPlayerDamage(amount: number, sourcePosition: Vector2, nowMs: number): void {
    const playerCenter = this.getPlayerCenter();
    const direction = this.directionFrom(sourcePosition, playerCenter);

    const damageResult = this.combatEngine.takeDamage({
      damage: amount,
      direction,
      timestamp: nowMs,
      knockbackForce: amount * 5,
    });

    if (!damageResult.applied) {
      return;
    }

    this.playerBody.velocity.x += damageResult.knockback.x * 0.8;
    this.playerBody.velocity.y += damageResult.knockback.y * 0.2;

    this.audioManager.playSfx('playerHit', { velocity: 1 });
    if (this.particles) {
      emitHitSparks(this.particles, playerCenter.x, playerCenter.y - 10);
    }

    this.syncHealthFromCombat();

    if (damageResult.isDead) {
      this.respawnInCurrentRoom();
    }
  }

  private respawnInCurrentRoom(): void {
    const spawnPoint = tileToWorldCenter(defaultGaleSpawnTile(this.currentRoom));
    this.setPlayerCenter(clampWorldPositionToRoom(spawnPoint, this.currentRoom));
    this.playerBody.velocity = { x: 0, y: 0 };
    this.playerBody.acceleration = { x: 0, y: 0 };

    this.combatEngine.heal(this.combatEngine.getMaxHealth());
    this.combatEngine.clearIframes();
    this.syncHealthFromCombat();

    this.audioManager.playSfx('savePointChime', { velocity: 0.7 });
  }

  private clampPlayerToRoom(): void {
    const center = this.getPlayerCenter();
    const clamped = clampWorldPositionToRoom(center, this.currentRoom);

    if (center.x === clamped.x && center.y === clamped.y) {
      return;
    }

    this.setPlayerCenter(clamped);

    if (center.x !== clamped.x) {
      this.playerBody.velocity.x = 0;
    }
    if (center.y !== clamped.y) {
      this.playerBody.velocity.y = 0;
    }
  }

  private setRoom(roomId: RoomId, spawnTile: TilePoint): void {
    this.currentRoom = getRoom(roomId);
    this.progress = {
      ...this.progress,
      currentRoom: roomId,
    };

    for (const tile of this.roomTiles) {
      tile.destroy();
    }
    this.roomTiles = renderRoomTiles(this, this.currentRoom).tiles;

    this.destroyEnemies();
    this.spawnEnemies(roomId);

    this.roomWorldSize = getRoomWorldSize(this.currentRoom);

    const spawnPoint = clampWorldPositionToRoom(tileToWorldCenter(spawnTile), this.currentRoom);
    this.setPlayerCenter(spawnPoint);
    this.playerBody.velocity = { x: 0, y: 0 };
    this.playerBody.acceleration = { x: 0, y: 0 };

    const camera = this.cameras.main;
    camera.setBounds(0, 0, this.roomWorldSize.width, this.roomWorldSize.height);
    camera.startFollow(this.gale, true, 0.18, 0.18);
    camera.setZoom(1.3);

    this.resetParticlesForRoom(roomId);
    this.hud.setRoomName(roomId);

    if (roomId === 'bossArena') {
      this.audioManager.setBossEncounterActive(true, 1);
    } else {
      this.audioManager.setBossEncounterActive(false);
    }
  }

  private spawnEnemies(roomId: RoomId): void {
    const spawned = this.spawnManager.spawnRoom(roomId);
    this.enemies = spawned.map((state) => {
      const sprite = this.add.sprite(state.position.x, state.position.y, ENEMY_TEXTURE_BY_ID[state.enemyId]).setDepth(20);
      if (state.enemyId === 'hummingbird') {
        sprite.setScale(0.92);
      } else if (state.enemyId === 'xochipilli') {
        sprite.setScale(1.2);
      }

      return {
        state,
        sprite,
      };
    });
  }

  private destroyEnemies(): void {
    for (const enemy of this.enemies) {
      enemy.sprite.destroy();
    }
    this.enemies = [];
  }

  private finalizeEnemyDefeat(enemy: EnemyBinding): void {
    if (!enemy.sprite.active || enemy.sprite.getData('defeatHandled') === true) {
      return;
    }

    enemy.sprite.setData('defeatHandled', true);

    this.spawnManager.markEnemyDefeated(enemy.state, this.currentRoom.id);

    if (enemy.state.enemyId === 'xochipilli') {
      this.progress = {
        ...this.progress,
        bossDefeated: true,
      };
      this.audioManager.notifyBossDefeated();
    }

    this.audioManager.playSfx(ENEMY_DEATH_SFX[enemy.state.enemyId], { velocity: 0.95 });

    this.tweens.add({
      targets: enemy.sprite,
      alpha: 0,
      duration: 220,
      ease: 'Quad.In',
      onComplete: () => enemy.sprite.destroy(),
    });
  }

  private spawnSummonedEnemies(
    sourceState: EnemyState,
    summons: readonly EnemySummonEvent[],
    nowMs: number,
  ): void {
    for (const summon of summons) {
      for (let index = 0; index < summon.count; index += 1) {
        const dedupeKey = `${sourceState.id}:${summon.summonEnemyId}:${this.currentBeatNumber}:${index}`;
        if (this.processedSummonKeys.has(dedupeKey)) {
          continue;
        }
        this.processedSummonKeys.add(dedupeKey);

        const offset = (index - (summon.count - 1) / 2) * TILE_SIZE;
        const summoned = createEnemyState(summon.summonEnemyId, {
          id: `${sourceState.id}-summon-${nowMs}-${index}`,
          x: sourceState.position.x + offset,
          y: sourceState.position.y + TILE_SIZE,
          patrolRadius: TILE_SIZE * 2,
        });

        const sprite = this.add.sprite(
          summoned.position.x,
          summoned.position.y,
          ENEMY_TEXTURE_BY_ID[summoned.enemyId],
        ).setDepth(20);

        if (summoned.enemyId === 'hummingbird') {
          sprite.setScale(0.92);
        }

        this.enemies.push({
          state: summoned,
          sprite,
        });
      }
    }
  }

  private tryRoomTransition(): void {
    const playerTile = worldToTile(this.getPlayerCenter());
    const transition = attemptRoomTransition(
      {
        ...this.progress,
        health: this.combatEngine.getHealth(),
        maxHealth: this.combatEngine.getMaxHealth(),
      },
      playerTile.x,
      playerTile.y,
    );

    if (!transition.transitioned || !transition.toRoom || transition.toX === undefined || transition.toY === undefined) {
      return;
    }

    this.progress = {
      ...transition.progress,
      health: this.combatEngine.getHealth(),
      maxHealth: this.combatEngine.getMaxHealth(),
    };

    this.setRoom(transition.toRoom, { x: transition.toX, y: transition.toY });
  }

  private resetParticlesForRoom(roomId: RoomId): void {
    if (this.particles) {
      destroyGameplayParticles(this.particles);
    }

    this.particles = createGameplayParticles(this, this.roomWorldSize);
    this.particles.waterfall.setVisible(roomId === 'waterfallClimb');
  }

  private syncPlayerSpriteToBody(): void {
    const center = this.getPlayerCenter();
    this.gale.setPosition(center.x, center.y);
    this.gale.setScale(this.playerGrounded ? 1.05 : 1.08);
    this.gale.setFlipX(this.galeFacing < 0);
  }

  private syncHealthFromCombat(): void {
    const health = this.combatEngine.getHealth();
    const maxHealth = this.combatEngine.getMaxHealth();

    this.progress = {
      ...this.progress,
      health,
      maxHealth,
    };

    this.hud.setHealth(health, maxHealth);
  }

  private getPlayerCenter(): Vector2 {
    return {
      x: this.playerBody.bounds.x + this.playerBody.bounds.width / 2,
      y: this.playerBody.bounds.y + this.playerBody.bounds.height / 2,
    };
  }

  private setPlayerCenter(position: Vector2): void {
    this.playerBody.bounds.x = position.x - this.playerBody.bounds.width / 2;
    this.playerBody.bounds.y = position.y - this.playerBody.bounds.height / 2;
    this.syncPlayerSpriteToBody();
  }

  private enemyBoundsFor(state: EnemyState): AABB {
    const width = state.enemyId === 'xochipilli' ? 36 : state.enemyId === 'stoneSentinel' ? 30 : 24;
    const height = state.enemyId === 'xochipilli' ? 38 : state.enemyId === 'hummingbird' ? 20 : 24;

    return {
      x: state.position.x - width / 2,
      y: state.position.y - height / 2,
      width,
      height,
    };
  }

  private enemyAttackBoundsFor(state: EnemyState, attackEvent: EnemyAttackEvent): AABB {
    const { hitbox } = attackEvent.attack;

    return {
      x: state.position.x + hitbox.offsetX - hitbox.width / 2,
      y: state.position.y + hitbox.offsetY - hitbox.height / 2,
      width: hitbox.width,
      height: hitbox.height,
    };
  }

  private overlaps(first: AABB, second: AABB): boolean {
    return (
      first.x < second.x + second.width
      && first.x + first.width > second.x
      && first.y < second.y + second.height
      && first.y + first.height > second.y
    );
  }

  private directionFrom(source: Vector2, target: Vector2): 'left' | 'right' | 'up' | 'down' {
    const deltaX = target.x - source.x;
    const deltaY = target.y - source.y;

    if (Math.abs(deltaX) >= Math.abs(deltaY)) {
      return deltaX >= 0 ? 'right' : 'left';
    }

    return deltaY >= 0 ? 'down' : 'up';
  }

  private exposeDebugHooks(): void {
    const root = globalThis as typeof globalThis & {
      __galeScene?: GameScene;
      render_game_to_text?: () => string;
      advanceTime?: (ms: number) => void;
    };

    root.__galeScene = this;
    root.render_game_to_text = () => {
      const player = this.getPlayerCenter();
      const payload = {
        coordinateSystem: 'origin at top-left, +x right, +y down',
        room: this.currentRoom.id,
        beat: this.beatManager.getVisualTiming(this.time.now / 1000),
        health: {
          current: this.combatEngine.getHealth(),
          max: this.combatEngine.getMaxHealth(),
        },
        player: {
          x: Number(player.x.toFixed(2)),
          y: Number(player.y.toFixed(2)),
          velocity: {
            x: Number(this.playerBody.velocity.x.toFixed(2)),
            y: Number(this.playerBody.velocity.y.toFixed(2)),
          },
          grounded: this.playerGrounded,
          facing: this.galeFacing,
        },
        enemies: this.enemies
          .filter((enemy) => enemy.state.alive && enemy.sprite.active)
          .map((enemy) => ({
            id: enemy.state.id,
            type: enemy.state.enemyId,
            x: Number(enemy.state.position.x.toFixed(2)),
            y: Number(enemy.state.position.y.toFixed(2)),
            hp: enemy.state.hp,
          })),
      };

      return JSON.stringify(payload);
    };

    root.advanceTime = (ms: number) => {
      const frameMs = 1000 / 60;
      const frames = Math.max(1, Math.round(ms / frameMs));

      for (let frame = 0; frame < frames; frame += 1) {
        const syntheticNow = this.time.now + frameMs * (frame + 1);
        this.update(syntheticNow, frameMs);
      }
    };
  }

  private cleanup(): void {
    for (const tile of this.roomTiles) {
      tile.destroy();
    }
    this.roomTiles = [];

    this.destroyEnemies();

    if (this.particles) {
      destroyGameplayParticles(this.particles);
      this.particles = null;
    }

    this.offBeatListener?.();
    this.offBeatListener = null;

    const keyboard = this.input.keyboard;
    if (keyboard) {
      keyboard.off('keydown', this.onKeyboardDown);
      keyboard.off('keyup', this.onKeyboardUp);
    }

    this.audioManager.dispose();
    this.hud?.destroy();

    const root = globalThis as typeof globalThis & {
      __galeScene?: GameScene;
      render_game_to_text?: () => string;
      advanceTime?: (ms: number) => void;
    };

    if (root.__galeScene === this) {
      delete root.__galeScene;
    }
    if (root.render_game_to_text !== undefined) {
      delete root.render_game_to_text;
    }
    if (root.advanceTime !== undefined) {
      delete root.advanceTime;
    }
  }
}

export default GameScene;
