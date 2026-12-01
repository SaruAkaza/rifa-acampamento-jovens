import { NextResponse } from "next/server";
import { internalErrorResponse } from "@/lib/api-errors";
import { requireAuthenticatedOrganizerApi } from "@/lib/session";
import {
  saveUploadedCampaignImage,
  UploadValidationError,
} from "@/lib/uploads";

export async function POST(request: Request) {
  const auth = await requireAuthenticatedOrganizerApi();
  if (!auth.ok) {
    return auth.response;
  }

  try {
    const formData = await request.formData();
    const file = formData.get("file");

    if (!(file instanceof File)) {
      return NextResponse.json(
        {
          error: {
            code: "INVALID_FILE",
            message: "Selecione um arquivo de imagem para enviar.",
          },
        },
        { status: 400 },
      );
    }

    const saved = await saveUploadedCampaignImage(file);
    return NextResponse.json(saved, { status: 201 });
  } catch (error) {
    if (error instanceof UploadValidationError) {
      return NextResponse.json(
        {
          error: {
            code: error.code,
            message: error.message,
          },
        },
        { status: error.status },
      );
    }

    return internalErrorResponse("Não foi possível salvar a imagem agora.");
  }
}
