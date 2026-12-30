export const routes = {
  root: "/",
  privacy: "/privacy",
  terms: "/terms",
  support: "/support",
  dataDeletion: "/data-deletion",
  demo: "/demo",
  betaAcknowledgements: "/beta-acknowledgements",
  app: "/app",
  feed: "/app/feed",
  drafts: "/app/drafts",
  draftPhoto: (draftId: string, photoId: string): string =>
    `/app/drafts/photo?${new URLSearchParams({ draftId, photoId })}`,
  explore: "/app/explore",
  roster: "/app/roster",
  studentsPrefix: "/app/students",
  /** Opens one draft's review. The ID says nothing about the draft. */
  reviewDraft: (draftId: string): string =>
    `/app/feed?draft=${encodeURIComponent(draftId)}`,
  student: (studentId: string): string => `/app/students/${studentId}`,
  studentReport: (studentId: string): string =>
    `/app/students/${studentId}/report`,
  evidencePhoto: (evidenceId: string): string =>
    `/app/evidence/${evidenceId}/photo`,
  settings: "/app/settings",
  workspaceExport: "/app/settings/export",
  operator: "/operator",
  signIn: "/sign-in",
  signUp: "/sign-up",
} as const;

export function isStudentProfilePath(pathname: string): boolean {
  return pathname.startsWith(`${routes.studentsPrefix}/`);
}
