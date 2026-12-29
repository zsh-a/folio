import type { GitTarget } from "@folio/knowledge-core/model";

export const knowledgeCredentialId = (target: Pick<GitTarget, "owner" | "repo"> | null) =>
  target
    ? `github:${target.owner.trim().toLowerCase()}/${target.repo.trim().toLowerCase()}`
    : "github:unconfigured";
