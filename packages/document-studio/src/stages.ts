import type { DocumentJob, DocumentStageState } from "@folio/document-core";

/** Stage labels are stored with every job, so only their display is translated. */
const STAGE_NAMES: Partial<Record<DocumentStageState["id"], string>> = {
  ingest: "导入",
  normalize: "整理格式",
  extract: "提取文字",
  ocr: "识别图片文字",
  export: "导出",
};

export function stageName(stage: DocumentStageState): string {
  return STAGE_NAMES[stage.id] ?? stage.label;
}

/** Steps that apply to this file. Lists and details count the same ones. */
export function visibleStages(job: DocumentJob): DocumentStageState[] {
  return job.stages.filter((stage) => {
    switch (stage.id) {
      case "translate":
      case "export":
        return !!stage.artifact;
      case "ocr":
        return job.format === "image";
      case "extract":
        return stage.status !== "blocked";
      default:
        return stage.id === "ingest" || stage.id === "normalize";
    }
  });
}
