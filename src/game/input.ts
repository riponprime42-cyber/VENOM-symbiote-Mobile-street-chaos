export type ActionName = "transform" | "eat" | "lash" | "leap" | "claw";

/** Touch input state shared between the React touch layer and the engine. */
export class InputState {
  moveX = 0;
  moveY = 0;
  lookDX = 0;
  lookDY = 0;
  private queue: ActionName[] = [];

  press(a: ActionName) {
    this.queue.push(a);
  }
  take(): ActionName[] {
    const q = this.queue;
    this.queue = [];
    return q;
  }
  takeLook(): [number, number] {
    const r: [number, number] = [this.lookDX, this.lookDY];
    this.lookDX = 0;
    this.lookDY = 0;
    return r;
  }
  reset() {
    this.moveX = this.moveY = this.lookDX = this.lookDY = 0;
    this.queue = [];
  }
}
