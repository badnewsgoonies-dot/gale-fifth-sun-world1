import type { BeatEvent, BossPhase, EnemyAttack, EnemyId, RoomId, Vector2 } from '../shared/types';

export type MeasureBeat = BeatEvent['measureBeat'];

export type EnemyAIState =
  | 'idle'
  | 'patrolling'
  | 'attacking'
  | 'divebombing'
  | 'phaseShift'
  | 'defeated';

export type FacingDirection = -1 | 1;

export interface EnemyBaseState {
  id: string;
  spawnId?: string;
  enemyId: EnemyId;
  hp: number;
  maxHp: number;
  alive: boolean;
  aiState: EnemyAIState;
  position: Vector2;
  velocity: Vector2;
}

export interface PatrolBounds {
  minX: number;
  maxX: number;
}

export interface PetalSpriteState extends EnemyBaseState {
  enemyId: 'petalSprite';
  aiState: 'patrolling' | 'attacking' | 'defeated';
  direction: FacingDirection;
  patrolBounds: PatrolBounds;
  speed: number;
  contactCooldownMs: number;
  nextContactAttackAtMs: number;
}

export interface VineLasherState extends EnemyBaseState {
  enemyId: 'vineLasher';
  aiState: 'idle' | 'attacking' | 'defeated';
  attackBeats: readonly [2, 4];
}

export interface StoneSentinelState extends EnemyBaseState {
  enemyId: 'stoneSentinel';
  aiState: 'patrolling' | 'attacking' | 'defeated';
  direction: FacingDirection;
  patrolBounds: PatrolBounds;
  speed: number;
}

export interface HummingbirdState extends EnemyBaseState {
  enemyId: 'hummingbird';
  aiState: 'patrolling' | 'divebombing' | 'defeated';
  direction: FacingDirection;
  flightBounds: PatrolBounds;
  speed: number;
  anchorY: number;
  bobPhase: number;
  bobAmplitude: number;
}

export interface XochipilliState extends EnemyBaseState {
  enemyId: 'xochipilli';
  aiState: 'idle' | 'attacking' | 'phaseShift' | 'defeated';
  phase: BossPhase;
  bpm: number;
  activeVineSummons: number;
  maxVineSummons: number;
}

export type StandardEnemyState =
  | PetalSpriteState
  | VineLasherState
  | StoneSentinelState
  | HummingbirdState;

export type EnemyState = StandardEnemyState | XochipilliState;

export interface EnemyAttackEvent {
  sourceId: string;
  sourceEnemyId: EnemyId;
  moveId: string;
  beat: MeasureBeat;
  attack: EnemyAttack;
  unparryable: boolean;
  target?: Vector2;
}

export interface EnemySummonEvent {
  sourceId: string;
  summonEnemyId: EnemyId;
  count: number;
}

export interface EnemyTickInput {
  deltaMs: number;
  nowMs?: number;
  measureBeat?: MeasureBeat;
  playerPosition?: Vector2;
  playerContact?: boolean;
}

export interface EnemyTickResult<TState extends EnemyState> {
  state: TState;
  attacks: EnemyAttackEvent[];
  summons: EnemySummonEvent[];
}

export interface EnemyDamageResult<TState extends EnemyState> {
  state: TState;
  damageApplied: number;
  defeated: boolean;
  phaseChanged: BossPhase | null;
}

export interface EnemyDefinition {
  id: EnemyId;
  label: string;
  maxHp: number;
  defaultBpm: number | null;
  notes: string;
}

export interface EnemySpawnTemplate {
  spawnId: string;
  enemyId: EnemyId;
  x: number;
  y: number;
  patrolRadius?: number;
  direction?: FacingDirection;
}

export type RoomSpawnTable = Record<RoomId, readonly EnemySpawnTemplate[]>;

export interface SpawnFactoryOptions {
  id?: string;
  spawnId?: string;
  x?: number;
  y?: number;
  patrolRadius?: number;
  direction?: FacingDirection;
}
