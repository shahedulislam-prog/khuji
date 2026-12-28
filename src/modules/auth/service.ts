import { betterAuth } from "better-auth";
import { drizzleAdapter } from "better-auth/adapters/drizzle";
import { eq } from "drizzle-orm";
import { db } from "@/db";
import * as schema from "@/db/schema";
import { hashIpAddress } from "@/lib/privacy";
import {
  isLocalDemoMode,
  localGetSessionByToken,
  readLocalStore,
  writeLocalStore,
} from "@/lib/local-store";
import { uuidv7 } from "@/lib/uuidv7";

/**
 * Better Auth instance storing users/sessions directly in Neon PostgreSQL (zero Clerk/Auth0 MAU cliffs).
 * Google OAuth is primary to preserve Resend Free's 100 emails/day limit.
 */
export const auth = betterAuth({
  database: drizzleAdapter(db, {
    provider: "pg",
    schema: {
      user: schema.users,
      session: schema.sessions,
      account: schema.accounts,
      verification: schema.verifications,
    },
  }),
  secret: process.env.BETTER_AUTH_SECRET,
  baseURL: process.env.BETTER_AUTH_URL ?? process.env.NEXT_PUBLIC_APP_URL ?? "http://localhost:3000",
  socialProviders: process.env.GOOGLE_CLIENT_ID
    ? {
        google: {
          clientId: process.env.GOOGLE_CLIENT_ID,
          clientSecret: process.env.GOOGLE_CLIENT_SECRET ?? "",
        },
      }
    : undefined,
  emailAndPassword: {
    enabled: true,
  },
  user: {
    additionalFields: {
      role: { type: "string", defaultValue: "consumer" },
      organizationId: { type: "string", required: false },
    },
  },
});

export interface ServerSessionUser {
  id: string;
  email: string;
  displayName: string;
  role: "consumer" | "merchant" | "admin";
  organizationId: string | null;
}

/**
 * Extracts verified server-side session from request headers.
 * MUST ONLY be called in API Route Handlers, (merchant) layouts, or (admin) layouts — NEVER on (public) routes.
 */
export async function getServerSessionUser(headers: Headers): Promise<ServerSessionUser | null> {
  if (isLocalDemoMode()) {
    const cookieHeader = headers.get("cookie") ?? "";
    const match = /(?:^|;\s*)better-auth\.session_token=([^;]+)/.exec(cookieHeader);
    const token = match?.[1] ? decodeURIComponent(match[1]) : undefined;
    const localUser = localGetSessionByToken(token);
    return localUser
      ? {
          id: localUser.id,
          email: localUser.email,
          displayName: localUser.displayName,
          role: localUser.role,
          organizationId: localUser.organizationId,
        }
      : null;
  }

  const session = await auth.api.getSession({ headers });
  if (!session?.user?.id) return null;

  const [dbUser] = await db
    .select({
      id: schema.users.id,
      email: schema.users.email,
      displayName: schema.users.displayName,
      role: schema.users.role,
      organizationId: schema.users.organizationId,
    })
    .from(schema.users)
    .where(eq(schema.users.id, session.user.id))
    .limit(1);

  if (!dbUser) return null;
  return {
    id: dbUser.id,
    email: dbUser.email,
    displayName: dbUser.displayName,
    role: dbUser.role as ServerSessionUser["role"],
    organizationId: dbUser.organizationId,
  };
}

/**
 * PDPA 2026 Consent Audit Recorder.
 */
export async function recordUserConsent(params: {
  userId: string;
  consentType: "tos" | "privacy_location" | "proof_upload";
  policyVersion: string;
  clientIp: string;
}) {
  if (isLocalDemoMode()) return;
  await db.insert(schema.userConsents).values({
    id: uuidv7(),
    userId: params.userId,
    consentType: params.consentType,
    policyVersion: params.policyVersion,
    ipHash: hashIpAddress(params.clientIp),
  });
}

/**
 * PDPA 2026 Erasure Path:
 * Deletes user record (cascading sessions/accounts/consents).
 * Reviews retain anonymized rating math via ON DELETE SET NULL on reviews.user_id.
 */
export async function eraseUserAccountPdpa(userId: string) {
  if (isLocalDemoMode()) {
    const store = readLocalStore();
    store.users = store.users.filter((u) => u.id !== userId);
    store.sessions = store.sessions.filter((s) => s.userId !== userId);
    writeLocalStore(store);
    return;
  }
  await db.delete(schema.users).where(eq(schema.users.id, userId));
}
