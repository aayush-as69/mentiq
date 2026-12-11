import { idParam, route } from "@/lib/http";
import { readItemFile } from "@/services/notes";

/**
 * Serves a file from My notes. PDFs, pictures and plain text can open in the browser; everything else
 * downloads. The sandbox policy stops any script inside a file from running on Mentiq's pages (Chrome's PDF
 * viewer refuses to open under it, so PDFs, which are sniff-proof and run no page scripts, go without it).
 */
export const GET = route(async ({ user, params, request }) => {
  const file = await readItemFile(user.id, idParam(params.id));
  const download = new URL(request.url).searchParams.has("download") || !file.viewable;
  const encoded = encodeURIComponent(file.fileName);
  const ascii = file.fileName.replace(/[^\x20-\x7e]/g, "_").replace(/"/g, "_");
  return new Response(file.bytes, {
    headers: {
      "Content-Type": file.viewable ? file.mime : "application/octet-stream",
      "Content-Disposition": `${download ? "attachment" : "inline"}; filename="${ascii}"; filename*=UTF-8''${encoded}`,
      "Content-Security-Policy": file.mime === "application/pdf" && !download
        ? "frame-ancestors 'none'; base-uri 'none'; form-action 'none'"
        : "sandbox; default-src 'none'; img-src 'self'; style-src 'unsafe-inline'; frame-ancestors 'none'",
      "X-Content-Type-Options": "nosniff",
      "Cache-Control": "private, no-store",
    },
  });
});
