import { fireEvent, render, screen } from "@testing-library/react";
import { expect, it, vi } from "vitest";
import { NamedSkillIcon, SkillIconOptions } from "@/components/SkillIconLibrary";

it("displays stored icon names and falls back for an unknown icon", () => {
  const { container, rerender } = render(<NamedSkillIcon name="Anchor" />);
  expect(container.querySelector("svg.lucide-anchor")).toBeTruthy();
  rerender(<NamedSkillIcon name="no-such-skill-icon" />);
  expect(container.querySelector("svg.lucide-zap")).toBeTruthy();
});

it("keeps named icons searchable and selectable in the deferred picker", () => {
  const onPick = vi.fn();
  render(<SkillIconOptions query="ANChor" onPick={onPick} />);
  fireEvent.click(screen.getByRole("button", { name: /^Anchor$/ }));
  expect(onPick).toHaveBeenCalledWith("Anchor");
});
