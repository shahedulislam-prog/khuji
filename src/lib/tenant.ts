import { and, eq, type SQL } from "drizzle-orm";
import type { PgColumn } from "drizzle-orm/pg-core";

export interface TenantContext {
  readonly organizationId: string;
  readonly actorUserId: string;
  /**
   * Produces a mandatory SQL WHERE predicate scoping any query strictly to the
   * server-verified organizationId. Prevents cross-tenant IDOR across B2B BI endpoints.
   */
  scope<TCol extends PgColumn>(orgIdColumn: TCol, ...extra: Array<SQL | undefined>): SQL;
}

export class TenantScopeError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "TenantScopeError";
  }
}

/**
 * Enforces strict multi-tenant boundary for all B2B Merchant Portal repository operations.
 * organizationId MUST come from the verified server-side Better Auth session — NEVER from client params.
 */
export async function withTenantScope<T>(
  sessionOrgId: string | null | undefined,
  actorUserId: string | null | undefined,
  operation: (tenant: TenantContext) => Promise<T>
): Promise<T> {
  if (!sessionOrgId || typeof sessionOrgId !== "string" || sessionOrgId.trim().length < 8) {
    throw new TenantScopeError("Forbidden: missing verified organizationId in server session.");
  }
  if (!actorUserId || typeof actorUserId !== "string") {
    throw new TenantScopeError("Forbidden: missing verified actorUserId in server session.");
  }

  const frozenOrgId = sessionOrgId.trim();
  const frozenActorId = actorUserId.trim();

  const ctx: TenantContext = Object.freeze({
    organizationId: frozenOrgId,
    actorUserId: frozenActorId,
    scope(orgIdColumn: PgColumn, ...extra: Array<SQL | undefined>) {
      const validExtra = extra.filter((e): e is SQL => Boolean(e));
      return validExtra.length > 0
        ? and(eq(orgIdColumn, frozenOrgId), ...validExtra)!
        : eq(orgIdColumn, frozenOrgId);
    },
  });

  return operation(ctx);
}
