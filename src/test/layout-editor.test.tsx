import { fireEvent, render, screen, waitFor } from "@testing-library/react";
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

function EditorFixture({ layout = initial }: { layout?: Layout }) {
  const [document, setDocument] = useState(layout);
  return <MemoryRouter><LayoutEditor document={document} onChange={setDocument} /></MemoryRouter>;
}

describe("layout preview", () => {
  it("reorders blocks by keyboard-accessible controls and renders the saved reading order", () => {
    render(<EditorFixture />);
    fireEvent.click(screen.getByRole("button", { name: "Block actions for Second" }));
    fireEvent.click(screen.getByRole("button", { name: "Move block up" }));
    fireEvent.click(screen.getByRole("button", { name: "Preview" }));
    expect(screen.getAllByRole("heading").map((heading) => heading.textContent)).toEqual(["Second", "First"]);
    expect(screen.getByTestId("page-layout").querySelector("section")).toHaveAttribute("data-columns", "3");
  });

  it("starts an empty layout with a single block and keeps edits across preview modes", () => {
    render(<EditorFixture layout={{ schemaVersion: 1, sections: [] }} />);
    fireEvent.click(screen.getByRole("button", { name: "Add block" }));
    expect(screen.queryByRole("button", { name: "Metadata" })).not.toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Progress bar" }));
    fireEvent.change(screen.getByLabelText("Percentage"), { target: { value: "47" } });
    fireEvent.click(screen.getByRole("button", { name: "Preview" }));
    expect(screen.getByRole("progressbar")).toHaveAttribute("value", "47");
    fireEvent.click(screen.getByRole("button", { name: "Edit layout" }));
    expect(screen.getByLabelText("Percentage")).toHaveValue(47);
  });

  it("edits only the selected copy and keeps the original intact", async () => {
    render(<EditorFixture />);
    fireEvent.click(screen.getByRole("button", { name: "Block actions for First" }));
    fireEvent.click(screen.getByRole("button", { name: "Duplicate block" }));
    await waitFor(() => expect(screen.getByLabelText("Heading")).toHaveFocus());
    fireEvent.change(screen.getByLabelText("Heading"), { target: { value: "Copy" } });
    fireEvent.click(screen.getByRole("button", { name: "Preview" }));
    expect(screen.getAllByRole("heading").map((heading) => heading.textContent)).toEqual(["First", "Copy", "Second"]);
  });
});
