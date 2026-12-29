import { useState } from "react";
import { marketInstrumentName, type QuoteSnapshot } from "@folio/market-data";
import { Button, IconButton, SearchChoices, SearchPopover } from "@folio/react";
import { ChartNoAxesCombined, Plus, X } from "lucide-react";

export function ComparePicker({
  quotes,
  current,
  other,
  onChange,
}: {
  quotes: readonly QuoteSnapshot[];
  current: QuoteSnapshot;
  other: QuoteSnapshot | undefined;
  onChange: (id: string) => void;
}) {
  const [query, setQuery] = useState("");
  const search = query.toLowerCase().trim();
  const matches = quotes
    .filter((q) => q !== current)
    .map(({ instrument }) => ({
      id: instrument.id,
      name: marketInstrumentName(instrument),
      symbol: instrument.symbol,
      market: instrument.market,
    }))
    .filter((item) => (item.name + item.symbol + item.market).toLowerCase().includes(search));
  return (
    <div className="ma-compare-picker">
      <SearchPopover
        label="选择对比标的"
        trigger={
          <Button
            size="sm"
            variant="ghost"
            aria-label="添加对比"
            title="添加对比"
            onClick={() => setQuery("")}
          >
            {other ? <ChartNoAxesCombined size={15} /> : <Plus size={15} />}
            <span>{other ? marketInstrumentName(other.instrument) : "对比"}</span>
          </Button>
        }
      >
        {(close) => (
          <SearchChoices
            label="查找对比标的"
            listLabel="对比标的"
            placeholder="输入名称或代码"
            items={matches}
            itemLabel={(item) => item.name}
            value={query}
            onValueChange={setQuery}
            autoHighlight
            clearable
            beforeList={
              !matches.length && (
                <p role="status" className="ma-caption">
                  当前市场没有匹配的标的
                </p>
              )
            }
            onChoose={(item) => {
              onChange(item.id);
              close();
            }}
          >
            {(item) => (
              <>
                <span>{item.name}</span>
                <small>
                  {item.market} · {item.symbol}
                </small>
              </>
            )}
          </SearchChoices>
        )}
      </SearchPopover>
      {other && (
        <IconButton size="sm" label="移除对比" title="移除对比" onClick={() => onChange("")}>
          <X size={14} />
        </IconButton>
      )}
    </div>
  );
}
