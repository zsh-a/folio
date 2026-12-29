import { definition as markets } from "@folio/market-board/app-definition";
import { definition as reader } from "@folio/reader-studio/app-definition";
import { definition as media } from "@folio/media-studio/app-definition";
import { definition as data } from "@folio/data-studio/app-definition";
import { definition as manga } from "@folio/manga-studio/app-definition";
import { definition as documents } from "@folio/document-studio/app-definition";
import { definition as docgen } from "@folio/docgen-studio/app-definition";
import { hostDefinitions } from "./host-definitions";
/** Ordered pure-data catalog; UI registration resolves implementations by these identities. */
export const APP_DEFINITIONS = [
  markets,
  reader,
  hostDefinitions.knowledge,
  hostDefinitions.diagram,
  media,
  data,
  manga,
  documents,
  hostDefinitions.studio,
  docgen,
] as const;
export const INSTALLABLE_APPS = [hostDefinitions.workspace, ...APP_DEFINITIONS] as const;
