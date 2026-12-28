import crypto from "crypto";
import { and, desc, eq, inArray, sql } from "drizzle-orm";
import { db, getTxDb } from "@/db";
import {
  businesses,
  loyaltyCards,
  loyaltyPrograms,
  loyaltyTransactions,
  merchantOffers,
  organizations,
  users,
} from "@/db/schema";
import { withTenantScope } from "@/lib/tenant";
import {
  isLocalDemoMode,
  localGetMerchantInsights,
  localIssueStampOrRedeem,
  readLocalStore,
  writeLocalStore,
} from "@/lib/local-store";
import { uuidv7 } from "@/lib/uuidv7";

export type CardType = "stamp" | "points" | "tier";
export type CustomerSegment = "VIP" | "Loyal" | "At Risk" | "New";
export type ChurnRisk = "low" | "medium" | "high";

export interface CustomerSegmentResult {
  segment: CustomerSegment;
  churnRisk: ChurnRisk;
  daysSinceLastVisit: number;
  estimatedClvBdt: number;
  suggestedAction: string;
}

export function generateCardCode(): string {
  const token = crypto.randomBytes(3).toString("hex").toUpperCase();
  return `KJ-${token}`;
}

export function computeTier(lifetimeVisits: number, lifetimeSpendBdt: number): "member" | "silver" | "gold" {
  if (lifetimeVisits >= 10 || lifetimeSpendBdt >= 5000) return "gold";
  if (lifetimeVisits >= 4 || lifetimeSpendBdt >= 1500) return "silver";
  return "member";
}

/**
 * Deterministic RFM-based customer intelligence:
 * computes segment, churn risk, 12-month projected CLV, and an actionable retention campaign.
 */
export function segmentCustomer(input: {
  lifetimeVisits: number;
  lifetimeSpendBdt: number;
  lastActivityAt: Date;
  now?: Date;
}): CustomerSegmentResult {
  const now = input.now ?? new Date();
  const msDiff = Math.max(0, now.getTime() - input.lastActivityAt.getTime());
  const daysSinceLastVisit = Math.floor(msDiff / (1000 * 60 * 60 * 24));
  const avgSpend = input.lifetimeVisits > 0 ? input.lifetimeSpendBdt / input.lifetimeVisits : 0;
  const projectedAnnualVisits = Math.max(input.lifetimeVisits, 1) * (daysSinceLastVisit > 45 ? 1.5 : 4);
  const estimatedClvBdt = Math.round(avgSpend * projectedAnnualVisits);

  if (input.lifetimeVisits >= 8 && daysSinceLastVisit <= 21) {
    return {
      segment: "VIP",
      churnRisk: "low",
      daysSinceLastVisit,
      estimatedClvBdt,
      suggestedAction: "Invite to Gold early-access tasting or bonus double-stamp day.",
    };
  }

  if (daysSinceLastVisit >= 30 && input.lifetimeVisits >= 2) {
    return {
      segment: "At Risk",
      churnRisk: daysSinceLastVisit >= 45 ? "high" : "medium",
      daysSinceLastVisit,
      estimatedClvBdt,
      suggestedAction: "Send a 15% return-visit perk valid for 7 days to win back this regular.",
    };
  }

  if (input.lifetimeVisits >= 3) {
    return {
      segment: "Loyal",
      churnRisk: daysSinceLastVisit >= 20 ? "medium" : "low",
      daysSinceLastVisit,
      estimatedClvBdt,
      suggestedAction: "Nudge toward next reward milestone with a 2x stamp afternoon window.",
    };
  }

  return {
    segment: "New",
    churnRisk: daysSinceLastVisit >= 21 ? "medium" : "low",
    daysSinceLastVisit,
    estimatedClvBdt,
    suggestedAction: "Offer a 2nd-visit bonus stamp to convert first-timer into a repeat guest.",
  };
}

export async function listOrgLoyaltyPrograms(sessionOrgId: string | null, actorUserId: string) {
  return withTenantScope(sessionOrgId, actorUserId, async (tenant) => {
    if (isLocalDemoMode()) {
      const store = readLocalStore();
      return store.programs
        .filter((p) => p.organizationId === tenant.organizationId)
        .map((p) => ({
          ...p,
          createdAt: new Date(p.createdAt),
          memberCount: store.cards.filter((c) => c.programId === p.id).length,
        }));
    }
    const programs = await db
      .select({
        id: loyaltyPrograms.id,
        organizationId: loyaltyPrograms.organizationId,
        businessId: loyaltyPrograms.businessId,
        name: loyaltyPrograms.name,
        cardType: loyaltyPrograms.cardType,
        stampsRequired: loyaltyPrograms.stampsRequired,
        pointsPer100Bdt: loyaltyPrograms.pointsPer100Bdt,
        rewardTitle: loyaltyPrograms.rewardTitle,
        accentColor: loyaltyPrograms.accentColor,
        isActive: loyaltyPrograms.isActive,
        createdAt: loyaltyPrograms.createdAt,
      })
      .from(loyaltyPrograms)
      .where(tenant.scope(loyaltyPrograms.organizationId))
      .orderBy(desc(loyaltyPrograms.createdAt));

    const cardCounts = await db
      .select({
        programId: loyaltyCards.programId,
        memberCount: sql<number>`COUNT(*)::int`,
      })
      .from(loyaltyCards)
      .where(tenant.scope(loyaltyCards.organizationId))
      .groupBy(loyaltyCards.programId);

    const countMap = new Map(cardCounts.map((c) => [c.programId, c.memberCount]));
    return programs.map((p) => ({
      ...p,
      memberCount: countMap.get(p.id) ?? 0,
    }));
  });
}

export async function createLoyaltyProgram(params: {
  sessionOrgId: string | null;
  actorUserId: string;
  businessId?: string | null;
  name: string;
  cardType: CardType;
  stampsRequired: number;
  pointsPer100Bdt: number;
  rewardTitle: string;
  accentColor?: string;
}) {
  return withTenantScope(params.sessionOrgId, params.actorUserId, async (tenant) => {
    if (isLocalDemoMode()) {
      const store = readLocalStore();
      const created = {
        id: uuidv7(),
        organizationId: tenant.organizationId,
        businessId: params.businessId || null,
        name: params.name.trim(),
        cardType: params.cardType,
        stampsRequired: Math.min(Math.max(params.stampsRequired, 2), 20),
        pointsPer100Bdt: Math.min(Math.max(params.pointsPer100Bdt, 1), 100),
        rewardTitle: params.rewardTitle.trim(),
        accentColor: params.accentColor ?? "#D0E870",
        isActive: true,
        createdAt: new Date().toISOString(),
      };
      store.programs.unshift(created);
      writeLocalStore(store);
      return created;
    }
    if (params.businessId) {
      const [branch] = await db
        .select({ id: businesses.id })
        .from(businesses)
        .where(tenant.scope(businesses.organizationId, eq(businesses.id, params.businessId)))
        .limit(1);
      if (!branch) {
        throw new Error("Branch does not belong to your organization.");
      }
    }

    const [created] = await db
      .insert(loyaltyPrograms)
      .values({
        id: uuidv7(),
        organizationId: tenant.organizationId,
        businessId: params.businessId || null,
        name: params.name.trim(),
        cardType: params.cardType,
        stampsRequired: Math.min(Math.max(params.stampsRequired, 2), 20),
        pointsPer100Bdt: Math.min(Math.max(params.pointsPer100Bdt, 1), 100),
        rewardTitle: params.rewardTitle.trim(),
        accentColor: params.accentColor ?? "#D0E870",
        isActive: true,
      })
      .returning();

    return created;
  });
}

export async function toggleLoyaltyProgram(params: {
  sessionOrgId: string | null;
  actorUserId: string;
  programId: string;
  isActive: boolean;
}) {
  return withTenantScope(params.sessionOrgId, params.actorUserId, async (tenant) => {
    if (isLocalDemoMode()) {
      const store = readLocalStore();
      const prog = store.programs.find(
        (p) => p.id === params.programId && p.organizationId === tenant.organizationId
      );
      if (!prog) throw new Error("Loyalty program not found in your organization.");
      prog.isActive = params.isActive;
      writeLocalStore(store);
      return prog;
    }
    const [updated] = await db
      .update(loyaltyPrograms)
      .set({ isActive: params.isActive, updatedAt: new Date() })
      .where(tenant.scope(loyaltyPrograms.organizationId, eq(loyaltyPrograms.id, params.programId)))
      .returning();
    if (!updated) throw new Error("Loyalty program not found in your organization.");
    return updated;
  });
}

export async function issueLoyaltyStampOrRedeem(params: {
  sessionOrgId: string | null;
  actorUserId: string;
  programId?: string;
  businessId?: string | null;
  cardCode?: string;
  customerEmail?: string;
  action: "earn" | "redeem";
  stamps?: number;
  spendBdt?: number;
  note?: string;
}) {
  return withTenantScope(params.sessionOrgId, params.actorUserId, async (tenant) => {
    if (isLocalDemoMode()) {
      return localIssueStampOrRedeem({
        orgId: tenant.organizationId,
        actorUserId: tenant.actorUserId,
        programId: params.programId,
        businessId: params.businessId,
        cardCode: params.cardCode,
        customerEmail: params.customerEmail,
        action: params.action,
        stamps: params.stamps,
        spendBdt: params.spendBdt,
        note: params.note,
      });
    }
    const txDb = getTxDb();

    return txDb.transaction(async (tx) => {
      let cardRow:
        | (typeof loyaltyCards.$inferSelect & { stampsRequired: number; pointsPer100Bdt: number })
        | undefined;

      if (params.cardCode) {
        const normalizedCode = params.cardCode.trim().toUpperCase();
        const rows = await tx
          .select({
            card: loyaltyCards,
            stampsRequired: loyaltyPrograms.stampsRequired,
            pointsPer100Bdt: loyaltyPrograms.pointsPer100Bdt,
          })
          .from(loyaltyCards)
          .innerJoin(loyaltyPrograms, eq(loyaltyPrograms.id, loyaltyCards.programId))
          .where(
            tenant.scope(
              loyaltyCards.organizationId,
              eq(loyaltyCards.cardCode, normalizedCode)
            )
          )
          .limit(1);

        if (rows[0]) {
          cardRow = {
            ...rows[0].card,
            stampsRequired: rows[0].stampsRequired,
            pointsPer100Bdt: rows[0].pointsPer100Bdt,
          };
        }
      } else if (params.customerEmail && params.programId) {
        const emailLower = params.customerEmail.trim().toLowerCase();
        const [customer] = await tx
          .select({ id: users.id })
          .from(users)
          .where(eq(users.email, emailLower))
          .limit(1);
        if (!customer) {
          throw new Error("No KHUJI customer account found for that email.");
        }

        const [program] = await tx
          .select()
          .from(loyaltyPrograms)
          .where(tenant.scope(loyaltyPrograms.organizationId, eq(loyaltyPrograms.id, params.programId)))
          .limit(1);
        if (!program) {
          throw new Error("Loyalty program not found in your organization.");
        }

        const [existing] = await tx
          .select()
          .from(loyaltyCards)
          .where(
            and(
              eq(loyaltyCards.programId, program.id),
              eq(loyaltyCards.userId, customer.id)
            )
          )
          .limit(1);

        if (existing) {
          cardRow = {
            ...existing,
            stampsRequired: program.stampsRequired,
            pointsPer100Bdt: program.pointsPer100Bdt,
          };
        } else if (params.action === "earn") {
          const [inserted] = await tx
            .insert(loyaltyCards)
            .values({
              id: uuidv7(),
              programId: program.id,
              organizationId: tenant.organizationId,
              userId: customer.id,
              cardCode: generateCardCode(),
            })
            .returning();
          if (inserted) {
            cardRow = {
              ...inserted,
              stampsRequired: program.stampsRequired,
              pointsPer100Bdt: program.pointsPer100Bdt,
            };
          }
        }
      }

      if (!cardRow) {
        throw new Error("Loyalty card not found. Verify the card code or customer email.");
      }

      const spendBdt = Math.max(0, Math.round(params.spendBdt ?? 0));
      let stampsDelta = 0;
      let pointsDelta = 0;
      let visitsDelta = 0;
      let redeemedDelta = 0;

      if (params.action === "earn") {
        stampsDelta = Math.min(Math.max(params.stamps ?? 1, 1), 10);
        pointsDelta = Math.round((spendBdt / 100) * cardRow.pointsPer100Bdt) + stampsDelta * 10;
        visitsDelta = 1;
      } else {
        if (cardRow.stampsBalance < cardRow.stampsRequired) {
          throw new Error(
            `Not enough stamps to redeem (${cardRow.stampsBalance}/${cardRow.stampsRequired}).`
          );
        }
        stampsDelta = -cardRow.stampsRequired;
        pointsDelta = 0;
        redeemedDelta = 1;
      }

      const nextStamps = cardRow.stampsBalance + stampsDelta;
      const nextPoints = cardRow.pointsBalance + pointsDelta;
      const nextVisits = cardRow.lifetimeVisits + visitsDelta;
      const nextSpend = cardRow.lifetimeSpendBdt + spendBdt;
      const nextTier = computeTier(nextVisits, nextSpend);

      const [updatedCard] = await tx
        .update(loyaltyCards)
        .set({
          stampsBalance: nextStamps,
          pointsBalance: nextPoints,
          lifetimeVisits: nextVisits,
          lifetimeSpendBdt: nextSpend,
          rewardsRedeemed: cardRow.rewardsRedeemed + redeemedDelta,
          tier: nextTier,
          lastActivityAt: new Date(),
        })
        .where(eq(loyaltyCards.id, cardRow.id))
        .returning();

      const [txRecord] = await tx
        .insert(loyaltyTransactions)
        .values({
          id: uuidv7(),
          cardId: cardRow.id,
          organizationId: tenant.organizationId,
          businessId: params.businessId || null,
          actorUserId: tenant.actorUserId,
          txType: params.action,
          stampsDelta,
          pointsDelta,
          spendBdt,
          note: params.note?.trim() || null,
        })
        .returning();

      return { card: updatedCard, transaction: txRecord };
    });
  });
}

export async function listOrgOffers(sessionOrgId: string | null, actorUserId: string) {
  return withTenantScope(sessionOrgId, actorUserId, async (tenant) => {
    if (isLocalDemoMode()) {
      const store = readLocalStore();
      return store.offers
        .filter((o) => o.organizationId === tenant.organizationId)
        .map((o) => {
          const biz = store.businesses.find((b) => b.id === o.businessId);
          return {
            ...o,
            businessName: biz?.nameEn ?? "Branch",
            businessSlug: biz?.slug ?? "",
            validUntil: o.validUntil ? new Date(o.validUntil) : null,
            createdAt: new Date(o.createdAt),
          };
        });
    }
    return db
      .select({
        id: merchantOffers.id,
        businessId: merchantOffers.businessId,
        businessName: businesses.nameEn,
        businessSlug: businesses.slug,
        title: merchantOffers.title,
        description: merchantOffers.description,
        badgeLabel: merchantOffers.badgeLabel,
        offerType: merchantOffers.offerType,
        promoCode: merchantOffers.promoCode,
        validUntil: merchantOffers.validUntil,
        isActive: merchantOffers.isActive,
        redemptionCount: merchantOffers.redemptionCount,
        createdAt: merchantOffers.createdAt,
      })
      .from(merchantOffers)
      .innerJoin(businesses, eq(businesses.id, merchantOffers.businessId))
      .where(tenant.scope(merchantOffers.organizationId))
      .orderBy(desc(merchantOffers.createdAt));
  });
}

export async function createMerchantOffer(params: {
  sessionOrgId: string | null;
  actorUserId: string;
  businessId: string;
  title: string;
  description: string;
  badgeLabel: string;
  offerType: "discount" | "b1g1" | "loyalty_reward" | "return_visit";
  promoCode?: string | null;
  validUntil?: Date | null;
}) {
  return withTenantScope(params.sessionOrgId, params.actorUserId, async (tenant) => {
    if (isLocalDemoMode()) {
      const store = readLocalStore();
      const created = {
        id: uuidv7(),
        organizationId: tenant.organizationId,
        businessId: params.businessId,
        title: params.title.trim(),
        description: params.description.trim(),
        badgeLabel: params.badgeLabel.trim().toUpperCase().slice(0, 24),
        offerType: params.offerType,
        promoCode: params.promoCode?.trim().toUpperCase() || null,
        validUntil: params.validUntil ? params.validUntil.toISOString() : null,
        isActive: true,
        redemptionCount: 0,
        createdAt: new Date().toISOString(),
      };
      store.offers.unshift(created);
      writeLocalStore(store);
      return created;
    }
    const [branch] = await db
      .select({ id: businesses.id })
      .from(businesses)
      .where(tenant.scope(businesses.organizationId, eq(businesses.id, params.businessId)))
      .limit(1);
    if (!branch) {
      throw new Error("Branch does not belong to your organization.");
    }

    const [created] = await db
      .insert(merchantOffers)
      .values({
        id: uuidv7(),
        organizationId: tenant.organizationId,
        businessId: params.businessId,
        title: params.title.trim(),
        description: params.description.trim(),
        badgeLabel: params.badgeLabel.trim().toUpperCase().slice(0, 24),
        offerType: params.offerType,
        promoCode: params.promoCode?.trim().toUpperCase() || null,
        validUntil: params.validUntil ?? null,
        isActive: true,
      })
      .returning();

    return created;
  });
}

export async function toggleMerchantOffer(params: {
  sessionOrgId: string | null;
  actorUserId: string;
  offerId: string;
  isActive: boolean;
}) {
  return withTenantScope(params.sessionOrgId, params.actorUserId, async (tenant) => {
    if (isLocalDemoMode()) {
      const store = readLocalStore();
      const offer = store.offers.find(
        (o) => o.id === params.offerId && o.organizationId === tenant.organizationId
      );
      if (!offer) throw new Error("Offer not found in your organization.");
      offer.isActive = params.isActive;
      writeLocalStore(store);
      return offer;
    }
    const [updated] = await db
      .update(merchantOffers)
      .set({ isActive: params.isActive })
      .where(tenant.scope(merchantOffers.organizationId, eq(merchantOffers.id, params.offerId)))
      .returning();
    if (!updated) throw new Error("Offer not found in your organization.");
    return updated;
  });
}

export async function getMerchantCustomerInsights(
  sessionOrgId: string | null,
  actorUserId: string
) {
  return withTenantScope(sessionOrgId, actorUserId, async (tenant) => {
    if (isLocalDemoMode()) {
      return localGetMerchantInsights(tenant.organizationId);
    }
    const rows = await db
      .select({
        cardId: loyaltyCards.id,
        cardCode: loyaltyCards.cardCode,
        programName: loyaltyPrograms.name,
        stampsBalance: loyaltyCards.stampsBalance,
        stampsRequired: loyaltyPrograms.stampsRequired,
        pointsBalance: loyaltyCards.pointsBalance,
        lifetimeVisits: loyaltyCards.lifetimeVisits,
        lifetimeSpendBdt: loyaltyCards.lifetimeSpendBdt,
        rewardsRedeemed: loyaltyCards.rewardsRedeemed,
        tier: loyaltyCards.tier,
        lastActivityAt: loyaltyCards.lastActivityAt,
        displayName: users.displayName,
        email: users.email,
      })
      .from(loyaltyCards)
      .innerJoin(loyaltyPrograms, eq(loyaltyPrograms.id, loyaltyCards.programId))
      .innerJoin(users, eq(users.id, loyaltyCards.userId))
      .where(tenant.scope(loyaltyCards.organizationId))
      .orderBy(desc(loyaltyCards.lastActivityAt))
      .limit(100);

    const now = new Date();
    const customers = rows.map((row) => {
      const intel = segmentCustomer({
        lifetimeVisits: row.lifetimeVisits,
        lifetimeSpendBdt: row.lifetimeSpendBdt,
        lastActivityAt: row.lastActivityAt,
        now,
      });
      return {
        ...row,
        ...intel,
      };
    });

    const segmentCounts = {
      VIP: customers.filter((c) => c.segment === "VIP").length,
      Loyal: customers.filter((c) => c.segment === "Loyal").length,
      "At Risk": customers.filter((c) => c.segment === "At Risk").length,
      New: customers.filter((c) => c.segment === "New").length,
    };

    const totalClvBdt = customers.reduce((sum, c) => sum + c.estimatedClvBdt, 0);

    const recommendations = [
      segmentCounts["At Risk"] > 0
        ? {
            id: "winback",
            title: `Win back ${segmentCounts["At Risk"]} at-risk regular(s)`,
            detail: "Launch a 15% return-visit perk valid for 7 days to bring back inactive guests.",
            presetOffer: {
              title: "We miss you — 15% off your return visit",
              badgeLabel: "15% OFF",
              offerType: "return_visit" as const,
              description: "Show your KHUJI loyalty card on your next visit within 7 days.",
            },
          }
        : null,
      segmentCounts.VIP > 0
        ? {
            id: "vip-double",
            title: `Reward ${segmentCounts.VIP} VIP customer(s)`,
            detail: "Run a VIP double-stamp weekday perk to lock in high-CLV repeat visits.",
            presetOffer: {
              title: "VIP Double Stamp Afternoon",
              badgeLabel: "2X STAMPS",
              offerType: "loyalty_reward" as const,
              description: "Earn 2x loyalty stamps on afternoon visits from 2 PM to 6 PM.",
            },
          }
        : null,
      {
        id: "new-convert",
        title: "Convert first-time visitors into regulars",
        detail: "Offer a Buy 1 Get 1 or complimentary add-on on their 2nd visit.",
        presetOffer: {
          title: "2nd Visit Welcome Perk",
          badgeLabel: "LOYALTY REWARD",
          offerType: "loyalty_reward" as const,
          description: "Join our KHUJI loyalty card and unlock a bonus stamp on your second visit.",
        },
      },
    ].filter((r): r is NonNullable<typeof r> => Boolean(r));

    return {
      summary: {
        totalMembers: customers.length,
        totalClvBdt,
        atRiskCount: segmentCounts["At Risk"],
        vipCount: segmentCounts.VIP,
        segmentCounts,
      },
      customers,
      recommendations,
    };
  });
}

export async function listUserWallet(userId: string) {
  if (isLocalDemoMode()) {
    const store = readLocalStore();
    const cards = store.cards
      .filter((c) => c.userId === userId)
      .map((c) => {
        const prog = store.programs.find((p) => p.id === c.programId);
        const org = store.organizations.find((o) => o.id === c.organizationId);
        return {
          ...c,
          lastActivityAt: new Date(c.lastActivityAt),
          programName: prog?.name ?? "Loyalty Card",
          cardType: prog?.cardType ?? "stamp",
          stampsRequired: prog?.stampsRequired ?? 6,
          rewardTitle: prog?.rewardTitle ?? "Reward",
          accentColor: prog?.accentColor ?? "#D0E870",
          brandName: org?.brandName ?? "KHUJI Merchant",
        };
      });
    const cardIds = new Set(cards.map((c) => c.id));
    const transactions = store.transactions
      .filter((t) => cardIds.has(t.cardId))
      .slice(0, 30)
      .map((t) => ({ ...t, createdAt: new Date(t.createdAt) }));
    const availablePrograms = store.programs
      .filter((p) => p.isActive)
      .map((p) => {
        const org = store.organizations.find((o) => o.id === p.organizationId);
        const biz = store.businesses.find((b) => b.id === p.businessId);
        return {
          id: p.id,
          name: p.name,
          cardType: p.cardType,
          stampsRequired: p.stampsRequired,
          rewardTitle: p.rewardTitle,
          brandName: org?.brandName ?? "KHUJI Merchant",
          businessSlug: biz?.slug ?? null,
          businessName: biz?.nameEn ?? null,
          areaSlug: biz?.areaSlug ?? null,
        };
      });
    return { cards, transactions, availablePrograms };
  }
  const cards = await db
    .select({
      id: loyaltyCards.id,
      cardCode: loyaltyCards.cardCode,
      stampsBalance: loyaltyCards.stampsBalance,
      pointsBalance: loyaltyCards.pointsBalance,
      lifetimeVisits: loyaltyCards.lifetimeVisits,
      lifetimeSpendBdt: loyaltyCards.lifetimeSpendBdt,
      rewardsRedeemed: loyaltyCards.rewardsRedeemed,
      tier: loyaltyCards.tier,
      lastActivityAt: loyaltyCards.lastActivityAt,
      programId: loyaltyPrograms.id,
      programName: loyaltyPrograms.name,
      cardType: loyaltyPrograms.cardType,
      stampsRequired: loyaltyPrograms.stampsRequired,
      rewardTitle: loyaltyPrograms.rewardTitle,
      accentColor: loyaltyPrograms.accentColor,
      brandName: organizations.brandName,
    })
    .from(loyaltyCards)
    .innerJoin(loyaltyPrograms, eq(loyaltyPrograms.id, loyaltyCards.programId))
    .innerJoin(organizations, eq(organizations.id, loyaltyCards.organizationId))
    .where(eq(loyaltyCards.userId, userId))
    .orderBy(desc(loyaltyCards.lastActivityAt));

  const cardIds = cards.map((c) => c.id);
  const transactions =
    cardIds.length > 0
      ? await db
          .select({
            id: loyaltyTransactions.id,
            cardId: loyaltyTransactions.cardId,
            txType: loyaltyTransactions.txType,
            stampsDelta: loyaltyTransactions.stampsDelta,
            pointsDelta: loyaltyTransactions.pointsDelta,
            spendBdt: loyaltyTransactions.spendBdt,
            note: loyaltyTransactions.note,
            createdAt: loyaltyTransactions.createdAt,
          })
          .from(loyaltyTransactions)
          .where(inArray(loyaltyTransactions.cardId, cardIds))
          .orderBy(desc(loyaltyTransactions.createdAt))
          .limit(30)
      : [];

  const availablePrograms = await db
    .select({
      id: loyaltyPrograms.id,
      name: loyaltyPrograms.name,
      cardType: loyaltyPrograms.cardType,
      stampsRequired: loyaltyPrograms.stampsRequired,
      rewardTitle: loyaltyPrograms.rewardTitle,
      brandName: organizations.brandName,
      businessSlug: businesses.slug,
      businessName: businesses.nameEn,
      areaSlug: businesses.areaSlug,
    })
    .from(loyaltyPrograms)
    .innerJoin(organizations, eq(organizations.id, loyaltyPrograms.organizationId))
    .leftJoin(businesses, eq(businesses.id, loyaltyPrograms.businessId))
    .where(eq(loyaltyPrograms.isActive, true))
    .orderBy(desc(loyaltyPrograms.createdAt))
    .limit(20);

  return { cards, transactions, availablePrograms };
}

export async function joinLoyaltyProgram(userId: string, programId: string) {
  if (isLocalDemoMode()) {
    const store = readLocalStore();
    const prog = store.programs.find((p) => p.id === programId && p.isActive);
    if (!prog) throw new Error("Loyalty program is not active or does not exist.");
    const existing = store.cards.find((c) => c.programId === prog.id && c.userId === userId);
    if (existing) return existing;
    const created = {
      id: uuidv7(),
      programId: prog.id,
      organizationId: prog.organizationId,
      userId,
      cardCode: generateCardCode(),
      stampsBalance: 0,
      pointsBalance: 0,
      lifetimeVisits: 0,
      lifetimeSpendBdt: 0,
      rewardsRedeemed: 0,
      tier: "member" as const,
      lastActivityAt: new Date().toISOString(),
      createdAt: new Date().toISOString(),
    };
    store.cards.unshift(created);
    writeLocalStore(store);
    return created;
  }
  const [program] = await db
    .select()
    .from(loyaltyPrograms)
    .where(and(eq(loyaltyPrograms.id, programId), eq(loyaltyPrograms.isActive, true)))
    .limit(1);

  if (!program) {
    throw new Error("Loyalty program is not active or does not exist.");
  }

  const [existing] = await db
    .select()
    .from(loyaltyCards)
    .where(and(eq(loyaltyCards.programId, program.id), eq(loyaltyCards.userId, userId)))
    .limit(1);

  if (existing) {
    return existing;
  }

  const [created] = await db
    .insert(loyaltyCards)
    .values({
      id: uuidv7(),
      programId: program.id,
      organizationId: program.organizationId,
      userId,
      cardCode: generateCardCode(),
    })
    .returning();

  return created;
}

export async function listPublicOffers(limit = 18) {
  if (isLocalDemoMode()) {
    const store = readLocalStore();
    return store.offers
      .filter((o) => o.isActive)
      .slice(0, Math.min(limit, 50))
      .map((o) => {
        const biz = store.businesses.find((b) => b.id === o.businessId);
        return {
          id: o.id,
          title: o.title,
          description: o.description,
          badgeLabel: o.badgeLabel,
          offerType: o.offerType,
          promoCode: o.promoCode,
          validUntil: o.validUntil ? new Date(o.validUntil) : null,
          businessId: o.businessId,
          businessSlug: biz?.slug ?? "",
          businessName: biz?.nameEn ?? "Dhaka Business",
          areaSlug: biz?.areaSlug ?? "dhaka",
          categorySlug: biz?.categorySlug ?? "cafes",
          verifiedRatingCount: biz?.verifiedRatingCount ?? 0,
        };
      });
  }
  return db
    .select({
      id: merchantOffers.id,
      title: merchantOffers.title,
      description: merchantOffers.description,
      badgeLabel: merchantOffers.badgeLabel,
      offerType: merchantOffers.offerType,
      promoCode: merchantOffers.promoCode,
      validUntil: merchantOffers.validUntil,
      businessId: businesses.id,
      businessSlug: businesses.slug,
      businessName: businesses.nameEn,
      areaSlug: businesses.areaSlug,
      categorySlug: businesses.categorySlug,
      verifiedRatingCount: businesses.verifiedRatingCount,
    })
    .from(merchantOffers)
    .innerJoin(businesses, eq(businesses.id, merchantOffers.businessId))
    .where(and(eq(merchantOffers.isActive, true), eq(businesses.status, "active")))
    .orderBy(desc(merchantOffers.createdAt))
    .limit(Math.min(limit, 50));
}

export async function getBusinessLoyaltyAndOffers(businessId: string, organizationId: string | null) {
  if (isLocalDemoMode()) {
    const store = readLocalStore();
    return {
      offers: store.offers
        .filter((o) => o.businessId === businessId && o.isActive)
        .map((o) => ({
          ...o,
          validUntil: o.validUntil ? new Date(o.validUntil) : null,
          createdAt: new Date(o.createdAt),
        })),
      programs: organizationId
        ? store.programs
            .filter((p) => p.organizationId === organizationId && p.isActive)
            .map((p) => ({ ...p, createdAt: new Date(p.createdAt), updatedAt: new Date(p.createdAt) }))
        : [],
    };
  }
  const offers = await db
    .select()
    .from(merchantOffers)
    .where(and(eq(merchantOffers.businessId, businessId), eq(merchantOffers.isActive, true)))
    .orderBy(desc(merchantOffers.createdAt))
    .limit(6);

  const programs = organizationId
    ? await db
        .select()
        .from(loyaltyPrograms)
        .where(
          and(
            eq(loyaltyPrograms.organizationId, organizationId),
            eq(loyaltyPrograms.isActive, true)
          )
        )
        .orderBy(desc(loyaltyPrograms.createdAt))
        .limit(4)
    : [];

  return { offers, programs };
}
