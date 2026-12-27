import { describe, expect, it } from "vitest";
import { render, screen } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import {
  EMPTY_ATLAS_CONTEXT,
  emptyRegionDossier,
  normalizeAtlasContext,
} from "@/pages/atlas/model";
import { RegionLinkBadges } from "@/components/RegionMiniAtlas";

describe("atlas context normalization", () => {
  it("falls back to EMPTY_ATLAS_CONTEXT for invalid payloads", () => {
    expect(normalizeAtlasContext(null)).toBe(EMPTY_ATLAS_CONTEXT);
    expect(normalizeAtlasContext([])).toBe(EMPTY_ATLAS_CONTEXT);
    expect(normalizeAtlasContext("bad")).toBe(EMPTY_ATLAS_CONTEXT);
  });

  it("normalizes both unwrapped and data-enveloped payloads", () => {
    const sample = {
      regions: {
        lira: {
          ...emptyRegionDossier(),
          place: { id: "place-008", name: "Lirang Isle", kind: "place", url: "/lore/places/place-008" },
        },
      },
      markers: [
        {
          id: "mk-1",
          name: "Lirang HQ Beacon",
          status: "safe" as const,
          x: 114.83,
          y: -3.44,
          description: "HQ transponder",
          loreLink: "/maps?site=lira",
        },
      ],
      sync: {
        lastSyncAt: "2026-01-01T00:00:00.000Z",
        lastTick: 100,
        lastError: null,
        syncedNewsCount: 2,
        syncedEventsCount: 1,
        pulseConfigured: true,
        adminWriteEnabled: false,
      },
    };

    const direct = normalizeAtlasContext(sample);
    const wrapped = normalizeAtlasContext({ data: sample });

    expect(direct.regions.lira.place?.id).toBe("place-008");
    expect(direct.markers).toHaveLength(1);
    expect(wrapped.regions.lira.place?.name).toBe("Lirang Isle");
    expect(wrapped.sync?.syncedNewsCount).toBe(2);
  });

  it("creates independent empty dossiers", () => {
    const a = emptyRegionDossier();
    const b = emptyRegionDossier();
    a.projects.push({ id: "proj-1", name: "Test", kind: "project", url: "/projects/proj-1" });
    expect(b.projects).toHaveLength(0);
    expect(b.place).toBeNull();
  });
});

describe("RegionLinkBadges", () => {
  it("deduplicates region links and renders compact label", () => {
    render(
      <MemoryRouter>
        <RegionLinkBadges regionId="lira" regionIds={["lira", "iron"]} compactId="central" />
      </MemoryRouter>,
    );

    expect(screen.getByText("Charter Settlements")).toBeInTheDocument();
    const links = screen.getAllByRole("link");
    expect(links).toHaveLength(2);
    expect(links[0]).toHaveAttribute("href", "/maps?site=lira");
    expect(links[1]).toHaveAttribute("href", "/maps?site=iron");
  });

  it("renders nothing when empty", () => {
    const { container } = render(
      <MemoryRouter>
        <RegionLinkBadges regionId="" regionIds={[]} />
      </MemoryRouter>,
    );
    expect(container.firstChild).toBeNull();
  });
});
