import { describe, expect, it } from "vitest";
import { newNote } from "@folio/knowledge-core/model";
import { searchKnowledge } from "@folio/knowledge-core/retrieval";

describe("knowledge retrieval", () => {
  it("ranks titles over recent body hits and normalizes Unicode", () => {
    const titled = { ...newNote("ＡＩ"), updatedAt: 1 };
    const recent = { ...newNote("Recent"), body: "ai", updatedAt: 2 };
    expect(searchKnowledge([recent, titled], "AI").hits.map((hit) => hit.note.id)).toEqual([
      titled.id,
      recent.id,
    ]);
    expect(searchKnowledge([recent, titled], "AI", { limit: 1 }).nextOffset).toBe(1);
    expect(searchKnowledge([recent, titled], "AI", { limit: 1, offset: 1 }).hits[0]?.note.id).toBe(
      recent.id,
    );
  });
});
