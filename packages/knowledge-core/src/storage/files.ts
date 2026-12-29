import { parse, stringify } from "yaml";
import {
  decodeCollection,
  decodeContent,
  decodeNote,
  emptyContent,
  newNote,
  object,
  validId,
  type KnowledgeContent,
  type KnowledgeNote,
} from "../session/model";
import { decodeAttachments } from "../attachments/attachmentModel";

export const PREFIX = "knowledge/";
export const MANIFEST = `${PREFIX}manifest.json`;
export const FOLDERS = `${PREFIX}folders.json`;
export const ATTACHMENTS = `${PREFIX}attachments.json`;
export const FILE_LIMIT = 2 * 1024 * 1024;
export const TRANSFER_LIMIT = 16 * 1024 * 1024;
const CURRENT = "folio-knowledge";
export const PREVIOUS_KNOWLEDGE_FORMAT = "bcr-knowledge";
export type KnowledgeFormat = typeof CURRENT | typeof PREVIOUS_KNOWLEDGE_FORMAT;

export function knowledgeManifest(raw: string) {
  const { format, version } = object(JSON.parse(raw));
  if (
    (format !== CURRENT && format !== PREVIOUS_KNOWLEDGE_FORMAT) ||
    (version !== 1 && version !== 2 && version !== 3 && version !== 4)
  )
    throw new Error("远端知识库格式不支持");
  return { format, version } as const;
}

function supportedNote(metadata: Record<string, unknown>) {
  if (metadata.format === "folio-note")
    return metadata.bcr === undefined && (metadata.version === 1 || metadata.version === 2);
  return metadata.format === undefined && (metadata.bcr === 1 || metadata.bcr === 2);
}

export function noteMarkdown(note: KnowledgeNote, format: KnowledgeFormat = CURRENT): string {
  const { body, citations: _citations, ...metadata } = note;
  const version = note.path === undefined ? 1 : 2;
  const header =
    format === PREVIOUS_KNOWLEDGE_FORMAT ? { bcr: version } : { format: "folio-note", version };
  return `---\n${stringify({ ...header, ...metadata }, { lineWidth: 0 })}---\n${body}`;
}
export function parseNoteMarkdown(raw: string, id: string, citations: unknown = []): KnowledgeNote {
  const match = /^---\r?\n([\s\S]*?)\r?\n---(?:\r?\n|$)/u.exec(raw);
  if (!match || match[1]!.length > 32_000) throw new Error(`笔记 ${id} 缺少有效的元数据`);
  const metadata = object(parse(match[1]!, { maxAliasCount: 0, uniqueKeys: true, schema: "core" }));
  if (!supportedNote(metadata) || metadata.id !== id)
    throw new Error(`笔记 ${id} 的格式或身份不匹配`);
  return decodeNote({ ...metadata, body: raw.slice(match[0].length), citations });
}
export function importMarkdown(raw: string, filename: string): KnowledgeNote {
  const note = newNote(filename.replace(/\.md$/iu, ""));
  const match = /^---\r?\n([\s\S]*?)\r?\n---(?:\r?\n|$)/u.exec(raw);
  if (match) {
    const metadata = object(parse(match[1]!, { maxAliasCount: 0, schema: "core" }));
    if (metadata.format === "folio-note" && (!supportedNote(metadata) || !validId(metadata.id)))
      throw new Error("笔记的格式或身份不匹配");
    if (supportedNote(metadata) && validId(metadata.id))
      return { ...parseNoteMarkdown(raw, metadata.id), id: note.id, collectionId: null };
  }
  return decodeNote({ ...note, body: raw });
}
export function contentManifest(content: KnowledgeContent, format: KnowledgeFormat = CURRENT) {
  const version = content.attachments
    ? 4
    : content.folders.length
      ? 3
      : Object.values(content.notes).some((note) => note.path !== undefined)
        ? 2
        : 1;
  return JSON.stringify({ format, version }) + "\n";
}

export function contentFiles(
  content: KnowledgeContent,
  format: KnowledgeFormat = CURRENT,
): Record<string, string> {
  const files: Record<string, string> = {
    [MANIFEST]: contentManifest(content, format),
  };
  if (content.folders.length)
    files[FOLDERS] = JSON.stringify([...content.folders].sort(), null, 2) + "\n";
  if (content.attachments) files[ATTACHMENTS] = JSON.stringify(content.attachments, null, 2) + "\n";
  for (const note of Object.values(content.notes).sort((a, b) => a.id.localeCompare(b.id))) {
    files[`${PREFIX}notes/${note.id}.md`] = noteMarkdown(note, format);
    files[`${PREFIX}citations/${note.id}.json`] = JSON.stringify(note.citations, null, 2) + "\n";
  }
  for (const collection of Object.values(content.collections).sort((a, b) =>
    a.id.localeCompare(b.id),
  ))
    files[`${PREFIX}collections/${collection.id}.json`] =
      JSON.stringify(collection, null, 2) + "\n";
  return files;
}
export const isManagedPath = (path: string): boolean =>
  path === MANIFEST ||
  path === FOLDERS ||
  path === ATTACHMENTS ||
  /^knowledge\/(notes\/[^/]+\.md|citations\/[^/]+\.json|collections\/[^/]+\.json)$/u.test(path);
export function filesContent(files: Record<string, string>): KnowledgeContent {
  if (files[MANIFEST] === undefined) {
    if (Object.keys(files).some(isManagedPath))
      throw new Error("远端 knowledge 目录缺少格式声明，未覆盖任何文件");
    return emptyContent();
  }
  const manifest = knowledgeManifest(files[MANIFEST]);
  const result = emptyContent();
  if (manifest.version === 3 || manifest.version === 4) {
    const raw = files[FOLDERS];
    if (raw === undefined && manifest.version === 3) throw new Error("远端知识库缺少目录清单");
    result.folders = raw === undefined ? [] : JSON.parse(raw);
  } else if (files[FOLDERS] !== undefined) throw new Error("远端知识库格式不支持");
  if (manifest.version === 4) {
    if (files[ATTACHMENTS] === undefined) throw new Error("知识库缺少附件清单");
    result.attachments = decodeAttachments(JSON.parse(files[ATTACHMENTS]));
  } else if (files[ATTACHMENTS] !== undefined) throw new Error("远端附件格式不支持");
  for (const [path, raw] of Object.entries(files)) {
    if (new TextEncoder().encode(raw).length > FILE_LIMIT)
      throw new Error("远端笔记超过 2 MiB 限制");
    const noteMatch = /^knowledge\/notes\/([^/]+)\.md$/u.exec(path);
    if (noteMatch) {
      const id = noteMatch[1]!;
      if (!validId(id)) throw new Error("远端笔记文件名无效");
      const citation = files[`${PREFIX}citations/${id}.json`];
      result.notes[id] = parseNoteMarkdown(
        raw,
        id,
        citation === undefined ? [] : JSON.parse(citation),
      );
    }
    const collectionMatch = /^knowledge\/collections\/([^/]+)\.json$/u.exec(path);
    if (collectionMatch) {
      const c = decodeCollection(JSON.parse(raw));
      if (c.id !== collectionMatch[1]) throw new Error("远端集合文件名与身份不一致");
      result.collections[c.id] = c;
    }
  }
  return decodeContent(result);
}
