import { Textarea, ChoiceSelect, Button } from "@folio/react";
import { BookMarked, Trash2 } from "lucide-react";
import { findGlossaryMatches } from "../project/glossary";
import type { MangaGlossaryEntry, TextRegion } from "../project/model";
import { needsReview, percent } from "./mangaPresentation";
import { manga } from "../project/store";

export function RegionInspector({
  region,
  glossary,
  onAddTerm,
}: {
  region: TextRegion;
  glossary: ReadonlyArray<MangaGlossaryEntry>;
  onAddTerm: () => void;
}) {
  const matches = findGlossaryMatches(region.sourceText, glossary);
  return (
    <div className="manga-inspector-fields">
      <label>
        <span>译文</span>
        <Textarea
          aria-label="译文"
          value={region.translatedText}
          onChange={(event) => manga.patchRegion(region.id, { translatedText: event.target.value })}
          rows={2}
        />
      </label>
      <label>
        <span>识别出的原文</span>
        <Textarea
          aria-label="识别出的原文"
          value={region.sourceText}
          onChange={(event) => manga.patchRegion(region.id, { sourceText: event.target.value })}
          rows={2}
        />
      </label>
      {needsReview(region) && region.confidence > 0 && (
        <p className="manga-config-warning">
          识别把握 {percent(region.confidence)}，请对照原图核对
        </p>
      )}
      {matches.length > 0 && (
        <p className="manga-glossary-hit">
          已用术语：{matches.map((entry) => `${entry.source} → ${entry.target}`).join("、")}
        </p>
      )}
      <div className="manga-inspector-actions">
        <ChoiceSelect
          label="文字方向"
          value={region.writingMode}
          onValueChange={(next) => manga.patchRegion(region.id, { writingMode: next })}
          options={[
            { value: "horizontal-tb", label: "横排" },
            { value: "vertical-rl", label: "竖排" },
          ]}
        />
        <Button type="button" variant="ghost" iconOnly aria-label="加入术语表" onClick={onAddTerm}>
          <BookMarked className="size-4" />
        </Button>
        <Button
          type="button"
          variant="ghost"
          iconOnly
          aria-label="删除此区域"
          onClick={() => manga.removeRegion(region.id)}
        >
          <Trash2 className="size-4" />
        </Button>
      </div>
    </div>
  );
}
