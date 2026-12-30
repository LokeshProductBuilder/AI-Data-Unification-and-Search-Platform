import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { visitFrom } from "@/lib/visits";

export const dynamic = "force-dynamic";

const SITE_ORIGIN = "https://lokeshproductbuilder.github.io";

function cors(res: NextResponse) {
  res.headers.set("Access-Control-Allow-Origin", SITE_ORIGIN);
  res.headers.set("Access-Control-Allow-Methods", "POST, OPTIONS");
  res.headers.set("Access-Control-Allow-Headers", "Content-Type");
  return res;
}

export function OPTIONS() {
  return cors(new NextResponse(null, { status: 204 }));
}

/** Record one open of the website or demo. The reply is empty on purpose. */
export async function POST(req: NextRequest) {
  const raw = await req.text();
  if (raw.length > 2000) return cors(new NextResponse(null, { status: 204 }));

  let body: unknown = null;
  try {
    body = JSON.parse(raw);
  } catch {
    return cors(new NextResponse(null, { status: 204 }));
  }

  const visit = visitFrom(body, req.headers);
  if (!visit) return cors(new NextResponse(null, { status: 204 }));

  // A flood shouldn't fill the database. Real friends won't hit this.
  const recent = await prisma.siteVisit.count({
    where: { createdAt: { gte: new Date(Date.now() - 60_000) } },
  });
  if (recent >= 60) return cors(new NextResponse(null, { status: 204 }));

  try {
    await prisma.siteVisit.create({ data: visit });
  } catch (e) {
    console.error("Could not save a visit:", e);
  }
  return cors(new NextResponse(null, { status: 204 }));
}
