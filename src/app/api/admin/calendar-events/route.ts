import { NextRequest } from "next/server";
import { z } from "zod";
import { adminJson } from "@/lib/admin-api";
import { getServerSessionUser } from "@/modules/auth/service";
import { upsertSpecialCalendarEvent } from "@/modules/directory/hours";

const CalendarEventSchema = z.object({
  eventKey: z.string().trim().min(3).max(64),
  startDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  endDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
});

export async function POST(req: NextRequest) {
  const sessionUser = await getServerSessionUser(req.headers);
  if (sessionUser?.role !== "admin") {
    return adminJson({ error: "Admin privileges required." }, { status: 403 });
  }

  const parsed = CalendarEventSchema.safeParse(await req.json().catch(() => null));
  if (!parsed.success) {
    return adminJson({ error: "Invalid special calendar event payload." }, { status: 400 });
  }

  try {
    const event = await upsertSpecialCalendarEvent({
      ...parsed.data,
      adminUserId: sessionUser.id,
    });
    return adminJson(event, { status: 201 });
  } catch (err) {
    return adminJson(
      { error: err instanceof Error ? err.message : "Failed to save calendar event." },
      { status: 400 }
    );
  }
}
