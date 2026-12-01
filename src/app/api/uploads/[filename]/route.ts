import { NextResponse } from "next/server";
import { readUploadedCampaignImage } from "@/lib/uploads";

export async function GET(
  _request: Request,
  context: { params: Promise<{ filename: string }> },
) {
  const { filename } = await context.params;
  const result = await readUploadedCampaignImage(filename);

  if (!result) {
    return NextResponse.json(
      { error: { code: "IMAGE_NOT_FOUND", message: "Imagem não encontrada." } },
      { status: 404 },
    );
  }

  return new NextResponse(new Uint8Array(result.buffer), {
    status: 200,
    headers: {
      "Content-Type": result.contentType,
      "Cache-Control": "public, max-age=31536000, immutable",
    },
  });
}
