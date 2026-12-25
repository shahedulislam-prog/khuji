import { NextRequest } from "next/server";
import { revalidateTag } from "next/cache";
import { z } from "zod";
import { adminJson } from "@/lib/admin-api";
import { getServerSessionUser } from "@/modules/auth/service";
import { mergeBusinesses } from "@/modules/directory/service";

const MergeSchema = z.object({
  sourceBusinessId: z.string().uuid(),
  targetBusinessId: z.string().uuid(),
});

export async function POST(req: NextRequest) {
  const sessionUser = await getServerSessionUser(req.headers);
  if (sessionUser?.role !== "admin") {
    return adminJson({ error: "Admin privileges required." }, { status: 403 });
  }

  const parsed = MergeSchema.safeParse(await req.json().catch(() => null));
  if (!parsed.success) {
    return adminJson({ error: "Invalid merge payload." }, { status: 400 });
  }

  try {
    const result = await mergeBusinesses(
      parsed.data.sourceBusinessId,
      parsed.data.targetBusinessId,
      sessionUser.id
    );
    revalidateTag(`biz:${result.targetSlug}`);
    return adminJson(result);
  } catch (err) {
    return adminJson(
      { error: err instanceof Error ? err.message : "Merge failed." },
      { status: 400 }
    );
  }
}
