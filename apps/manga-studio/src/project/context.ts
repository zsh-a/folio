import { type ArtifactStore } from "@folio/core";
import { type BinaryStore } from "@folio/storage-opfs";
import { type SqliteDb } from "@folio/storage-sqlite";
import { MangaModelRegistry } from "../models/model-registry";

export interface MangaStorageContext {
  readonly artifacts: ArtifactStore;
  readonly binary: BinaryStore;
  readonly meta: SqliteDb | undefined;
  readonly models: MangaModelRegistry;
}
