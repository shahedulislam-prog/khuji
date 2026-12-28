import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { getServerSessionUser } from "@/modules/auth/service";
import { joinLoyaltyProgram, listUserWallet } from "@/modules/loyalty/service";

const joinSchema = z.object({
  programId: z.string().uuid(),
});

export async function GET(req: NextRequest) {
  const sessionUser = await getServerSessionUser(req.headers);
  if (!sessionUser) {
    return NextResponse.json({ error: "Authentication required." }, { status: 401 });
  }

  try {
    const wallet = await listUserWallet(sessionUser.id);
    return NextResponse.json(wallet);
  } catch {
    return NextResponse.json({ error: "Failed to load loyalty wallet." }, { status: 500 });
  }
}

export async function POST(req: NextRequest) {
  const sessionUser = await getServerSessionUser(req.headers);
  if (!sessionUser) {
    return NextResponse.json({ error: "Sign in to add a loyalty card to your wallet." }, { status: 401 });
  }

  const body = await req.json().catch(() => null);
  const parsed = joinSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ error: "Invalid programId." }, { status: 400 });
  }

  try {
    const card = await joinLoyaltyProgram(sessionUser.id, parsed.data.programId);
    return NextResponse.json({ card }, { status: 201 });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Could not join loyalty program." },
      { status: 400 }
    );
  }
}
