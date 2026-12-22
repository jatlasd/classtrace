import { CurrentWorkspaceError, getCurrentWorkspace } from "@/lib/auth/get-current-workspace";
import { readWorkspaceExport } from "@/lib/export/workspace-export";
import { workspaceFiles } from "@/lib/export/workspace-files";
import { zip } from "@/lib/export/zip";
import { captureOperationalError } from "@/lib/monitoring/capture-operational-error";
import { routes } from "@/lib/routes";

const headers = {
  "Cache-Control": "private, no-store",
  "X-Content-Type-Options": "nosniff",
  "Cross-Origin-Resource-Policy": "same-origin",
};

function unavailable() {
  return new Response("Workspace export unavailable.", { status: 403, headers });
}

export async function POST(request: Request) {
  const site = request.headers.get("sec-fetch-site");
  if (site ? site !== "same-origin" : request.headers.get("origin") !== new URL(request.url).origin) {
    return unavailable();
  }

  try {
    const workspace = await getCurrentWorkspace();
    const snapshot = await readWorkspaceExport(workspace);
    if (!snapshot) return unavailable();

    const archive = zip(workspaceFiles(snapshot), snapshot.exportedAt);
    const stream = new ReadableStream({
      async pull(controller) {
        try {
          const chunk = await archive.next();
          if (chunk.done) controller.close();
          else controller.enqueue(chunk.value);
        } catch (error) {
          captureOperationalError("workspace.export", error);
          controller.error(new Error("Workspace download interrupted."));
        }
      },
      async cancel() {
        await archive.return();
      },
    });
    const date = snapshot.exportedAt.toISOString().slice(0, 10);
    return new Response(stream, {
      headers: {
        ...headers,
        "Content-Type": "application/zip",
        "Content-Disposition": `attachment; filename="classtrace-workspace-${date}.zip"`,
      },
    });
  } catch (error) {
    if (error instanceof CurrentWorkspaceError) return unavailable();
    captureOperationalError("workspace.export", error);
    return new Response(null, {
      status: 303,
      headers: { ...headers, Location: `${routes.settings}?exportError=1#export` },
    });
  }
}
