import { NextRequest, NextResponse } from "next/server";

export async function POST(request: NextRequest) {
  const body = await request.json().catch(() => null);

  const fullName = String(body?.fullName || "").trim();
  const phone = String(body?.phone || "").trim();
  const email = String(body?.email || "").trim();
  const category = String(body?.category || "").trim();
  const message = String(body?.message || "").trim();

  if (!fullName || fullName.length < 2) {
    return NextResponse.json(
      { ok: false, error: "Please enter your full name." },
      { status: 400 }
    );
  }

  const digits = phone.replace(/[^\d]/g, "");
  if (digits.length < 7) {
    return NextResponse.json(
      { ok: false, error: "Please enter a valid contact phone number." },
      { status: 400 }
    );
  }

  if (email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
    return NextResponse.json(
      { ok: false, error: "Please enter a valid email address." },
      { status: 400 }
    );
  }

  if (!category) {
    return NextResponse.json(
      { ok: false, error: "Please select a product category." },
      { status: 400 }
    );
  }

  if (!message || message.length < 5) {
    return NextResponse.json(
      { ok: false, error: "Please include a short enquiry message." },
      { status: 400 }
    );
  }

  // Optional webhook forwarding when configured on the server
  const webhookUrl = process.env.ENQUIRY_WEBHOOK_URL || "";
  if (webhookUrl) {
    try {
      const upstream = await fetch(webhookUrl, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          source: "pmr-ent-storefront",
          fullName,
          phone,
          email,
          category,
          message,
          submittedAt: new Date().toISOString(),
        }),
      });
      if (upstream.ok) {
        return NextResponse.json({
          ok: true,
          delivered: true,
          mode: "backend",
          message: "Your enquiry has been sent to our sales desk.",
        });
      }
    } catch {
      // Fall through to honest WhatsApp / direct contact fallback
    }
  }

  // Honest fallback when no enquiry backend / email service is configured
  return NextResponse.json({
    ok: true,
    delivered: false,
    mode: "whatsapp_fallback",
    message:
      "Automated enquiry email delivery is not configured on this server. Use the WhatsApp or direct email option below to send your validated enquiry.",
  });
}
