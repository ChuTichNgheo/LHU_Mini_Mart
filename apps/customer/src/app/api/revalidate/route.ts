import { revalidatePath, revalidateTag } from "next/cache";
import { NextRequest, NextResponse } from "next/server";
import { clearServerReadCache } from "@/lib/server-cache";

/**
 * Endpoint On-Demand ISR Revalidation cho Admin CMS (Wave 6).
 * Bảo vệ bằng biến môi trường REVALIDATE_SECRET qua header `x-revalidate-secret`.
 */
export async function POST(request: NextRequest) {
  const configuredSecret = process.env.REVALIDATE_SECRET;
  const providedSecret = request.headers.get("x-revalidate-secret");

  if (!configuredSecret) {
    return NextResponse.json(
      { ok: false, message: "REVALIDATE_SECRET chưa được cấu hình trên server." },
      { status: 503 }
    );
  }

  if (!providedSecret || providedSecret !== configuredSecret) {
    return NextResponse.json({ ok: false, message: "Unauthorized" }, { status: 401 });
  }

  let body: { paths?: unknown; tags?: unknown } = {};
  try {
    body = (await request.json()) as { paths?: unknown; tags?: unknown };
  } catch {
    return NextResponse.json({ ok: false, message: "Invalid JSON payload" }, { status: 400 });
  }

  const revalidatedPaths: string[] = [];
  const revalidatedTags: string[] = [];

  clearServerReadCache();

  if (Array.isArray(body.paths)) {
    for (const rawPath of body.paths) {
      if (typeof rawPath === "string" && rawPath.startsWith("/")) {
        revalidatePath(rawPath);
        revalidatedPaths.push(rawPath);
      }
    }
  }

  if (Array.isArray(body.tags)) {
    for (const rawTag of body.tags) {
      if (typeof rawTag === "string" && rawTag.trim()) {
        revalidateTag(rawTag.trim());
        revalidatedTags.push(rawTag.trim());
      }
    }
  }

  if (revalidatedPaths.length === 0 && revalidatedTags.length === 0) {
    revalidatePath("/");
    revalidatePath("/sitemap.xml");
    revalidatedPaths.push("/", "/sitemap.xml");
  }

  return NextResponse.json({
    ok: true,
    revalidatedPaths,
    revalidatedTags,
    timestamp: new Date().toISOString(),
  });
}
