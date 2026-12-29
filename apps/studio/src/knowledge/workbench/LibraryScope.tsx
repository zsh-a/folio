import { Button } from "@folio/react";
import { CalendarDays, Clock3, Files, Star } from "lucide-react";
import type { KnowledgeWorkbench } from "./useKnowledgeWorkbench";

const scopes = [
  { id: "all", name: "全部", title: "全部笔记", Icon: Files },
  { id: "favorites", name: "收藏", title: "收藏", Icon: Star },
  { id: "recent", name: "最近", title: "最近打开", Icon: Clock3 },
] as const;

export function LibraryScope({ controller }: { controller: KnowledgeWorkbench }) {
  const { view, setView, workbench, state, notes, busy, run, openDaily } = controller;
  const count = {
    all: notes.length,
    favorites: workbench.state.favorites.filter((id) => Object.hasOwn(state.notes, id)).length,
    recent: workbench.state.recent.filter((id) => Object.hasOwn(state.notes, id)).length,
  };
  return (
    <div className="kn-scope-navigation">
      {!controller.mobile && (
        <Button
          variant="ghost"
          className="kn-daily"
          disabled={busy}
          onClick={() => void run(openDaily)}
        >
          <CalendarDays size={16} />
          今日日记
        </Button>
      )}
      <div
        role="group"
        aria-label="笔记范围"
        className="knowledge-filter-row"
        onKeyDown={(event) => {
          const i = scopes.findIndex((scope) => scope.id === view);
          const last = scopes.length - 1;
          let next;
          switch (event.key) {
            case "Home":
              next = 0;
              break;
            case "End":
              next = last;
              break;
            case "ArrowLeft":
            case "ArrowUp":
              next = i === 0 ? last : i - 1;
              break;
            case "ArrowRight":
            case "ArrowDown":
              next = i === last ? 0 : i + 1;
              break;
            default:
              return;
          }
          event.preventDefault();
          setView(scopes[next]!.id);
          event.currentTarget.querySelectorAll("button")[next]?.focus();
        }}
      >
        {scopes.map(({ id, name, title, Icon }) => (
          <Button
            key={id}
            variant="ghost"
            aria-label={name}
            aria-pressed={view === id}
            tabIndex={view === id ? 0 : -1}
            onClick={() => setView(id)}
          >
            {!controller.mobile && <Icon size={16} />}
            {controller.mobile ? name : title}
            {count[id] > 0 && <span aria-hidden="true">{count[id].toLocaleString()}</span>}
          </Button>
        ))}
      </div>
    </div>
  );
}
