import { revalidatePath, revalidateTag } from "next/cache";
import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { env } from "@/config/env";

export const dynamic = "force-dynamic";

const revalidateBodySchema = z.object({
  tag: z.string().min(1).optional(),
  tags: z.array(z.string().min(1)).optional(),
  path: z.string().min(1).optional(),
  paths: z.array(z.string().min(1)).optional(),
});

/**
 * On-demand ISR revalidation webhook for CMS / backend events.
 *
 * POST /api/revalidate
 * Headers: { "x-revalidation-secret": "<REVALIDATION_SECRET>" }
 * Body: { "tags": ["posts"], "paths": ["/"] }
 */
export async function POST(request: NextRequest) {
  const expectedSecret = env.REVALIDATION_SECRET;
  if (!expectedSecret) {
    return NextResponse.json(
      { error: "Revalidation secret is not configured" },
      { status: 503 },
    );
  }

  const providedSecret = request.headers.get("x-revalidation-secret");
  if (providedSecret !== expectedSecret) {
    return NextResponse.json(
      { error: "Invalid revalidation secret" },
      { status: 401 },
    );
  }

  let rawBody: unknown;
  try {
    rawBody = await request.json();
  } catch {
    return NextResponse.json({ error: "Invalid JSON body" }, { status: 400 });
  }

  const parsed = revalidateBodySchema.safeParse(rawBody);
  if (!parsed.success) {
    return NextResponse.json(
      {
        error: "Invalid payload",
        details: z.flattenError(parsed.error).fieldErrors,
      },
      { status: 400 },
    );
  }

  const tagsToRevalidate = [
    ...(parsed.data.tag ? [parsed.data.tag] : []),
    ...(parsed.data.tags ?? []),
  ];
  const pathsToRevalidate = [
    ...(parsed.data.path ? [parsed.data.path] : []),
    ...(parsed.data.paths ?? []),
  ];

  if (tagsToRevalidate.length === 0 && pathsToRevalidate.length === 0) {
    return NextResponse.json(
      { error: "At least one tag or path is required" },
      { status: 400 },
    );
  }

  tagsToRevalidate.forEach((tag) => revalidateTag(tag));
  pathsToRevalidate.forEach((path) => revalidatePath(path));

  return NextResponse.json({
    revalidated: true,
    tags: tagsToRevalidate,
    paths: pathsToRevalidate,
    timestamp: new Date().toISOString(),
  });
}
