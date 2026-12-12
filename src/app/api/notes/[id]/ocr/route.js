import { z } from "zod";
import { ApiError, route } from "@/lib/http";
import { listOcrLanguages, readOcrTrainedData } from "@/lib/ocr";
import { applyItemOcr } from "@/services/notes";
import { NextResponse } from "next/server";

const postSchema = z.object({
  text: z.string().max(250_000).optional(),
  mode: z.enum(["client", "server"]).default("client"),
  lang: z.string().max(32).default("eng"),
});

export const GET = route(async ({ request }) => {
  const sp = new URL(request.url).searchParams;
  const langAsset = sp.get("langAsset");
  if (langAsset) {
    const bytes = readOcrTrainedData(langAsset);
    if (!bytes) throw new ApiError(404, "Requested OCR traineddata not installed.");
    return new NextResponse(bytes, {
      headers: {
        "Content-Type": "application/octet-stream",
        "Cache-Control": "private, max-age=3600",
      },
    });
  }
  return {
    available: true,
    engine: "tesseract.js-offline",
    languages: listOcrLanguages(),
  };
});

export const POST = route(async ({ user, params, body }) => {
  const { id: raw } = await params;
  const id = Number(raw);
  if (!Number.isSafeInteger(id) || id < 1) throw new ApiError(400, "Invalid item id.");
  const input = postSchema.parse(body ?? {});
  return applyItemOcr(user.id, id, input);
});
