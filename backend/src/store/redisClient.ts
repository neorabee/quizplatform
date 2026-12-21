export interface RedisLike {
  get(key: string): Promise<string | null>;
  set(key: string, value: string, ...args: Array<string | number>): Promise<unknown>;
  del(...keys: string[]): Promise<number>;
  keys(pattern: string): Promise<string[]>;
  pexpire(key: string, milliseconds: number): Promise<number>;
  quit?(): Promise<unknown>;
}
