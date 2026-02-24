export type PlayerState = 'idle' | 'running' | 'jumping' | 'falling' | 'wallSliding' | 'wallJumping' | 'dashing' | 'crouching' | 'attacking1' | 'attacking2' | 'attacking3' | 'attacking4' | 'heavyCharging' | 'parrying' | 'hurt' | 'dead';

export type TimingRating = 'perfect' | 'close' | 'miss';

export interface BeatEvent {
  beatNumber: number;
  measureBeat: 1 | 2 | 3 | 4;
  timestamp: number;
}

export interface TimingResult {
  rating: TimingRating;
  offsetMs: number;
}

export type AttackType = 'windSlice' | 'heavySlice' | 'dash' | 'parry' | 'stomp';

export interface DamageEvent {
  source: string;
  target: string;
  baseDamage: number;
  rhythmMultiplier: number;
  direction: 'left' | 'right' | 'up' | 'down';
}

export interface ComboState {
  hitCount: number; // 0-4
  allOnBeat: boolean;
}

export interface ParryState {
  consecutiveOnBeat: number; // 0-4
}

export type EnemyId = 'petalSprite' | 'vineLasher' | 'stoneSentinel' | 'hummingbird' | 'xochipilli';

export interface EnemyAttack {
  beatTarget: 1 | 2 | 3 | 4;
  parryable: boolean;
  damage: number;
  hitbox: { width: number; height: number; offsetX: number; offsetY: number };
}

export type BossPhase = 1 | 2 | 3;

export type RoomId = 'awakening' | 'flowerBridge' | 'waterfallClimb' | 'shrine' | 'canopyCrossing' | 'templeApproach' | 'bossArena';

export type TileType = 'empty' | 'solid' | 'oneWay' | 'spike' | 'water' | 'savePoint' | 'artifact' | 'bossDoor';

export interface RoomDef {
  id: RoomId;
  tiles: TileType[][]; // [y][x]
  spawns: { enemyId: EnemyId; x: number; y: number }[];
  transitions: { x: number; y: number; width: number; height: number; toRoom: RoomId; toX: number; toY: number }[];
  width: number;
  height: number;
}

export type Artifact = 'ehecatlMaskFragment';
export type AbilityId = 'windSlice' | 'dash';

export interface GameProgress {
  currentRoom: RoomId;
  unlockedAbilities: AbilityId[];
  bossDefeated: boolean;
  musicianFreed: boolean;
  savePoints: RoomId[];
  health: number;
  maxHealth: number;
}

export interface DialogueLine {
  speaker: 'tez' | 'gale' | 'xochipilli';
  text: string;
  portrait?: string;
}

export type DialogueSequence = DialogueLine[];

export type InstrumentLayer = 'percussion' | 'flute' | 'ambient';

export interface MusicState {
  activeLayers: InstrumentLayer[];
  bpm: number;
}

export type SoundEffect = 
  'windSlice1' | 'windSlice2' | 'windSlice3' | 'windSlice4' |
  'dash' | 'jump' | 'wallJump' | 'land' |
  'parrySuccess' | 'parryFail' | 'perfectTiming' | 'playerHurt' |
  'petalSpriteHit' | 'vineLasherWhip' | 'stoneSentinelSlam' | 'hummingbirdDive' |
  'xochipilliPhase' | 'artifactPickup' | 'musicianFreed' | 'savePoint' | 'beatClick';

export interface Vector2 {
  x: number;
  y: number;
}

export interface AABB {
  x: number;
  y: number;
  width: number;
  height: number;
}
