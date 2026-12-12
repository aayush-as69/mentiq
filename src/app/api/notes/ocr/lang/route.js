import { ApiError, route } from "@/lib/http";
import { installCustomOcrLanguage, listOcrLanguages } from "@/lib/ocr";

export const GET = route(async () => ({
  languages: listOcrLanguages(),
}));

export const POST = route(
  async ({ request }) => {
    let form;
    try {
      form = await request.formData();
    } catch {
      throw new ApiError(400, "Upload a gzipped .traineddata.gz file.");
    }
    const file = form.get("file");
    const code = form.get("code") || file?.name;
    if (!file || typeof file.arrayBuffer !== "function") {
      throw new ApiError(400, "Select a .traineddata.gz file to install.");
    }
    const bytes = Buffer.from(await file.arrayBuffer());
    try {
      const installed = installCustomOcrLanguage(code, bytes);
      return { ok: true, installed, languages: listOcrLanguages() };
    } catch (err) {
      throw new ApiError(400, err.message);
    }
  },
  { raw: true },
);
