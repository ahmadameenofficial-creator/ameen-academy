import { NextResponse } from "next/server";
import { handleUpload, type HandleUploadBody } from "@vercel/blob/client";
import { requireAdminApi, unauthorized, badRequest } from "@/lib/admin-api";
import { FILE_TYPES, MAX_FILE_BYTES } from "@/lib/campaign-limits";

const PATH = new RegExp(`^email/[0-9a-f-]{36}\\.(${Object.keys(FILE_TYPES).join("|")})$`);

/** إذن رفع لملف واحد. الملف نفسه بيروح من المتصفح للتخزين مباشرة */
export async function POST(req: Request) {
  if (!(await requireAdminApi("email"))) return unauthorized();
  try {
    const body = (await req.json()) as HandleUploadBody;
    if (body.type !== "blob.generate-client-token") return badRequest("طلب مش مفهوم");
    const result = await handleUpload({
      request: req,
      body,
      onBeforeGenerateToken: async (pathname) => {
        const ext = pathname.match(PATH)?.[1];
        if (!ext) throw new Error("bad path");
        return { allowedContentTypes: [FILE_TYPES[ext]], maximumSizeInBytes: MAX_FILE_BYTES, addRandomSuffix: false };
      },
    });
    return NextResponse.json(result);
  } catch (error) {
    console.error("[admin-email] upload", error instanceof Error ? error.message : "unknown");
    return badRequest("الملف مترفعش. جرّب تاني.");
  }
}
