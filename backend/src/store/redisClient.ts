export interface RedisLike {
  get(key: string): Promise<string | null>;
  set(key: string, value: string, ...args: Array<string | number>): Promise<unknown>;
  del(...keys: string[]): Promise<number>;
  keys(pattern: string): Promise<string[]>;
  pexpire(key: string, milliseconds: number): Promise<number>;
  /** Optional Redis primitives; fakes can omit them and get safe fallbacks. */
  mget?(...keys: string[]): Promise<Array<string | null>>;
  scan?(cursor: string, ...args: Array<string | number>): Promise<[string, string[]]>;
  eval?(script: string, numKeys: number, ...args: Array<string | number>): Promise<unknown>;
  quit?(): Promise<unknown>;
}
