// Forge resolver entry point (manifest.yml function "resolver").
// Skeleton only: the Forge integration workstream wires @forge/resolver and the
// operations in src/shared/api.ts. Until then every call is denied (N1).
import type { ApiResult } from './shared/api.ts';

export async function handler(): Promise<ApiResult<never>> {
  return { ok: false, error: { code: 'ACCESS_DENIED', message: 'Sela resolver not implemented yet' } };
}
