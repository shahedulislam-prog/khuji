import { NextRequest } from "next/server";
import { z } from "zod";
import { adminJson } from "@/lib/admin-api";
import { getServerSessionUser } from "@/modules/auth/service";
import { getAdminReviewById } from "@/modules/reviews/service";

export async function GET(
  req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  const sessionUser = await getServerSessionUser(req.headers);
  if (sessionUser?.role !== "admin") {
    return adminJson({ error: "Admin privileges required." }, { status: 403 });
  }

  const { id } = await context.params;
  if (!z.string().uuid().safeParse(id).success) {
    return adminJson({ error: "Invalid review UUID." }, { status: 400 });
  }

  try {
    const review = await getAdminReviewById(id);
    if (!review) {
      return adminJson({ error: "Review not found." }, { status: 404 });
    }
    return adminJson({ review });
  } catch {
    return adminJson({ error: "Unable to load review." }, { status: 500 });
  }
}
