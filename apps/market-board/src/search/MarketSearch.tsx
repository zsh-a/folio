import { marketInstrumentName } from "@folio/market-data";
import { ChevronRight, Search, X } from "lucide-react";
import { Button, Kbd, Spinner } from "@folio/react";
import { useState, useEffect, useLayoutEffect } from "react";
import { useNavigation } from "@folio/react";
import type { MarketInstrument, MarketSectorPulse } from "@folio/market-data";
import type { useMarketDiscovery } from "./useMarketDiscovery";
export function MarketSearch({
  discovery,
  collapsed,
  macro,
  sectors,
  onSector,
  demo,
  onOpen,
}: {
  sectors: readonly MarketSectorPulse[];
  onSector: (s: MarketSectorPulse) => void;
  demo: boolean;
  collapsed: boolean;
  macro: boolean;
  discovery: ReturnType<typeof useMarketDiscovery>;
  onOpen: (instrument: MarketInstrument) => Promise<void>;
}) {
  const {
    query,
    searchOpen,
    searchCursor,
    searchingQuote,
    quoteError,
    searchRef,
    search,
    setQuery,
    setSearchOpen,
    setSearchCursor,
    setQuoteError,
  } = discovery;
  useLayoutEffect(() => {
    if (collapsed && searchOpen) searchRef.current?.focus();
  }, [collapsed, searchOpen, searchRef]);
  const nav = useNavigation();
  const [links, setLinks] = useState<{ label: string; type: string; url: string }[]>([]);
  const key = query.trim().toLowerCase();
  useEffect(() => {
    setLinks([]);
    if (!searchOpen || key.length < 2) return;
    let alive = true;
    void import("./searchEconomy").then(({ searchEconomy }) => {
      if (alive) setLinks(searchEconomy(key));
    });
    return () => {
      alive = false;
    };
  }, [key, searchOpen]);
  const matches = (v: string) => v.toLowerCase().includes(key);
  const stocks = macro
    ? []
    : demo
      ? discovery.allQuotes
          .filter((q) =>
            matches(marketInstrumentName(q.instrument) + q.instrument.name + q.instrument.symbol),
          )
          .map((q) => ({ instrument: q.instrument, providerType: "演示" }))
      : search.results;
  const expanded = searchOpen && key.length >= 2;
  const results = [
    ...(macro ? [] : sectors)
      .filter((s) => matches(s.name + s.code))
      .slice(0, 4)
      .map((s) => ({ label: s.name, code: s.code, type: "行业", run: () => onSector(s) })),
    ...links.map((l) => ({
      label: l.label,
      code: "宏观研究",
      type: l.type,
      run: () => nav.navigate(l.url),
    })),
    ...stocks.map((s) => ({
      label: marketInstrumentName(s.instrument),
      code: s.instrument.symbol + " · " + s.instrument.venue,
      type: s.providerType,
      run: () => void onOpen(s.instrument),
    })),
  ];
  useEffect(() => {
    if (!expanded) return;
    document.getElementById("ma-match-" + searchCursor)?.scrollIntoView({ block: "nearest" });
  }, [expanded, searchCursor]);
  const choose = (index: number) => {
    if (results[index]) {
      setSearchOpen(false);
      if (collapsed) searchRef.current?.blur();
      setQuery("");
      results[index].run();
    }
  };
  return (
    <div
      className="ma-search-shell"
      data-collapsed={collapsed || undefined}
      data-searching={searchOpen || undefined}
    >
      <div className="ma-search">
        {search.loading ? <Spinner size="sm" /> : <Search />}
        <input
          ref={searchRef}
          role="combobox"
          aria-label={macro ? "搜索宏观研究" : "搜索证券"}
          aria-expanded={expanded}
          aria-activedescendant={
            expanded && results[searchCursor] ? "ma-match-" + searchCursor : undefined
          }
          aria-controls="ma-search-results"
          aria-autocomplete="list"
          value={query}
          onFocus={() => setSearchOpen(true)}
          onBlur={() =>
            window.setTimeout(() => {
              if (document.activeElement !== searchRef.current) setSearchOpen(false);
            }, 160)
          }
          onChange={(event) => {
            setQuery(event.target.value);
            setSearchCursor(0);
            setSearchOpen(true);
            setQuoteError(null);
          }}
          onKeyDown={(event) => {
            if (event.nativeEvent.isComposing || event.keyCode === 229) return;
            if (event.key === "Escape") {
              setSearchOpen(false);
              event.currentTarget.blur();
            } else if (!expanded) return;
            else if (event.key === "ArrowDown") {
              event.preventDefault();
              setSearchCursor((cursor) => Math.min(Math.max(0, results.length - 1), cursor + 1));
            } else if (event.key === "ArrowUp") {
              event.preventDefault();
              setSearchCursor((cursor) => Math.max(0, cursor - 1));
            } else if (event.key === "Enter") {
              const result = results[searchCursor];
              if (result !== undefined) {
                event.preventDefault();
                choose(searchCursor);
              }
            }
          }}
          placeholder={macro ? "搜索经济体、指标、历史事件" : "搜索证券、行业、指标"}
        />
        {collapsed ? (
          <Button
            className="ma-search-dismiss"
            variant="ghost"
            onMouseDown={(e) => e.preventDefault()}
            onClick={() => {
              setQuery("");
              setSearchOpen(false);
              searchRef.current?.blur();
            }}
          >
            取消
          </Button>
        ) : query ? (
          <button
            type="button"
            className="ma-search-clear"
            aria-label={macro ? "清空宏观搜索" : "清空证券与行业搜索"}
            onMouseDown={(e) => e.preventDefault()}
            onClick={() => {
              setQuery("");
              setSearchCursor(0);
              setQuoteError(null);
              searchRef.current?.focus();
            }}
          >
            <X size={16} />
          </button>
        ) : (
          <Kbd>/</Kbd>
        )}
      </div>
      <div
        id="ma-search-results"
        className="ma-search-results"
        role="listbox"
        data-open={expanded ? "" : undefined}
      >
        <div className="ma-search-summary">
          <span>搜索市场</span>
          <small>
            {search.loading
              ? results.length > 0
                ? "正在补充在线结果"
                : "正在搜索"
              : search.remoteAvailable === false
                ? `${results.length} 个本地结果 · 在线搜索暂不可用`
                : `${results.length} 个结果`}
          </small>
        </div>
        {results.map((result, index) => (
          <Button
            variant="ghost"
            type="button"
            role="option"
            id={"ma-match-" + index}
            tabIndex={-1}
            aria-selected={index === searchCursor}
            key={index}
            className={index === searchCursor ? "active" : ""}
            onMouseDown={(event) => event.preventDefault()}
            onPointerMove={(event) => {
              if (event.pointerType === "mouse" && (event.movementX || event.movementY))
                setSearchCursor(index);
            }}
            onClick={() => choose(index)}
            disabled={searchingQuote !== null}
          >
            <i>{result.type}</i>
            <span>
              <b>{result.label}</b>
              <small>{result.code}</small>
            </span>
            <ChevronRight />
          </Button>
        ))}
        {!search.loading && results.length === 0 && (
          <div className="ma-search-state">
            {search.error ?? quoteError ?? "没有找到相关标的，试试名称或代码"}
          </div>
        )}
        {quoteError !== null && results.length > 0 && (
          <div className="ma-search-state error">QUOTE · {quoteError}</div>
        )}
        <footer>{!macro && "证券 · 行业 · "}国家 · 指标 · 历史事件</footer>
      </div>
    </div>
  );
}
