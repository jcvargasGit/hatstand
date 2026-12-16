type Waiting = { isAlone: boolean; go: () => void };
type Lane = { together: number; alone: boolean; waiting: Waiting[] };

/**
 * Work about the same thing goes one at a time, in the order it was asked. Work that can go together waits only
 * for what must go alone. It lives in memory, because there is one server.
 */
export class Lanes {
  private readonly lanes = new Map<string, Lane>();

  alone<T>(name: string, work: () => Promise<T> | T): Promise<T> {
    return this.run(name, true, work);
  }

  together<T>(name: string, work: () => Promise<T> | T): Promise<T> {
    return this.run(name, false, work);
  }

  /** Alone in the lane of a task, and together in the lane of its client. */
  forTask<T>({ id, companyId }: { id: string; companyId: string }, work: () => Promise<T> | T): Promise<T> {
    return this.together(`client ${companyId}`, () => this.alone(`task ${id}`, work));
  }

  forClient<T>(companyId: string, work: () => Promise<T> | T): Promise<T> {
    return this.alone(`client ${companyId}`, work);
  }

  private async run<T>(name: string, isAlone: boolean, work: () => Promise<T> | T): Promise<T> {
    const lane = this.lanes.get(name) ?? { together: 0, alone: false, waiting: [] };
    this.lanes.set(name, lane);
    await new Promise<void>((go) => {
      lane.waiting.push({ isAlone, go });
      this.advance(lane);
    });
    try {
      return await work();
    } finally {
      if (isAlone) lane.alone = false;
      else lane.together -= 1;
      this.advance(lane);
      if (!lane.alone && lane.together === 0) this.lanes.delete(name);
    }
  }

  private advance(lane: Lane): void {
    for (let next = lane.waiting[0]; next && !lane.alone && !(next.isAlone && lane.together > 0); next = lane.waiting[0]) {
      lane.waiting.shift();
      if (next.isAlone) lane.alone = true;
      else lane.together += 1;
      next.go();
    }
  }
}
