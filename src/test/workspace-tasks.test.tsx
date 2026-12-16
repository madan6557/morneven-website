import { fireEvent, render, screen, within } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { Tasks } from "@/features/workspace/Tasks";
import type { WorkItem } from "@/features/workspace/types";

const item: WorkItem = {
  id: "first", title: "First draft", kind: "task", parentId: null, status: "todo", priority: "normal",
  assignee: "Alex", start: "", due: "", blockers: "", notes: "", dependsOn: [], completedOn: "",
};

describe("workspace tasks", () => {
  it("shows essential fields first and retains optional edits after collapsing details", () => {
    const change = vi.fn();
    render(<Tasks items={[item]} people={["Alex"]} onChange={change} />);
    fireEvent.click(screen.getByRole("button", { name: "New task" }));
    const dialog = within(screen.getByRole("dialog"));
    expect(dialog.getByLabelText("Notes")).not.toBeVisible();
    fireEvent.change(dialog.getByLabelText("Title"), { target: { value: "Review" } });
    fireEvent.change(dialog.getByLabelText("Status"), { target: { value: "blocked" } });
    expect(dialog.getByLabelText("Blockers")).toBeVisible();
    fireEvent.click(dialog.getByText("More details"));
    fireEvent.change(dialog.getByLabelText("Notes"), { target: { value: "Check color" } });
    fireEvent.click(dialog.getByRole("checkbox", { name: "First draft" }));
    fireEvent.click(dialog.getByText("More details"));
    fireEvent.click(dialog.getByRole("button", { name: "Add task" }));
    expect(change).toHaveBeenCalledWith([item, expect.objectContaining({
      title: "Review", status: "blocked", notes: "Check color", dependsOn: ["first"],
    })]);
  });

  it("keeps filters across views, offers a reset and hides unused board columns", () => {
    render(<Tasks items={[item]} people={[]} />);
    expect(screen.queryByRole("button", { name: "New task" })).not.toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Filters" }));
    fireEvent.change(screen.getByRole("searchbox"), { target: { value: "missing" } });
    fireEvent.click(screen.getByRole("button", { name: /Filters/ }));
    fireEvent.click(screen.getByRole("button", { name: "Board" }));
    expect(screen.getByText("No matching tasks.")).toBeVisible();
    fireEvent.click(screen.getByRole("button", { name: "Clear filters" }));
    expect(screen.getAllByRole("heading")).toHaveLength(1);
    expect(screen.getByText("First draft")).toBeVisible();
  });
});
