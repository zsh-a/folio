import { createDataCompute } from "@folio/data-studio/compute";
import { createDocumentCompute } from "@folio/document-studio/compute";
import { createMangaCompute } from "@folio/manga-studio/compute";
import { createHashHandler } from "./hash";
import type { OperationHandler } from "@folio/runtime-worker";
import { createArtifactIO, defineWorker } from "@folio/runtime-worker";
import { OpfsStore } from "@folio/storage-opfs";
import type { StudioOperation } from "../compute-contract";

const io = createArtifactIO(new OpfsStore("studio"), "opfs");
const { documentExtract } = createDocumentCompute(io);
const { dataParseTable } = createDataCompute(io);
const {
  documentOcrOnnx,
  mangaCleanPreview,
  mangaModelPreload,
  mangaOcrOnnx,
  mangaOcrReview,
  mangaTranslateOnnx,
} = createMangaCompute(io);

/**
 * Compute Worker composition root.
 *
 * Each task family owns its parsing/model logic; this file only maps stable
 * graph operation IDs to handlers.
 */
defineWorker({
  "hash.blake3": createHashHandler(io),
  "document.extract": (task, ctx) => documentExtract(task, ctx),
  "data.parse.table": (task, ctx) => dataParseTable(task, ctx),
  "document.ocr.onnx": (task, ctx) => documentOcrOnnx(task, ctx),
  "manga.ocr.review": (task, ctx) => mangaOcrReview(task, ctx),
  "manga.ocr.onnx": (task, ctx) => mangaOcrOnnx(task, ctx),
  "manga.model.preload": (task, ctx) => mangaModelPreload(task, ctx),
  "manga.translate.onnx": (task, ctx) => mangaTranslateOnnx(task, ctx),
  "manga.clean.preview": (task, ctx) => mangaCleanPreview(task, ctx),
} satisfies Record<StudioOperation, OperationHandler>);
