import { describe, expect, it } from "vitest";
import { stripDecorations } from "@/services/desktop/sync";

describe("desktop sync records", () => {
  it("keeps a character's likes and dislikes", () => {
    const character = { name: "Fixture", likes: ["Tea"], dislikes: [], _category: "characters" };
    expect(stripDecorations(character)).toEqual({ name: "Fixture", likes: ["Tea"], dislikes: [], loreCategory: "characters" });
  });

  it("drops reaction counts and viewer state", () => {
    const picture = { title: "Picture", views: 9, likes: 4, dislikes: 1, viewerReaction: "like" };
    expect(stripDecorations(picture)).toEqual({ title: "Picture" });
  });
});
