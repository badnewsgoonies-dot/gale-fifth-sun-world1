import {
  ENEMY_DEFINITIONS,
  HUMMINGBIRD_DIVE_ATTACK,
  PETAL_CONTACT_ATTACK,
  STONE_SENTINEL_SLAM_ATTACK,
  VINE_LASH_ATTACK,
  XOCHIPILLI_PHASE_BPM,
  XOCHIPILLI_PHASE_PATTERNS,
} from './definitions';
import { HUMMINGBIRD_HP, PETAL_SPRITE_HP, STONE_SENTINEL_HP, VINE_LASHER_HP, XOCHIPILLI_HP } from '../shared/constants';
import type {
  BossPhase,
  EnemyAttack,
  EnemyId,
  Vector2,
} from '../shared/types';
import type {
  EnemyAttackEvent,
  EnemyDamageResult,
  EnemyState,
  EnemySummonEvent,
  EnemyTickInput,
  EnemyTickResult,
  FacingDirection,
  HummingbirdState,
  MeasureBeat,
  PetalSpriteState,
  SpawnFactoryOptions,
  StandardEnemyState,
  StoneSentinelState,
  VineLasherState,
  XochipilliState,
} from './types';

const DEFAULT_PETAL_SPEED = 70;
const DEFAULT_STONE_SPEED = 34;
const DEFAULT_HUMMINGBIRD_SPEED = 120;

const DEFAULT_PATROL_RADIUS = 48;
const DEFAULT_CONTACT_COOLDOWN_MS = 550;

const DEFAULT_HUMMINGBIRD_BOB_AMPLITUDE = 10;
const DEFAULT_HUMMINGBIRD_BOB_SPEED = 5;

export interface EnemyStateFactoryOptions extends SpawnFactoryOptions {
  hp?: number;
  activeVineSummons?: number;
  maxVineSummons?: number;
}

interface PatrolStep {
  x: number;
  direction: FacingDirection;
  velocityX: number;
}

const cloneVector = (vector: Vector2): Vector2 => ({
  x: vector.x,
  y: vector.y,
});

const cloneAttack = (attack: EnemyAttack, beat: MeasureBeat): EnemyAttack => ({
  beatTarget: beat,
  parryable: attack.parryable,
  damage: attack.damage,
  hitbox: {
    width: attack.hitbox.width,
    height: attack.hitbox.height,
    offsetX: attack.hitbox.offsetX,
    offsetY: attack.hitbox.offsetY,
  },
});

const clamp = (value: number, min: number, max: number): number => Math.min(max, Math.max(min, value));

const normalizeDirection = (direction: FacingDirection | undefined): FacingDirection => (direction === -1 ? -1 : 1);

const toDeltaSeconds = (deltaMs: number): number => Math.max(0, deltaMs) / 1000;

const createPatrolBounds = (centerX: number, patrolRadius: number): { minX: number; maxX: number } => {
  const radius = Math.max(0, Math.abs(patrolRadius));
  return {
    minX: centerX - radius,
    maxX: centerX + radius,
  };
};

const stepPatrolX = (
  x: number,
  direction: FacingDirection,
  speed: number,
  minX: number,
  maxX: number,
  deltaSeconds: number,
): PatrolStep => {
  if (deltaSeconds <= 0 || speed <= 0 || minX === maxX) {
    return {
      x,
      direction,
      velocityX: 0,
    };
  }

  const distance = direction * speed * deltaSeconds;
  const unclampedX = x + distance;

  if (unclampedX > maxX) {
    return {
      x: maxX,
      direction: -1,
      velocityX: 0,
    };
  }

  if (unclampedX < minX) {
    return {
      x: minX,
      direction: 1,
      velocityX: 0,
    };
  }

  return {
    x: unclampedX,
    direction,
    velocityX: distance / deltaSeconds,
  };
};

const createAttackEvent = (
  sourceId: string,
  sourceEnemyId: EnemyId,
  moveId: string,
  beat: MeasureBeat,
  attackTemplate: EnemyAttack,
  target?: Vector2,
): EnemyAttackEvent => {
  const next: EnemyAttackEvent = {
    sourceId,
    sourceEnemyId,
    moveId,
    beat,
    attack: cloneAttack(attackTemplate, beat),
    unparryable: !attackTemplate.parryable,
  };

  if (target) {
    next.target = cloneVector(target);
  }

  return next;
};

export const isUnparryableAttack = (attack: EnemyAttack): boolean => !attack.parryable;

export const isUnparryableAttackEvent = (event: EnemyAttackEvent): boolean => event.unparryable;

export const getBossPhaseFromHp = (hp: number, maxHp = XOCHIPILLI_HP): BossPhase => {
  const clampedHp = clamp(hp, 0, maxHp);
  const phaseChunk = maxHp / 3;

  if (clampedHp > phaseChunk * 2) {
    return 1;
  }

  if (clampedHp > phaseChunk) {
    return 2;
  }

  return 3;
};

export const getBossBpmForPhase = (phase: BossPhase): number => XOCHIPILLI_PHASE_BPM[phase];

const createEnemyBase = <TEnemyId extends EnemyId>(enemyId: TEnemyId, options: EnemyStateFactoryOptions, maxHp: number) => {
  const position: Vector2 = {
    x: options.x ?? 0,
    y: options.y ?? 0,
  };

  const hp = clamp(options.hp ?? maxHp, 0, maxHp);
  const id = options.id ?? options.spawnId ?? `${enemyId}@${position.x},${position.y}`;

  return {
    id,
    spawnId: options.spawnId,
    enemyId,
    hp,
    maxHp,
    alive: hp > 0,
    position,
    velocity: { x: 0, y: 0 },
  };
};

const createPetalSpriteState = (options: EnemyStateFactoryOptions = {}): PetalSpriteState => {
  const base = createEnemyBase('petalSprite', options, PETAL_SPRITE_HP);
  const patrolBounds = createPatrolBounds(base.position.x, options.patrolRadius ?? DEFAULT_PATROL_RADIUS);

  return {
    ...base,
    aiState: base.alive ? 'patrolling' : 'defeated',
    direction: normalizeDirection(options.direction),
    patrolBounds,
    speed: DEFAULT_PETAL_SPEED,
    contactCooldownMs: DEFAULT_CONTACT_COOLDOWN_MS,
    nextContactAttackAtMs: 0,
  };
};

const createVineLasherState = (options: EnemyStateFactoryOptions = {}): VineLasherState => {
  const base = createEnemyBase('vineLasher', options, VINE_LASHER_HP);

  return {
    ...base,
    aiState: base.alive ? 'idle' : 'defeated',
    attackBeats: [2, 4],
  };
};

const createStoneSentinelState = (options: EnemyStateFactoryOptions = {}): StoneSentinelState => {
  const base = createEnemyBase('stoneSentinel', options, STONE_SENTINEL_HP);
  const patrolBounds = createPatrolBounds(base.position.x, options.patrolRadius ?? DEFAULT_PATROL_RADIUS);

  return {
    ...base,
    aiState: base.alive ? 'patrolling' : 'defeated',
    direction: normalizeDirection(options.direction),
    patrolBounds,
    speed: DEFAULT_STONE_SPEED,
  };
};

const createHummingbirdState = (options: EnemyStateFactoryOptions = {}): HummingbirdState => {
  const base = createEnemyBase('hummingbird', options, HUMMINGBIRD_HP);
  const flightBounds = createPatrolBounds(base.position.x, options.patrolRadius ?? DEFAULT_PATROL_RADIUS);

  return {
    ...base,
    aiState: base.alive ? 'patrolling' : 'defeated',
    direction: normalizeDirection(options.direction),
    flightBounds,
    speed: DEFAULT_HUMMINGBIRD_SPEED,
    anchorY: base.position.y,
    bobPhase: 0,
    bobAmplitude: DEFAULT_HUMMINGBIRD_BOB_AMPLITUDE,
  };
};

export const createXochipilliState = (options: EnemyStateFactoryOptions = {}): XochipilliState => {
  const base = createEnemyBase('xochipilli', options, XOCHIPILLI_HP);
  const phase = getBossPhaseFromHp(base.hp, base.maxHp);

  return {
    ...base,
    aiState: base.alive ? 'idle' : 'defeated',
    phase,
    bpm: getBossBpmForPhase(phase),
    activeVineSummons: clamp(options.activeVineSummons ?? 0, 0, options.maxVineSummons ?? 2),
    maxVineSummons: Math.max(0, options.maxVineSummons ?? 2),
  };
};

export const createEnemyState = (enemyId: EnemyId, options: EnemyStateFactoryOptions = {}): EnemyState => {
  if (enemyId === 'petalSprite') {
    return createPetalSpriteState(options);
  }

  if (enemyId === 'vineLasher') {
    return createVineLasherState(options);
  }

  if (enemyId === 'stoneSentinel') {
    return createStoneSentinelState(options);
  }

  if (enemyId === 'hummingbird') {
    return createHummingbirdState(options);
  }

  return createXochipilliState(options);
};

const stepPetalSprite = (state: PetalSpriteState, input: EnemyTickInput): EnemyTickResult<PetalSpriteState> => {
  if (!state.alive) {
    return {
      state: {
        ...state,
        aiState: 'defeated',
        velocity: { x: 0, y: 0 },
      },
      attacks: [],
      summons: [],
    };
  }

  const deltaSeconds = toDeltaSeconds(input.deltaMs);
  const patrol = stepPatrolX(
    state.position.x,
    state.direction,
    state.speed,
    state.patrolBounds.minX,
    state.patrolBounds.maxX,
    deltaSeconds,
  );

  let nextState: PetalSpriteState = {
    ...state,
    aiState: 'patrolling',
    position: {
      x: patrol.x,
      y: state.position.y,
    },
    velocity: {
      x: patrol.velocityX,
      y: 0,
    },
    direction: patrol.direction,
  };

  const attacks: EnemyAttackEvent[] = [];
  const nowMs = input.nowMs ?? 0;

  if (input.playerContact && nowMs >= state.nextContactAttackAtMs) {
    attacks.push(
      createAttackEvent(
        state.id,
        state.enemyId,
        'contactSwipe',
        input.measureBeat ?? 1,
        PETAL_CONTACT_ATTACK,
        input.playerPosition,
      ),
    );

    nextState = {
      ...nextState,
      aiState: 'attacking',
      nextContactAttackAtMs: nowMs + state.contactCooldownMs,
    };
  }

  return {
    state: nextState,
    attacks,
    summons: [],
  };
};

const stepVineLasher = (state: VineLasherState, input: EnemyTickInput): EnemyTickResult<VineLasherState> => {
  if (!state.alive) {
    return {
      state: {
        ...state,
        aiState: 'defeated',
        velocity: { x: 0, y: 0 },
      },
      attacks: [],
      summons: [],
    };
  }

  const beat = input.measureBeat;
  const shouldAttack = beat !== undefined && state.attackBeats.includes(beat as 2 | 4);

  return {
    state: {
      ...state,
      aiState: shouldAttack ? 'attacking' : 'idle',
      velocity: { x: 0, y: 0 },
    },
    attacks: shouldAttack && beat !== undefined
      ? [createAttackEvent(state.id, state.enemyId, 'vineWhip', beat, VINE_LASH_ATTACK, input.playerPosition)]
      : [],
    summons: [],
  };
};

const stepStoneSentinel = (state: StoneSentinelState, input: EnemyTickInput): EnemyTickResult<StoneSentinelState> => {
  if (!state.alive) {
    return {
      state: {
        ...state,
        aiState: 'defeated',
        velocity: { x: 0, y: 0 },
      },
      attacks: [],
      summons: [],
    };
  }

  const beat = input.measureBeat;
  const shouldSlam = beat === 1;
  const deltaSeconds = shouldSlam ? 0 : toDeltaSeconds(input.deltaMs);
  const patrol = stepPatrolX(
    state.position.x,
    state.direction,
    state.speed,
    state.patrolBounds.minX,
    state.patrolBounds.maxX,
    deltaSeconds,
  );

  const nextState: StoneSentinelState = {
    ...state,
    aiState: shouldSlam ? 'attacking' : 'patrolling',
    direction: patrol.direction,
    position: {
      x: patrol.x,
      y: state.position.y,
    },
    velocity: {
      x: patrol.velocityX,
      y: 0,
    },
  };

  return {
    state: nextState,
    attacks: shouldSlam && beat !== undefined
      ? [createAttackEvent(state.id, state.enemyId, 'heavySlam', beat, STONE_SENTINEL_SLAM_ATTACK, input.playerPosition)]
      : [],
    summons: [],
  };
};

const stepHummingbird = (state: HummingbirdState, input: EnemyTickInput): EnemyTickResult<HummingbirdState> => {
  if (!state.alive) {
    return {
      state: {
        ...state,
        aiState: 'defeated',
        velocity: { x: 0, y: 0 },
      },
      attacks: [],
      summons: [],
    };
  }

  const deltaSeconds = toDeltaSeconds(input.deltaMs);
  const patrol = stepPatrolX(
    state.position.x,
    state.direction,
    state.speed,
    state.flightBounds.minX,
    state.flightBounds.maxX,
    deltaSeconds,
  );

  const nextBobPhase = state.bobPhase + deltaSeconds * DEFAULT_HUMMINGBIRD_BOB_SPEED;
  const beat = input.measureBeat;
  const shouldDivebomb = beat === 3;

  const nextY = shouldDivebomb && input.playerPosition
    ? state.position.y + Math.sign(input.playerPosition.y - state.position.y) * state.speed * deltaSeconds
    : state.anchorY + Math.sin(nextBobPhase) * state.bobAmplitude;

  const nextVelocityY = deltaSeconds > 0 ? (nextY - state.position.y) / deltaSeconds : 0;

  return {
    state: {
      ...state,
      aiState: shouldDivebomb ? 'divebombing' : 'patrolling',
      direction: patrol.direction,
      position: {
        x: patrol.x,
        y: nextY,
      },
      velocity: {
        x: patrol.velocityX,
        y: nextVelocityY,
      },
      bobPhase: nextBobPhase,
    },
    attacks: shouldDivebomb && beat !== undefined
      ? [createAttackEvent(state.id, state.enemyId, 'divebomb', beat, HUMMINGBIRD_DIVE_ATTACK, input.playerPosition)]
      : [],
    summons: [],
  };
};

const createBossSummonEvent = (state: XochipilliState): EnemySummonEvent => ({
  sourceId: state.id,
  summonEnemyId: 'vineLasher',
  count: 1,
});

export const setBossActiveVineSummons = (state: XochipilliState, activeVines: number): XochipilliState => ({
  ...state,
  activeVineSummons: clamp(activeVines, 0, state.maxVineSummons),
});

export const tickXochipilliAI = (state: XochipilliState, input: EnemyTickInput): EnemyTickResult<XochipilliState> => {
  if (!state.alive) {
    return {
      state: {
        ...state,
        aiState: 'defeated',
        velocity: { x: 0, y: 0 },
      },
      attacks: [],
      summons: [],
    };
  }

  const beat = input.measureBeat;
  if (beat === undefined) {
    return {
      state: {
        ...state,
        velocity: { x: 0, y: 0 },
      },
      attacks: [],
      summons: [],
    };
  }

  const phasePatterns = XOCHIPILLI_PHASE_PATTERNS[state.phase].filter((pattern) => pattern.beat === beat);

  const attacks = phasePatterns.map((pattern) =>
    createAttackEvent(
      state.id,
      state.enemyId,
      pattern.moveId,
      beat,
      pattern.attack,
      pattern.tracksPlayer ? input.playerPosition : undefined,
    ),
  );

  let nextState: XochipilliState = {
    ...state,
    aiState: attacks.length > 0 ? 'attacking' : 'idle',
    velocity: { x: 0, y: 0 },
  };

  const summons: EnemySummonEvent[] = [];
  if (
    state.phase >= 2
    && (beat === 2 || beat === 4)
    && nextState.activeVineSummons < nextState.maxVineSummons
  ) {
    nextState = {
      ...nextState,
      activeVineSummons: nextState.activeVineSummons + 1,
    };
    summons.push(createBossSummonEvent(nextState));
  }

  return {
    state: nextState,
    attacks,
    summons,
  };
};

export const tickStandardEnemyAI = <TState extends StandardEnemyState>(
  state: TState,
  input: EnemyTickInput,
): EnemyTickResult<TState> => {
  const stepped = (() => {
    if (state.enemyId === 'petalSprite') {
      return stepPetalSprite(state, input);
    }

    if (state.enemyId === 'vineLasher') {
      return stepVineLasher(state, input);
    }

    if (state.enemyId === 'stoneSentinel') {
      return stepStoneSentinel(state, input);
    }

    return stepHummingbird(state, input);
  })();

  return {
    state: stepped.state as TState,
    attacks: stepped.attacks,
    summons: stepped.summons,
  };
};

export const tickEnemyAI = <TState extends EnemyState>(state: TState, input: EnemyTickInput): EnemyTickResult<TState> => {
  if (state.enemyId === 'xochipilli') {
    const bossTick = tickXochipilliAI(state, input);
    return {
      state: bossTick.state as TState,
      attacks: bossTick.attacks,
      summons: bossTick.summons,
    };
  }

  const enemyTick = tickStandardEnemyAI(state, input);
  return {
    state: enemyTick.state as TState,
    attacks: enemyTick.attacks,
    summons: enemyTick.summons,
  };
};

export const applyEnemyDamage = <TState extends EnemyState>(state: TState, rawDamage: number): EnemyDamageResult<TState> => {
  const damage = Math.max(0, rawDamage);
  if (!state.alive || damage <= 0) {
    return {
      state,
      damageApplied: 0,
      defeated: !state.alive,
      phaseChanged: null,
    };
  }

  const hp = clamp(state.hp - damage, 0, state.maxHp);
  const alive = hp > 0;

  if (state.enemyId === 'xochipilli') {
    const previousPhase = state.phase;
    const nextPhase = getBossPhaseFromHp(hp, state.maxHp);
    const phaseChanged = alive && nextPhase !== previousPhase ? nextPhase : null;

    const nextBossState: XochipilliState = {
      ...state,
      hp,
      alive,
      phase: nextPhase,
      bpm: getBossBpmForPhase(nextPhase),
      aiState: alive
        ? (phaseChanged === null ? state.aiState : 'phaseShift')
        : 'defeated',
    };

    return {
      state: nextBossState as TState,
      damageApplied: damage,
      defeated: !alive,
      phaseChanged,
    };
  }

  const nextState = {
    ...state,
    hp,
    alive,
    aiState: alive ? state.aiState : 'defeated',
  } as TState;

  return {
    state: nextState,
    damageApplied: damage,
    defeated: !alive,
    phaseChanged: null,
  };
};

export const getEnemyDefinition = (enemyId: EnemyId) => ENEMY_DEFINITIONS[enemyId];
