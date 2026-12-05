"use server";

import { revalidatePath } from "next/cache";
import { after } from "next/server";
import { getSession, isStaff } from "@/lib/auth";
import { assignDois, checkDeposits, crossrefConfigured, registerDois } from "@/lib/crossref";
import { drainZenodoQueue, queueZenodo, zenodoConfigured, zenodoInUse, zenodoQueueState } from "@/lib/zenodo";
import { createAdminClient } from "@/lib/supabase/admin";
import { isDoi } from "@/lib/identifiers";

async function staff() {
  const s = await getSession();
  if (!s.user || !isStaff(s.profile)) throw new Error("Forbidden");
  return s;
}
const done = () => revalidatePath("/[locale]/admin/indexing", "page");

type Lite = { id: string; doi: string | null; doi_status: string };
async function published(db: Awaited<ReturnType<typeof staff>>["supabase"]) {
  const { data } = await db.from("articles").select("id, doi, doi_status").eq("status", "published").limit(5000);
  return (data ?? []) as Lite[];
}

/** Gives every published article without a DOI its DOI (prefix from Settings). */
export async function giveMissingDois() {
  const { supabase } = await staff();
  const { data: j } = await supabase.from("journals").select("doi_prefix").eq("is_active", true).order("sort_order").limit(1).maybeSingle();
  if (!j?.doi_prefix) return { error: "no-prefix" as const };
  const ids = (await published(supabase)).filter((a) => !a.doi).map((a) => a.id);
  const n = await assignDois(supabase, ids);
  done();
  return { count: n };
}

/** "Send to Crossref": the articles not registered yet (or every article with a DOI, to update all details). */
export async function sendToCrossref(mode: "waiting" | "all" | string[] = "waiting") {
  const { supabase, user } = await staff();
  if (!crossrefConfigured()) return { error: "not-configured" as const };
  const list = await published(supabase);
  const ids = Array.isArray(mode)
    ? mode
    : list.filter((a) => isDoi(a.doi) && (mode === "all" || ["none", "failed"].includes(a.doi_status))).map((a) => a.id);
  if (!ids.length) return { error: "nothing-ready" as const };
  // Crossref takes files up to a few MB: send in chunks of 100 articles
  let sent = 0, error: string | undefined;
  for (let i = 0; i < ids.length; i += 100) {
    const r = await registerDois(supabase, ids.slice(i, i + 100), user?.id);
    sent += r.sent;
    if (r.error && r.error !== "nothing-ready") error = r.error;
  }
  done();
  return error && !sent ? { error } : { sent };
}

/**
 * "Get DOIs from Zenodo": puts every published article with a PDF and no DOI yet (or a failed try)
 * in line and sends them now, one at a time, through the same queue as bulk imports. busy: a run
 * is already sending them in the background; left: still waiting when this request's time was up.
 */
export async function sendToZenodo() {
  const { supabase } = await staff();
  const { data: j } = await supabase.from("journals").select("doi_provider").eq("is_active", true).order("sort_order").limit(1).maybeSingle();
  if (j?.doi_provider !== "zenodo") return { error: "not-zenodo" as const, sent: 0, failed: 0, left: 0 };
  if (!zenodoConfigured()) return { error: "not-configured" as const, sent: 0, failed: 0, left: 0 };
  const { data } = await supabase.from("articles").select("id, doi, doi_status, pdf_path").eq("status", "published").limit(5000);
  const ids = ((data ?? []) as { id: string; doi: string | null; doi_status: string; pdf_path: string | null }[])
    .filter((a) => a.pdf_path && (!a.doi || a.doi_status === "failed")).map((a) => a.id);
  await queueZenodo(supabase, ids);
  if (!(await zenodoQueueState(supabase)).queued) return { error: "nothing-ready" as const, sent: 0, failed: 0, left: 0 };
  const r = await drainZenodoQueue(createAdminClient() ?? supabase, 200_000);
  done();
  if (r.busy) return { error: "busy" as const, sent: 0, failed: 0, left: r.left };
  return { sent: r.sent, failed: r.failed, left: r.left };
}

/**
 * While Admin → Indexing is open with articles waiting for a Zenodo DOI, the page calls this every few
 * seconds: if no run is sending them (one was cut off at its time limit, say), it starts one in the
 * background. Returns how many are still waiting.
 */
export async function continueZenodoQueue() {
  const { supabase } = await staff();
  const state = await zenodoQueueState(supabase);
  if (state.queued && !state.busy && (await zenodoInUse(supabase)).on) {
    after(() => drainZenodoQueue(createAdminClient() ?? supabase).then(() => undefined, () => undefined));
  }
  return state;
}

/** Asks Crossref for the results of files still waiting. */
export async function checkCrossref() {
  const { supabase } = await staff();
  const r = await checkDeposits(supabase);
  done();
  return r;
}
