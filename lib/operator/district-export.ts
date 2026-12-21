import "server-only";

import { prisma } from "@/lib/db/prisma";
import { readDistrictMemberExport } from "@/lib/export/workspace-export";
import { workspaceFiles } from "@/lib/export/workspace-files";
import { zip } from "@/lib/export/zip";
import { captureOperationalError } from "@/lib/monitoring/capture-operational-error";
import { type DistrictRequest, startDistrictOperation } from "./districts";
import type { OperatorSession } from "./operator-auth";

export async function exportDistrict(operator: OperatorSession, input: DistrictRequest) {
  const audit = await startDistrictOperation(operator, input, "EXPORT");
  const verify = () => prisma.$transaction(audit.verify, {
    isolationLevel: "RepeatableRead", timeout: 30000,
  });
  let scope;
  try {
    scope = await verify();
  } catch (error) {
    await audit.finish("FAILED");
    throw error;
  }

  const { district, members, counts } = scope;
  const exportedAt = new Date();
  async function* entries() {
    const workspaces = [];
    for (const [index, member] of members.entries()) {
      const snapshot = await readDistrictMemberExport({
        districtId: district.id, workspaceId: member.id, teacherProfileId: member.teacherProfileId,
      });
      if (!snapshot) throw new Error("District membership changed.");
      const folder = "workspaces/" + String(index + 1).padStart(6, "0");
      workspaces.push({ workspaceId: member.id, folder });
      for await (const file of workspaceFiles(snapshot)) {
        yield { path: folder + "/" + file.path, data: file.data };
      }
    }
    // Don't finalize a valid ZIP if any reviewed workspace changed during delivery.
    await verify();
    const manifest = {
      format: "classtrace-district", version: 1, exportedAt, district, counts, workspaces,
    };
    yield { path: "manifest.json", data: Buffer.from(JSON.stringify(manifest, null, 2)) };
  }

  const archive = zip(entries(), exportedAt);
  let cancelled = false;
  let completion: Promise<void> | undefined;
  async function fail() {
    try {
      await audit.finish("FAILED");
    } catch (error) {
      // STARTED remains durable if the audit store itself goes offline.
      captureOperationalError("operator.district", error);
    }
  }
  const stream = new ReadableStream<Uint8Array>({
    async pull(controller) {
      try {
        const part = await archive.next();
        if (cancelled) return;
        if (!part.done) {
          controller.enqueue(part.value);
          return;
        }
        completion = audit.finish("SUCCEEDED");
        await completion;
        if (!cancelled) controller.close();
      } catch (error) {
        if (cancelled) return;
        captureOperationalError("operator.district", error);
        completion = fail();
        await completion;
        if (!cancelled) controller.error(new Error("District download interrupted."));
      }
    },
    async cancel() {
      cancelled = true;
      try {
        await archive.return();
      } finally {
        await (completion ?? fail());
      }
    },
  });
  return { exportedAt, stream };
}
