import { render, screen } from "@testing-library/react";
import { MemoryRouter, Route, Routes, useLocation } from "react-router-dom";
import { describe, expect, it } from "vitest";
import { AtlasRedirect } from "@/components/AtlasRedirect";
import { atlasLink, atlasLinkSite } from "@/lib/atlasLink";

function Address() {
  const { pathname, search } = useLocation();
  return <p>{pathname + search}</p>;
}

describe("atlas links", () => {
  it("sends the old address to the atlas and keeps the location", () => {
    render(
      <MemoryRouter initialEntries={["/map?site=iron"]}>
        <Routes>
          <Route path="/map" element={<AtlasRedirect />} />
          <Route path="/maps" element={<Address />} />
        </Routes>
      </MemoryRouter>,
    );
    expect(screen.getByText("/maps?site=iron")).toBeInTheDocument();
  });

  it("reads the location from old and new links", () => {
    expect(atlasLinkSite(atlasLink("lira"))).toBe("lira");
    expect(atlasLinkSite("/map?site=iron")).toBe("iron");
    expect(atlasLinkSite("/lore/places/place-001")).toBe("");
  });
});
