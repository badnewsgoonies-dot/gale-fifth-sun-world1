export type InputAction =
  | 'moveLeft'
  | 'moveRight'
  | 'moveUp'
  | 'moveDown'
  | 'jump'
  | 'attack'
  | 'parry'
  | 'dash'
  | 'heavyAttack';

export interface ActionState {
  moveLeft: boolean;
  moveRight: boolean;
  moveUp: boolean;
  moveDown: boolean;
  jump: boolean;
  attack: boolean;
  parry: boolean;
  dash: boolean;
  heavyAttack: boolean;
}

export interface KeyInput {
  key?: string;
  code?: string;
}

export type KeyBindings = Readonly<Record<InputAction, readonly string[]>>;

const SPACE_TOKENS = new Set([' ', 'space', 'spacebar']);

export const DEFAULT_KEY_BINDINGS: KeyBindings = {
  moveLeft: ['a', 'arrowleft', 'keya'],
  moveRight: ['d', 'arrowright', 'keyd'],
  moveUp: ['w', 'arrowup', 'keyw'],
  moveDown: ['s', 'arrowdown', 'keys'],
  jump: ['w', 'arrowup', 'keyw', ' ', 'space', 'spacebar'],
  attack: ['j', 'z', 'keyj', 'keyz'],
  parry: ['k', 'x', 'keyk', 'keyx'],
  dash: ['l', 'c', 'shift', 'shiftleft', 'shiftright', 'keyl', 'keyc'],
  heavyAttack: ['i', 'u', 'keyi', 'keyu'],
};

const ACTION_ORDER: readonly InputAction[] = [
  'moveLeft',
  'moveRight',
  'moveUp',
  'moveDown',
  'jump',
  'attack',
  'parry',
  'dash',
  'heavyAttack',
];

export function createEmptyActionState(): ActionState {
  return {
    moveLeft: false,
    moveRight: false,
    moveUp: false,
    moveDown: false,
    jump: false,
    attack: false,
    parry: false,
    dash: false,
    heavyAttack: false,
  };
}

export function cloneActionState(state: ActionState): ActionState {
  return { ...state };
}

export function getJustPressedActions(previous: ActionState, current: ActionState): ActionState {
  return {
    moveLeft: current.moveLeft && !previous.moveLeft,
    moveRight: current.moveRight && !previous.moveRight,
    moveUp: current.moveUp && !previous.moveUp,
    moveDown: current.moveDown && !previous.moveDown,
    jump: current.jump && !previous.jump,
    attack: current.attack && !previous.attack,
    parry: current.parry && !previous.parry,
    dash: current.dash && !previous.dash,
    heavyAttack: current.heavyAttack && !previous.heavyAttack,
  };
}

export function normalizeKeyToken(token: string): string {
  if (token === ' ') {
    return 'space';
  }

  const normalized = token.trim().toLowerCase();
  if (SPACE_TOKENS.has(normalized)) {
    return 'space';
  }
  return normalized;
}

function normalizeKeyBindings(bindings: Partial<KeyBindings>): KeyBindings {
  const merged: Record<InputAction, readonly string[]> = {
    ...DEFAULT_KEY_BINDINGS,
    ...bindings,
  };

  const normalized = {} as Record<InputAction, readonly string[]>;
  for (const action of ACTION_ORDER) {
    normalized[action] = merged[action].map(normalizeKeyToken);
  }

  return normalized;
}

function normalizeInput(input: string | KeyInput): string[] {
  if (typeof input === 'string') {
    return [normalizeKeyToken(input)];
  }

  const tokens: string[] = [];
  if (input.key !== undefined && input.key.length > 0) {
    tokens.push(normalizeKeyToken(input.key));
  }
  if (input.code !== undefined && input.code.length > 0) {
    tokens.push(normalizeKeyToken(input.code));
  }

  return tokens;
}

export class KeyboardInputMapper {
  private readonly bindings: KeyBindings;
  private readonly pressedTokens = new Set<string>();

  constructor(bindings: Partial<KeyBindings> = {}) {
    this.bindings = normalizeKeyBindings(bindings);
  }

  public setKeyState(input: string | KeyInput, pressed: boolean): void {
    const tokens = normalizeInput(input);
    for (const token of tokens) {
      if (pressed) {
        this.pressedTokens.add(token);
      } else {
        this.pressedTokens.delete(token);
      }
    }
  }

  public applyKeyboardEvent(event: KeyInput & { type: 'keydown' | 'keyup' }): void {
    this.setKeyState(event, event.type === 'keydown');
  }

  public getActionState(): ActionState {
    const next = createEmptyActionState();

    for (const action of ACTION_ORDER) {
      const keys = this.bindings[action];
      next[action] = keys.some((token) => this.pressedTokens.has(token));
    }

    return next;
  }

  public clear(): void {
    this.pressedTokens.clear();
  }
}
