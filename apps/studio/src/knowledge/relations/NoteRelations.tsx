import { noteTitle } from "@folio/knowledge-core/noteTitle";
import { lazy, Suspense, useState } from "react";
import { Network } from "lucide-react";
import { Button, Dialog } from "@folio/react";
import type { KnowledgeStore } from "@folio/knowledge-core/store";
import type { KnowledgeNote } from "@folio/knowledge-core/model";
import type { NoteLink } from "@folio/knowledge-core/markdownAnalysis";
import { Highlight, excerpt } from "../discovery/preview";
import type { Relations } from "./index";
import { useDiscovery } from "./useDiscovery";
import "./styles.css";

const LocalGraph = lazy(() => import("./LocalGraph"));
type Mention = { target: KnowledgeNote; source: KnowledgeNote; offset: number };
export function NoteRelations({
  index,
  note,
  links,
  store,
  onOpen,
  canLink,
}: {
  index: Relations;
  note: KnowledgeNote;
  links: readonly NoteLink[];
  store: KnowledgeStore;
  onOpen: (id: string, offset?: number) => void;
  canLink: boolean;
}) {
  const [graph, setGraph] = useState(false);
  const [pending, setPending] = useState<Mention | null>(null);
  const [busy, setBusy] = useState(false),
    [error, setError] = useState("");
  const incoming = index.incoming.get(note.id) ?? [];
  const saved = index.records.get(note.id) ?? note;
  const suggestions = useDiscovery(index, saved);
  const { mentions, related } = suggestions ?? { mentions: [], related: [] };
  async function confirm(mention: Mention) {
    setBusy(true);
    try {
      await store.linkMention(mention.source, mention.target, mention.offset);
      setPending(null);
    } catch (e) {
      setError(e instanceof Error ? e.message : "无法建立链接");
    } finally {
      setBusy(false);
    }
  }
  const connected = incoming.length || index.outgoing.has(note.id);
  return (
    <div className="kn-links">
      {connected ? (
        <button type="button" className="kn-open-graph" onClick={() => setGraph(true)}>
          <Network size={16} />
          局部图谱
        </button>
      ) : null}
      {incoming.length > 0 && (
        <details className="knowledge-context-section" open>
          <summary className="ui-section-label knowledge-context-heading">
            反向链接 <span>{incoming.length}</span>
          </summary>
          {incoming.map(({ source, link }) => (
            <button
              type="button"
              key={source.id}
              aria-label={noteTitle(source)}
              onClick={() => onOpen(source.id, link.from)}
            >
              <strong>{noteTitle(source)}</strong>
              <small>
                <Highlight text={excerpt(source.body, link.from, 115)} query={link.label} />
              </small>
            </button>
          ))}
        </details>
      )}
      {links.length > 0 && (
        <details className="knowledge-context-section" open>
          <summary className="ui-section-label knowledge-context-heading">
            出站链接 <span>{links.length}</span>
          </summary>
          {links.slice(0, 100).map((link) => {
            const hits = index.resolve(link.target, note.id);
            return (
              <button
                type="button"
                key={link.from}
                title={link.label}
                aria-label={link.label}
                onClick={() => onOpen(link.target)}
              >
                {link.label}
                {hits.length !== 1 && (
                  <small className="kn-unresolved">
                    {hits.length ? "同名 · 请选择" : "未创建"}
                  </small>
                )}
              </button>
            );
          })}
        </details>
      )}
      {mentions.length > 0 && (
        <details className="knowledge-context-section" open>
          <summary className="ui-section-label knowledge-context-heading">
            未链接的提及 <span>{mentions.length}</span>
          </summary>
          {mentions.slice(0, 50).map((item) => (
            <div key={item.source.id} className="kn-mention">
              <button
                type="button"
                aria-label={noteTitle(item.source)}
                onClick={() => onOpen(item.source.id, item.offset)}
              >
                {noteTitle(item.source)}
                <small>
                  <Highlight
                    text={excerpt(item.source.body, item.offset, 115)}
                    query={saved.title}
                  />
                </small>
              </button>
              {canLink && (
                <Button
                  variant="ghost"
                  size="sm"
                  onClick={() => {
                    setPending({ ...item, target: saved });
                    setError("");
                  }}
                >
                  建立链接
                </Button>
              )}
            </div>
          ))}
        </details>
      )}
      {related.length > 0 && (
        <details className="knowledge-context-section" open>
          <summary className="ui-section-label knowledge-context-heading">相关笔记</summary>
          {related.map(({ source, reason }) => (
            <button type="button" key={source.id} onClick={() => onOpen(source.id)}>
              {noteTitle(source)}
              <small>{reason}</small>
            </button>
          ))}
        </details>
      )}
      {suggestions && !mentions.length && !incoming.length && !links.length && !related.length && (
        <p className="knowledge-context-empty">输入 [[，连接相关笔记</p>
      )}
      {graph && (
        <Dialog open title="局部图谱" className="kn-graph-dialog" onClose={() => setGraph(false)}>
          <Suspense fallback={<p>正在加载图谱…</p>}>
            <LocalGraph
              index={index}
              root={saved}
              onOpen={(id) => {
                setGraph(false);
                onOpen(id);
              }}
            />
          </Suspense>
        </Dialog>
      )}
      {pending && (
        <Dialog
          open
          title="建立链接"
          onClose={() => {
            if (!busy) setPending(null);
          }}
        >
          <p>
            将《{noteTitle(pending.source)}》中的这处提及链接到《{pending.target.title}
            》？
          </p>
          <blockquote className="kn-confirm">
            {excerpt(pending.source.body.slice(0, pending.offset).slice(-70))}
            <mark>{pending.target.title}</mark>
            {excerpt(
              pending.source.body.slice(pending.offset + pending.target.title.length),
              0,
              85,
            )}
          </blockquote>
          {error && <p role="alert">{error}</p>}
          <div className="kn-confirm-actions">
            <Button disabled={busy} onClick={() => setPending(null)}>
              取消
            </Button>
            <Button
              variant="primary"
              disabled={busy || !canLink}
              onClick={() => void confirm(pending)}
            >
              确认建立链接
            </Button>
          </div>
        </Dialog>
      )}
    </div>
  );
}
