import { desc, eq, inArray } from "drizzle-orm";
import { z } from "zod";
import { db, getTxDb } from "@/db";
import {
  auditLogs,
  businessClaims,
  businesses,
  organizations,
  users,
} from "@/db/schema";
import {
  assertUserOwnsMediaKey,
  promoteReceiptProofToPermanentPrefix,
} from "@/modules/media/service";
import { uuidv7 } from "@/lib/uuidv7";

// Explicitly prohibits National ID (NID) uploads per PDPA 2026 & privacy rules
export const SubmitClaimSchema = z.object({
  businessId: z.string().uuid(),
  brandName: z.string().trim().min(2).max(120),
  tradeLicenseNo: z.string().trim().max(80).optional(),
  proofType: z.enum(["trade_license", "storefront_sign_photo", "phone_callback"]),
  privateR2Key: z.string().min(5).max(300).optional(),
});

export function assertClaimProofKeyOwnership(userId: string, privateR2Key: string): void {
  assertUserOwnsMediaKey(userId, privateR2Key, "tmp/claim_proof");
}

export async function listAdminPendingClaims(limit = 50) {
  const safeLimit = Math.min(Math.max(Math.floor(Number.isFinite(limit) ? limit : 50), 1), 200);
  return db
    .select({
      id: businessClaims.id,
      businessId: businessClaims.businessId,
      organizationId: businessClaims.organizationId,
      claimantUserId: businessClaims.claimantUserId,
      claimantDisplayName: users.displayName,
      proofType: businessClaims.proofType,
      privateR2Key: businessClaims.privateR2Key,
      status: businessClaims.status,
      createdAt: businessClaims.createdAt,
      businessNameEn: businesses.nameEn,
      businessSlug: businesses.slug,
      areaSlug: businesses.areaSlug,
      brandName: organizations.brandName,
      tradeLicenseNo: organizations.tradeLicenseNo,
    })
    .from(businessClaims)
    .innerJoin(businesses, eq(businessClaims.businessId, businesses.id))
    .innerJoin(organizations, eq(businessClaims.organizationId, organizations.id))
    .innerJoin(users, eq(businessClaims.claimantUserId, users.id))
    .where(inArray(businessClaims.status, ["pending", "under_review"]))
    .orderBy(desc(businessClaims.createdAt))
    .limit(safeLimit);
}

/**
 * Submits a race-safe merchant ownership claim.
 * Backed by partial unique index uq_active_claim on business_claims(business_id).
 */
export async function submitBusinessClaim(params: {
  claimantUserId: string;
  existingOrgId: string | null;
  input: z.infer<typeof SubmitClaimSchema>;
}) {
  let privateR2Key: string | null = null;
  if (params.input.privateR2Key) {
    assertClaimProofKeyOwnership(params.claimantUserId, params.input.privateR2Key);
    privateR2Key = await promoteReceiptProofToPermanentPrefix(
      params.claimantUserId,
      params.input.privateR2Key,
      "claim_proof"
    );
  }

  const txDb = getTxDb();

  return txDb.transaction(async (tx) => {
    let orgId = params.existingOrgId;
    if (!orgId) {
      orgId = uuidv7();
      await tx.insert(organizations).values({
        id: orgId,
        brandName: params.input.brandName,
        tradeLicenseNo: params.input.tradeLicenseNo ?? null,
        subscriptionTier: "free",
      });
    }

    const claimId = uuidv7();
    await tx.insert(businessClaims).values({
      id: claimId,
      businessId: params.input.businessId,
      organizationId: orgId,
      claimantUserId: params.claimantUserId,
      proofType: params.input.proofType,
      privateR2Key,
      status: "pending",
    });

    await tx.insert(auditLogs).values({
      id: uuidv7(),
      actorUserId: params.claimantUserId,
      action: "claim.submitted",
      entityType: "business_claim",
      entityId: claimId,
      diffKeysJsonb: { businessId: params.input.businessId, proofType: params.input.proofType },
    });

    return { claimId, organizationId: orgId, status: "pending" as const };
  });
}

/**
 * Admin state transition: approves or rejects a claim.
 * Approval links business -> organization and promotes claimant to merchant role.
 */
export async function decideBusinessClaim(params: {
  claimId: string;
  decision: "approved" | "rejected" | "revoked";
  adminUserId: string;
}) {
  const txDb = getTxDb();

  return txDb.transaction(async (tx) => {
    const [claim] = await tx
      .update(businessClaims)
      .set({ status: params.decision, updatedAt: new Date() })
      .where(eq(businessClaims.id, params.claimId))
      .returning();

    if (!claim) {
      throw new Error("Claim not found.");
    }

    if (params.decision === "approved") {
      await tx
        .update(businesses)
        .set({ organizationId: claim.organizationId, updatedAt: new Date() })
        .where(eq(businesses.id, claim.businessId));

      await tx
        .update(users)
        .set({
          role: "merchant",
          organizationId: claim.organizationId,
          updatedAt: new Date(),
        })
        .where(eq(users.id, claim.claimantUserId));
    }

    await tx.insert(auditLogs).values({
      id: uuidv7(),
      actorUserId: params.adminUserId,
      action: `claim.${params.decision}`,
      entityType: "business_claim",
      entityId: claim.id,
      diffKeysJsonb: { businessId: claim.businessId, organizationId: claim.organizationId },
    });

    return claim;
  });
}
