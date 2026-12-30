declare module 'istextorbinary' {
  export function isText(buffer?: Buffer | Uint8Array, filename?: string): boolean | null;
  export function isBinary(buffer?: Buffer | Uint8Array, filename?: string): boolean | null;
  export function getEncoding(buffer?: Buffer | Uint8Array, opts?: unknown): string | null;
}