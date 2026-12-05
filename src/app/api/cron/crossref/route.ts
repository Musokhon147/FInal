import { NextResponse, type NextRequest } from "next/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { checkDeposits, crossrefConfigured } from "@/lib/crossref";
import { drainZenodoQueue, zenodoInUse } from "@/lib/zenodo";

// Runs once a day (vercel.json): reads Crossref's results for files sent earlier, so each article
// shows "Registered" or the reason it failed, and sends any articles still in line for a Zenodo DOI
// (a bulk import that ran out of time, say). Needs CRON_SECRET and the service key in Vercel.
export const maxDuration = 300;

export async function GET(req: NextRequest) {
  const secret = process.env.CRON_SECRET;
  if (!secret || req.headers.get("authorization") !== `Bearer ${secret}`) {
    return NextResponse.json({ error: "unauthorized" }, { status: 401 });
  }
  const db = createAdminClient();
  if (!db) return NextResponse.json({ skipped: "no service key" });
  const out: Record<string, unknown> = {};
  if (crossrefConfigured()) out.crossref = await checkDeposits(db);
  if ((await zenodoInUse(db)).on) out.zenodo = await drainZenodoQueue(db, 240_000);
  return NextResponse.json(out);
}
