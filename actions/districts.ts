"use server";

import { revalidatePath } from "next/cache";
import { captureOperationalError } from "@/lib/monitoring/capture-operational-error";
import {
  requireDistrictOperator,
  OperatorAuthorizationError,
  type OperatorSession,
} from "@/lib/operator/operator-auth";
import {
  createDistrict,
  deleteDistrictData,
  DistrictError,
  mutateDistrict,
  renameDistrict,
  reviewDistrict,
  type DistrictMutation,
  type DistrictRequest,
} from "@/lib/operator/districts";
import { changeDistrictMembership, check, type MembershipChange } from "@/lib/operator/district-membership";
import {
  cancelInvitation,
  districtDetails,
  districtHistory,
  inviteTeacher,
  lookupTeacher,
  revokeInvitations,
} from "@/lib/operator/district-teachers";
import { routes } from "@/lib/routes";

async function authorized<T>(operation: (operator: OperatorSession) => Promise<T>, refresh = false) {
  try {
    const data = await operation(await requireDistrictOperator());
    if (refresh) {
      revalidatePath(routes.operator, "layout");
      revalidatePath(routes.app, "layout");
    }
    return { success: true, ...data } as const;
  } catch (error) {
    if (!(error instanceof OperatorAuthorizationError || error instanceof DistrictError)) {
      captureOperationalError("operator.district", error);
    }
    return {
      success: false,
      error: "Operation unavailable. Verify the target and review the district again.",
    } as const;
  }
}

export async function createDistrictAction(name: string) {
  return authorized(async (operator) => ({ district: await createDistrict(operator, name) }), true);
}

export async function renameDistrictAction(id: string, previous: string, name: string) {
  return authorized(async (operator) => {
    await renameDistrict(operator, id, previous, name);
    return {};
  }, true);
}

export async function districtDetailsAction(id: string) {
  return authorized(async () => ({ details: await districtDetails(id) }));
}

export async function districtHistoryAction(id: string, before?: string) {
  return authorized(async () => ({ history: await districtHistory(id, before) }));
}

export async function lookupTeacherAction(email: string) {
  return authorized(async () => ({ teacher: await lookupTeacher(email) }));
}

export async function inviteTeacherAction(id: string, name: string, email: string) {
  return authorized(async (operator) => {
    await inviteTeacher(operator, id, name, email);
    return {};
  }, true);
}

export async function cancelInvitationAction(id: string, invitationId: string) {
  return authorized(
    async (operator) => ({ revoked: await cancelInvitation(operator, id, invitationId) }),
    true
  );
}

export async function changeMembershipAction(input: MembershipChange & { email?: string }) {
  return authorized(async (operator) => {
    if (input.destination) {
      const { account } = await lookupTeacher(input.email ?? "");
      check(account && account.targetClerkUserId === input.targetClerkUserId);
    }
    await changeDistrictMembership(operator, input);
    return {};
  }, true);
}

export async function reviewDistrictAction(districtId: string) {
  return authorized(async (operator) => {
    const review = await reviewDistrict(operator, districtId);
    const details = await districtDetails(districtId);
    const reviewed = new Set(review.workspaceIds);
    check(
      details.name === review.name &&
        details.members.length === reviewed.size &&
        details.members.every((member) => reviewed.has(member.id))
    );
    return { review, details };
  });
}

export async function deleteDistrictDataAction(input: DistrictRequest) {
  return authorized(async (operator) => ({ counts: await deleteDistrictData(operator, input) }), true);
}

export async function districtLifecycleAction(
  input: DistrictRequest,
  action: Exclude<DistrictMutation, "DELETE_DATA">
) {
  return authorized(async (operator) => {
    check(action === "ARCHIVE" || action === "RESTORE" || action === "TERMINATE");
    const { revoked } = await mutateDistrict(operator, input, action);
    return { revoked: await revokeInvitations(revoked) };
  }, true);
}
