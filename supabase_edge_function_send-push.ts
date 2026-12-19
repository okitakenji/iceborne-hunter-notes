// Iceborne Hunter Notes v30: Web Push sender (Supabase Edge Function)
//
// Database Webhook (hunter_history INSERT) -> this function -> Web Push
// to every row in push_subscriptions.
//
// Required Edge Function Secrets (Dashboard > Edge Functions > Secrets):
//   VAPID_PUBLIC_KEY            ... VAPID public key (base64url)
//   VAPID_PRIVATE_KEY           ... VAPID private key (base64url, secret!)
//   VAPID_SUBJECT               ... e.g. mailto:you@example.com
//   SUPABASE_SERVICE_ROLE_KEY   ... Project Settings > API Keys
// SUPABASE_URL is provided automatically by Supabase.
//
// Deploy: Dashboard > Edge Functions > Deploy a new function
//   name: send-push, paste this file, Verify JWT = OFF
//   (Database Webhook calls it without a user JWT).

import webpush from "npm:web-push@3.6.7";
import { createClient } from "npm:@supabase/supabase-js@2";

const VAPID_PUBLIC_KEY = Deno.env.get("VAPID_PUBLIC_KEY") ?? "";
const VAPID_PRIVATE_KEY = Deno.env.get("VAPID_PRIVATE_KEY") ?? "";
const VAPID_SUBJECT = Deno.env.get("VAPID_SUBJECT") ?? "mailto:hunter-notes@example.com";
const SUPABASE_URL = Deno.env.get("SUPABASE_URL") ?? "";
const SERVICE_ROLE_KEY = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY") ?? "";

if (VAPID_PUBLIC_KEY && VAPID_PRIVATE_KEY) {
  webpush.setVapidDetails(VAPID_SUBJECT, VAPID_PUBLIC_KEY, VAPID_PRIVATE_KEY);
}

type HistoryRecord = {
  id?: number;
  hunter_record_id?: number | null; // hunters.id of the changed hunter
  hunter_name?: string | null;
  hunter_id?: string | null;
  action?: string | null;
  actor?: string | null;
  changes?: Record<string, { from?: unknown; to?: unknown }> | null;
};

// Same wording as describeHistory() in index.html.
function describeHistory(r: HistoryRecord): string {
  // v27: updates have no actor name. Inserts use the reporter name,
  // photo_add uses the uploader name (both stored in r.actor).
  const actor = (r.actor || "").trim();
  const name = r.hunter_name || "名前なし";
  const caption = (r.changes?.caption?.to ?? r.changes?.caption?.from) as
    | string
    | undefined;
  switch (r.action) {
    case "insert":
      return actor
        ? `${actor}さんが「${name}」を追加しました`
        : `「${name}」が追加されました`;
    case "update":
      return actor
        ? `${actor}さんが「${name}」を更新しました`
        : `「${name}」が更新されました`;
    case "delete":
      return actor
        ? `${actor}さんが「${name}」を削除しました`
        : `「${name}」が削除されました`;
    case "photo_add":
      return actor
        ? `${actor}さんが「${name}」に写真を追加しました${caption ? `（${caption}）` : ""}`
        : `「${name}」に写真が追加されました${caption ? `（${caption}）` : ""}`;
    case "photo_delete":
      return actor
        ? `${actor}さんが「${name}」の写真を削除しました${caption ? `（${caption}）` : ""}`
        : `「${name}」の写真が削除されました${caption ? `（${caption}）` : ""}`;
    default:
      return actor
        ? `${actor}さんが「${name}」を変更しました`
        : `「${name}」が変更されました`;
  }
}

// v30: tapping the notification jumps to the changed hunter.
// Photo changes open that hunter's image page directly; other changes
// open the list focused on the hunter's row (?focus=<hunters.id>).
function historyTargetUrl(r: HistoryRecord): string {
  const recordId = r.hunter_record_id;
  if (recordId === null || recordId === undefined) {
    return "./index.html?v=30#historyPanel";
  }
  if (r.action === "photo_add" || r.action === "photo_delete") {
    return `./hunter-images.html?v=30&record=${encodeURIComponent(recordId)}`;
  }
  if (r.action === "delete") {
    return "./index.html?v=30#historyPanel";
  }
  return `./index.html?v=30&focus=${encodeURIComponent(recordId)}`;
}

Deno.serve(async (req: Request) => {
  if (req.method !== "POST") {
    return new Response("Method Not Allowed", { status: 405 });
  }
  if (!VAPID_PUBLIC_KEY || !VAPID_PRIVATE_KEY || !SUPABASE_URL || !SERVICE_ROLE_KEY) {
    console.error("missing secrets: VAPID keys / SUPABASE_URL / SUPABASE_SERVICE_ROLE_KEY");
    return new Response(JSON.stringify({ error: "missing secrets" }), {
      status: 500,
      headers: { "Content-Type": "application/json" },
    });
  }

  // Database Webhook payload: { type, table, schema, record, old_record }
  let record: HistoryRecord = {};
  try {
    const payload = await req.json();
    record = payload?.record ?? payload ?? {};
  } catch {
    return new Response(JSON.stringify({ error: "bad json" }), {
      status: 400,
      headers: { "Content-Type": "application/json" },
    });
  }

  const supabase = createClient(SUPABASE_URL, SERVICE_ROLE_KEY, {
    auth: { persistSession: false },
  });

  const { data: subs, error } = await supabase
    .from("push_subscriptions")
    .select("id, endpoint, subscription, user_name");
  if (error) {
    console.error("push_subscriptions select failed", error.message);
    return new Response(JSON.stringify({ error: error.message }), {
      status: 500,
      headers: { "Content-Type": "application/json" },
    });
  }

  const payload = JSON.stringify({
    title: "ハンターノート更新入ったよ！⭐️",
    body: describeHistory(record),
    url: historyTargetUrl(record),
    tag: `hunter-history-${record.id ?? Date.now()}`,
  });

  let sent = 0;
  let removed = 0;
  let failed = 0;

  // Note: the actor also receives the push (simple, no name matching).
  // Excluding by user_name === actor would break when names differ
  // between the history name and the subscription name.
  await Promise.all(
    (subs ?? []).map(async (row) => {
      try {
        await webpush.sendNotification(row.subscription, payload, {
          TTL: 60 * 60 * 24, // keep for a day if the device is offline
        });
        sent++;
      } catch (err) {
        const status = (err as { statusCode?: number })?.statusCode;
        if (status === 404 || status === 410) {
          // Subscription expired / unsubscribed: clean it up.
          const { error: delErr } = await supabase
            .from("push_subscriptions")
            .delete()
            .eq("endpoint", row.endpoint);
          if (!delErr) removed++;
          else failed++;
        } else {
          console.warn("push failed", status, (err as Error)?.message);
          failed++;
        }
      }
    }),
  );

  return new Response(
    JSON.stringify({ ok: true, total: subs?.length ?? 0, sent, removed, failed }),
    { headers: { "Content-Type": "application/json" } },
  );
});
