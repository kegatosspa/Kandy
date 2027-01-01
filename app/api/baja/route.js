import { NextResponse } from "next/server";
import { supabaseAdmin } from "@/lib/supabase";
import { isUuid } from "@/lib/order";

// El cliente deja de recibir promociones. Un token desconocido responde igual, para no revelar nada.
export async function POST(req) {
  try {
    const { token } = await req.json();
    if (isUuid(token)) {
      const { error } = await supabaseAdmin().from("customers")
        .update({ marketing: false, marketing_off_at: new Date().toISOString() }).eq("unsub_token", token);
      if (error) throw error;
    }
    return NextResponse.json({ ok: true });
  } catch (e) {
    console.error("baja", e);
    return NextResponse.json({ error: "error" }, { status: 500 });
  }
}
