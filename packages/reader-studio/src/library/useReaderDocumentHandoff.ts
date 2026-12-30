import { useCallback, useEffect, useRef, useState } from "react";
import { useNavigation, useOptionalRuntime } from "@folio/react";
import type { ReaderBook, ReaderState } from "../state/model";
import { reader } from "../state/store";
import {
  importReaderDocumentHandoff,
  indexBook,
  prepareReaderDocumentHandoff,
  type ReaderRuntime,
} from "../runtime";
import { persistReaderSnapshot } from "../persistence/readerPersistenceQueue";
import {
  consumeDocumentHandoff,
  getDocumentHandoffMarker,
  markDocumentHandoffExpired,
  publishDocumentHandoff,
} from "@folio/document-core";

export function useReaderDocumentHandoff(
  runtime: ReaderRuntime | null,
  status: ReaderState["status"],
  active: ReaderBook | undefined,
  setNotice: (notice: string) => void,
) {
  const navigation = useNavigation();
  const hostServices = useOptionalRuntime();
  const handoffRef = useRef<string | null>(null);
  const [handoffRecovery, setHandoffRecovery] = useState(false);
  const [documentHandoffBusy, setDocumentHandoffBusy] = useState(false);
  const handoffDocument = useCallback(() => {
    if (active === undefined || runtime === null || documentHandoffBusy) return;
    const hostArtifacts = hostServices?.artifacts;
    if (hostArtifacts === undefined) {
      setNotice("请从 Studio Shell 打开 Reader，才能把内容交给 Document Studio");
      return;
    }
    setDocumentHandoffBusy(true);
    void prepareReaderDocumentHandoff(runtime, hostArtifacts, active)
      .then(({ file, sourceRef, content, contentRef }) => {
        const handoffId = publishDocumentHandoff({
          jobId: active.id,
          target: "document",
          name: active.source.name,
          format: content.format,
          file,
          size: active.source.size,
          sourceRef,
          contentRef,
          content,
        });
        setNotice(`${active.title} 正在交给 Document Studio；结构化内容与源文件已托管`);
        window.location.assign(`/documents?handoff=${encodeURIComponent(handoffId)}`);
      })
      .catch((reason: unknown) => {
        setNotice(
          `交给 Document Studio 失败：${reason instanceof Error ? reason.message : String(reason)}`,
        );
      })
      .finally(() => setDocumentHandoffBusy(false));
  }, [active, documentHandoffBusy, hostServices?.artifacts, runtime]);

  useEffect(() => {
    if (runtime === null || status !== "ready") return;
    const handoffId = new URLSearchParams(window.location.search).get("document");
    if (handoffId === null || handoffId === handoffRef.current) return;
    handoffRef.current = handoffId;
    const handoff = consumeDocumentHandoff(handoffId, "reader");
    navigation.navigate("/reader", true);
    if (handoff === undefined) {
      const marker = getDocumentHandoffMarker();
      markDocumentHandoffExpired(handoffId, "reader");
      setHandoffRecovery(true);
      setNotice(
        marker?.id !== handoffId || marker.target !== "reader"
          ? "Document handoff 已过期；请从 Document Studio 重新导入源文件"
          : `Document handoff「${marker.name}」已过期；请从 Document Studio 重新导入源文件`,
      );
      return;
    }
    setHandoffRecovery(false);
    void (async () => {
      try {
        const book = await importReaderDocumentHandoff(runtime, handoff, hostServices?.artifacts);
        const added = reader.addBook(book);
        await persistReaderSnapshot(runtime, { durableLibrary: true });
        if (added) {
          await indexBook(runtime, book);
          setNotice(
            handoff.translation !== undefined || handoff.translationRef !== undefined
              ? `${book.title} 已从 Translation Package 加入书库`
              : handoff.content !== undefined || handoff.contentRef !== undefined
                ? `${book.title} 已从 Content Package 加入书库`
                : `${book.title} 已从源 Artifact 加入书库`,
          );
        } else {
          setNotice(`${handoff.name} 已在书库`);
        }
      } catch (reason) {
        const message = reason instanceof Error ? reason.message : String(reason);
        setHandoffRecovery(true);
        setNotice(message);
      }
    })();
  }, [hostServices?.artifacts, runtime, status]);

  return { handoffDocument, handoffRecovery, documentHandoffBusy };
}
