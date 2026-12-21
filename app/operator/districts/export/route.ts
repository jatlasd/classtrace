import { captureOperationalError } from "@/lib/monitoring/capture-operational-error";
import { exportDistrict } from "@/lib/operator/district-export";
import { DistrictError } from "@/lib/operator/districts";
import { OperatorAuthorizationError, requireDistrictOperator } from "@/lib/operator/operator-auth";

const headers = {
  "Cache-Control": "private, no-store",
  "X-Content-Type-Options": "nosniff",
  "Cross-Origin-Resource-Policy": "same-origin",
};

function denied() {
  return new Response("District export unavailable.", { status: 403, headers });
}

export async function POST(request: Request) {
  const site = request.headers.get("sec-fetch-site");
  if (site ? site !== "same-origin" : request.headers.get("origin") !== new URL(request.url).origin) {
    return denied();
  }
  try {
    const operator = await requireDistrictOperator();
    if (request.headers.get("content-type")?.split(";")[0] !== "application/x-www-form-urlencoded") {
      return denied();
    }
    const reader = request.body?.getReader();
    if (!reader) return denied();
    let body = "";
    for (;;) {
      const chunk = await reader.read();
      if (chunk.done) break;
      if (body.length + chunk.value.length > 4096) {
        await reader.cancel();
        return denied();
      }
      body += Buffer.from(chunk.value).toString("latin1");
    }
    const form = new URLSearchParams(body);
    if (form.size !== 3) return denied();
    const { exportedAt, stream } = await exportDistrict(operator, {
      districtId: form.get("districtId") ?? "",
      previewId: form.get("previewId") ?? "",
      confirmation: form.get("confirmation") ?? "",
    });
    const date = exportedAt.toISOString().slice(0, 10);
    return new Response(stream, {
      headers: {
        ...headers,
        "Content-Type": "application/zip",
        "Content-Disposition": `attachment; filename="classtrace-district-${date}.zip"`,
      },
    });
  } catch (error) {
    if (error instanceof OperatorAuthorizationError) return denied();
    if (!(error instanceof DistrictError)) captureOperationalError("operator.district", error);
    return new Response("Export unavailable. Return to district operations and review the scope again.", {
      status: 409, headers,
    });
  }
}
