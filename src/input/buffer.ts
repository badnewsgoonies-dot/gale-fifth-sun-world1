import type { ActionState, InputAction } from './actions';
import { cloneActionState } from './actions';

export interface BufferedInputFrame {
  frame: number;
  timestamp: number;
  actions: ActionState;
  justPressed: ActionState;
}

export interface BufferedFrameQuery {
  afterFrame?: number;
  beforeOrAtFrame?: number;
  withinFrames?: number;
}

function cloneFrame(frame: BufferedInputFrame): BufferedInputFrame {
  return {
    frame: frame.frame,
    timestamp: frame.timestamp,
    actions: cloneActionState(frame.actions),
    justPressed: cloneActionState(frame.justPressed),
  };
}

export class InputBuffer {
  private readonly frames: BufferedInputFrame[] = [];

  constructor(private readonly maxFrames: number = 10) {}

  public pushFrame(frame: BufferedInputFrame): void {
    this.frames.push(cloneFrame(frame));

    if (this.frames.length > this.maxFrames) {
      const overflow = this.frames.length - this.maxFrames;
      this.frames.splice(0, overflow);
    }
  }

  public clear(): void {
    this.frames.length = 0;
  }

  public getFrames(): BufferedInputFrame[] {
    return this.frames.map(cloneFrame);
  }

  public getLatestFrame(): BufferedInputFrame | undefined {
    const latest = this.frames[this.frames.length - 1];
    return latest === undefined ? undefined : cloneFrame(latest);
  }

  public wasActionPressed(action: InputAction, withinFrames: number = this.maxFrames): boolean {
    const floorFrame = this.getRecentFloorFrame(withinFrames);

    for (let index = this.frames.length - 1; index >= 0; index -= 1) {
      const frame = this.frames[index];
      if (frame.frame < floorFrame) {
        return false;
      }
      if (frame.actions[action]) {
        return true;
      }
    }

    return false;
  }

  public getMostRecentJustPressedFrame(action: InputAction, query: BufferedFrameQuery = {}): number | null {
    const afterFrame = query.afterFrame ?? Number.NEGATIVE_INFINITY;
    const latestFrame = this.frames.length > 0
      ? this.frames[this.frames.length - 1].frame
      : Number.NEGATIVE_INFINITY;
    const beforeOrAtFrame = query.beforeOrAtFrame ?? latestFrame;
    const withinFrames = query.withinFrames ?? this.maxFrames;
    const floorFrame = beforeOrAtFrame - withinFrames + 1;

    for (let index = this.frames.length - 1; index >= 0; index -= 1) {
      const frame = this.frames[index];
      if (frame.frame > beforeOrAtFrame) {
        continue;
      }
      if (frame.frame < floorFrame) {
        return null;
      }
      if (frame.frame <= afterFrame) {
        continue;
      }
      if (frame.justPressed[action]) {
        return frame.frame;
      }
    }

    return null;
  }

  private getRecentFloorFrame(withinFrames: number): number {
    const latest = this.frames[this.frames.length - 1];
    if (latest === undefined) {
      return Number.POSITIVE_INFINITY;
    }

    return latest.frame - withinFrames + 1;
  }
}
