import { fireEvent, render, screen } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import { useState } from "react";
import { describe, expect, it } from "vitest";
import { LayoutEditor } from "@/features/workspace/LayoutEditor";
import type { Layout } from "@/features/workspace/types";

const initial: Layout = { schemaVersion: 1, sections: [
  { id: "section", columns: 3, blocks: [
    { id: "a", type: "text", title: "First", body: "A", wide: false },
    { id: "b", type: "text", title: "Second", body: "B", wide: false },
  ] },
] };

function EditorFixture() {
  const [document, setDocument] = useState(initial);
  return <MemoryRouter><LayoutEditor document={document} onChange={setDocument} /></MemoryRouter>;
}

describe("layout preview", () => {
  it("reorders blocks by keyboard-accessible controls and renders the saved reading order", () => {
    render(<EditorFixture />);
    fireEvent.click(screen.getAllByRole("button", { name: "Move block up" })[1]);
    fireEvent.click(screen.getByRole("button", { name: "Preview" }));
    expect(screen.getAllByRole("heading").map((heading) => heading.textContent)).toEqual(["Second", "First"]);
    expect(screen.getByTestId("page-layout").querySelector("section")).toHaveAttribute("data-columns", "3");
  });
});
