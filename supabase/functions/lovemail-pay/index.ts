// Supabase Edge Function. Webhook calls are independently checked against the shop API.
import { createClient } from "npm:@supabase/supabase-js@2.120.0";
const cards = ["gold-cats", "gold-rose", "gold-polar", "gold-sails", "gold-sakura"];
const origins = ["https://lovemail-app.vercel.app/", "https://danilazovskij489-sudo.github.io/LoveMail/"];
const env = (key: string) => Deno.env.get(key) || "";
const shop = env("YOOKASSA_SHOP_ID"),
  secret = env("YOOKASSA_SECRET_KEY");
const mode = env("YOOKASSA_MODE");
const on = !!(
  shop &&
  ((mode === "test" && secret.startsWith("test_")) || (mode === "live" && secret.startsWith("live_")))
);
const cors = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
  "Cache-Control": "no-store",
};
const json = (data: unknown, status = 200) => Response.json(data, { headers: cors, status });
const admin = createClient(env("SUPABASE_URL"), env("SUPABASE_SERVICE_ROLE_KEY"), {
  auth: { persistSession: false, autoRefreshToken: false },
});
const orders = () => admin.from("lm_orders");
// Only check the card ID. The artwork itself is read by authorized clients via RLS.
async function available(card: string) {
  const { data } = await admin.from("lm_card_art").select("card").eq("card", card).maybeSingle();
  if (data?.card === card) return true;
  const { error } = await admin.storage.from("lovemail-4k").info(card + ".webp");
  return !error;
}
async function provider(path: string, body?: object, id?: string) {
  const result = await fetch("https://api.yookassa.ru/v3/payments" + path, {
    method: body ? "POST" : "GET",
    headers: {
      Authorization: "Basic " + btoa(shop + ":" + secret),
      "Content-Type": "application/json",
      ...(id ? { "Idempotence-Key": id } : {}),
    },
    body: body ? JSON.stringify(body) : undefined,
    signal: AbortSignal.timeout(10000),
  });
  if (!result.ok) throw Error("Provider unavailable: " + result.status);
  return await result.json();
}
type Order = {
  id: string;
  buyer: string;
  card: string;
  status: string;
  provider_id: string | null;
  created_at: string;
  mode: string;
  return_url: string;
};
async function reconcile(order: Order) {
  if (!order.provider_id || order.mode !== mode) return "pending";
  const payment = await provider("/" + encodeURIComponent(order.provider_id));
  if (
    payment.id !== order.provider_id ||
    payment.metadata?.order !== order.id ||
    payment.metadata?.card !== order.card ||
    payment.amount?.currency !== "RUB" ||
    payment.amount.value !== "99.00" ||
    payment.test !== (mode === "test")
  )
    throw Error("Order mismatch");
  let status = "pending";
  if (payment.status === "canceled") status = "canceled";
  if (payment.status === "succeeded" && payment.paid === true) {
    status =
      Number(payment.refunded_amount?.value || 0) > 0 ? "refunded" : mode === "live" ? "paid" : "tested";
  }
  if (status !== "pending" && status !== order.status) {
    const { error } = await orders().update({ status }).eq("id", order.id).eq("status", order.status);
    if (error) throw error;
  }
  return status;
}
Deno.serve(async (req: Request) => {
  if (req.method === "OPTIONS") return new Response(null, { headers: cors });
  if (req.method !== "POST") return json({}, 405);
  try {
    const input = await req.json();
    if (input.action === "status") {
      if (!on || !cards.includes(input.card)) return json({ mode: "off" });
      return json({ mode: (await available(input.card)) ? mode : "off" });
    }
    if (!on) return json({ error: "Продажи пока закрыты." }, 503);
    if (input.type === "notification") {
      if (!["payment.succeeded", "payment.canceled", "refund.succeeded"].includes(input.event))
        return json({});
      const id = input.event === "refund.succeeded" ? input.object?.payment_id : input.object?.id;
      if (typeof id !== "string" || !id) return json({}, 400);
      const { data, error } = await orders().select("*").eq("provider_id", id).maybeSingle();
      if (error) throw error;
      if (data) await reconcile(data);
      return json({ ok: true });
    }
    const token = req.headers.get("authorization")?.replace(/^Bearer /i, "");
    if (!token) return json({}, 401);
    const {
      data: { user },
      error: authError,
    } = await admin.auth.getUser(token);
    if (authError || !user?.email_confirmed_at || !user.email) return json({}, 401);
    const card = input.card;
    if (!cards.includes(card) || !["buy", "check"].includes(input.action)) return json({}, 400);
    const { data, error } = await orders()
      .select("*")
      .eq("buyer", user.id)
      .eq("card", card)
      .eq("mode", mode)
      .in("status", ["paid", "pending"])
      .maybeSingle();
    if (error) throw error;
    if (data?.status === "paid") return json({ status: "paid" });
    let order: Order | null = data;
    if (input.action === "check" && !order) {
      const last = await orders()
        .select("status")
        .eq("buyer", user.id)
        .eq("card", card)
        .eq("mode", mode)
        .order("created_at", { ascending: false })
        .limit(1)
        .maybeSingle();
      if (last.error) throw last.error;
      return json({ status: last.data?.status || "absent" });
    }
    if (order?.provider_id) {
      const status = await reconcile(order);
      if (input.action === "check" || status === "paid" || status === "tested") return json({ status });
      if (status !== "pending") order = null;
    }
    if (input.action === "check") return json({ status: "pending" });
    if (input.mode !== mode || !origins.includes(input.returnUrl)) return json({}, 400);
    if (!(await available(card))) return json({ error: "Открытка пока недоступна." });
    if (!order) {
      const inserted = await orders()
        .insert({ buyer: user.id, card, mode, return_url: input.returnUrl })
        .select("*")
        .single();
      if (inserted.error) throw inserted.error;
      order = inserted.data as Order;
    }
    const description = "LoveMail • Открытка 4K • " + card;
    const amount = { value: "99.00", currency: "RUB" };
    const receipt = env("YOOKASSA_VAT_CODE")
      ? {
          customer: { email: user.email },
          items: [
            {
              description,
              quantity: "1.00",
              amount,
              vat_code: Number(env("YOOKASSA_VAT_CODE")),
              payment_mode: "full_payment",
              payment_subject: env("YOOKASSA_SUBJECT") || "service",
            },
          ],
        }
      : undefined;
    if (!order.provider_id && Date.now() - Date.parse(order.created_at) > 23 * 3600000)
      return json({ error: "Заказ требует проверки продавцом." });
    const payment = order.provider_id
      ? await provider("/" + encodeURIComponent(order.provider_id))
      : await provider(
          "",
          {
            amount,
            capture: true,
            description,
            metadata: { order: order.id, card },
            confirmation: { type: "redirect", return_url: order.return_url + "?purchase=" + card },
            receipt,
          },
          order.id,
        );
    if (
      payment.test !== (mode === "test") ||
      payment.metadata?.order !== order.id ||
      payment.metadata?.card !== card ||
      payment.amount?.currency !== "RUB" ||
      payment.amount?.value !== "99.00" ||
      !payment.id
    )
      throw Error("Check mode");
    const saved = await orders()
      .update({ provider_id: payment.id })
      .eq("id", order.id)
      .eq("status", "pending")
      .select("id")
      .single();
    if (saved.error) throw saved.error;
    if (payment.status === "succeeded")
      return json({ status: await reconcile({ ...order, provider_id: payment.id }) });
    const url = payment.confirmation?.confirmation_url;
    if (!url || !/^https:\/\/([a-z0-9-]+\.)*(yookassa\.ru|yoomoney\.ru)\//i.test(url))
      return json({ error: "Проверьте статус покупки." });
    return json({ url });
  } catch {
    return json({ error: "Не удалось проверить платёж." }, 503);
  }
});
