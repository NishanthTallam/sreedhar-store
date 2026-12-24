import { NextResponse } from "next/server";
import { getSessionUser } from "@/lib/rbac";

export async function GET() {
  const session = await getSessionUser();
  if (!session?.user) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }
  if ((session.user as Record<string, unknown>).role !== "ADMIN") {
    return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  }
  return NextResponse.json({ error: "Not implemented" }, { status: 501 });
}
