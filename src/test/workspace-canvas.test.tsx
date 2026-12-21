import { fireEvent, render, screen } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import { describe, expect, it } from "vitest";
import { detectDriveProvider, detectLinkKind, safeExternalHref, toDriveEmbedUrl } from "@/features/workspace/canvas/externalDrive";
import { mergeWorkspaceData } from "@/features/workspace/merge";
import { Diagrams, makeStarterDiagram } from "@/features/workspace/Diagrams";
import { resourceKey, resourceUrl, type CatalogItem, type Data } from "@/features/workspace/types";

describe("External Drive link helpers", () => {
  it("detects cloud providers and kinds accurately", () => {
    expect(detectDriveProvider("https://drive.google.com/drive/folders/123")).toBe("google-drive");
    expect(detectDriveProvider("https://docs.google.com/document/d/abc")).toBe("google-drive");
    expect(detectDriveProvider("https://1drv.ms/u/s!xyz")).toBe("onedrive");
    expect(detectDriveProvider("https://morneven.sharepoint.com/sites/studio")).toBe("onedrive");
    expect(detectDriveProvider("https://www.dropbox.com/sh/123/abc")).toBe("dropbox");
    expect(detectDriveProvider("https://mega.nz/folder/abc#key")).toBe("mega");
    expect(detectDriveProvider("https://cloud.example.com/remote.php/dav/files/a")).toBe("webdav");
    expect(detectLinkKind("https://drive.google.com/drive/folders/123")).toBe("folder");
    expect(detectLinkKind("https://example.com/shot.mp4")).toBe("video");
  });

  it("rejects unsafe protocols and builds Google Drive embed preview URLs", () => {
    expect(safeExternalHref("javascript:alert(1)")).toBeNull();
    expect(safeExternalHref("https://drive.google.com/file/d/abc123/view")).toBe("https://drive.google.com/file/d/abc123/view");
    expect(toDriveEmbedUrl("https://drive.google.com/file/d/abc123/view")).toBe("https://drive.google.com/file/d/abc123/preview");
  });
});

describe("Entity-level 3-way workspace merge", () => {
  const baseData: Data = {
    schemaVersion: 1,
    tasks: [],
    databases: [],
    pages: [],
    reports: [],
    diagrams: [
      {
        id: "d1",
        title: "Flow",
        kind: "flow",
        nodes: [
          { id: "n1", label: "Node 1", x: 0, y: 0, shape: "start" },
          { id: "n2", label: "Node 2", x: 200, y: 0, shape: "step" },
        ],
        edges: [],
      },
    ],
  };

  it("merges non-conflicting concurrent edits to separate nodes cleanly", () => {
    const local = structuredClone(baseData);
    const remote = structuredClone(baseData);
    if (local.diagrams[0].kind === "flow") local.diagrams[0].nodes[0].label = "Local Rename";
    if (remote.diagrams[0].kind === "flow") remote.diagrams[0].nodes[1].label = "Remote Rename";

    const { merged, conflicts } = mergeWorkspaceData(baseData, local, remote);
    expect(conflicts).toHaveLength(0);
    if (merged.diagrams[0].kind === "flow") {
      expect(merged.diagrams[0].nodes.find((n) => n.id === "n1")?.label).toBe("Local Rename");
      expect(merged.diagrams[0].nodes.find((n) => n.id === "n2")?.label).toBe("Remote Rename");
    }
  });

  it("reports a conflict when both sides modify the same node", () => {
    const local = structuredClone(baseData);
    const remote = structuredClone(baseData);
    if (local.diagrams[0].kind === "flow") local.diagrams[0].nodes[0].label = "Local Title";
    if (remote.diagrams[0].kind === "flow") remote.diagrams[0].nodes[0].label = "Remote Title";

    const { merged, conflicts } = mergeWorkspaceData(baseData, local, remote);
    expect(conflicts).toEqual(["diagram.d1.node:n1"]);
    if (merged.diagrams[0].kind === "flow") {
      expect(merged.diagrams[0].nodes.find((n) => n.id === "n1")?.label).toBe("Local Title");
    }
  });
});

describe("Resource keys and URLs for page/report resources", () => {
  it("formats page and report resource URLs", () => {
    expect(resourceKey({ kind: "page", projectId: "gemora", recordId: "p1" })).toBe("page:gemora::p1");
    expect(resourceUrl({ kind: "page", projectId: "gemora", recordId: "p1" })).toBe("/projects/gemora/workspace?view=pages&page=p1");
    expect(resourceUrl({ kind: "report", projectId: "gemora", recordId: "r1" })).toBe("/projects/gemora/workspace?view=reports&report=r1");
  });
});

describe("Unified Canvas Studio rendering", () => {
  const catalog: CatalogItem[] = [
    {
      reference: { kind: "content", category: "characters", id: "aria" },
      title: "Aria Vanguard",
      group: "Lore",
      category: "characters",
      summary: "Lead pilot of the dawn fleet",
    },
    {
      reference: { kind: "page", projectId: "gemora", recordId: "p1" },
      title: "Production Brief",
      group: "Pages",
      category: "page",
      summary: "Core goals and schedule",
    },
  ];

  it("renders all 4 diagram kinds and opens the inspector on click", async () => {
    const star = makeStarterDiagram("star");
    const conn = makeStarterDiagram("connections");
    const flow = makeStarterDiagram("flow");
    const board = makeStarterDiagram("board");
    const data: Data = {
      schemaVersion: 1,
      tasks: [],
      databases: [],
      pages: [{ id: "p1", title: "Production Brief", layout: { schemaVersion: 1, sections: [] } }],
      reports: [],
      diagrams: [star, conn, flow, board],
    };

    const { rerender } = render(
      <MemoryRouter>
        <Diagrams data={data} catalog={catalog} activeId={star.id} onChange={() => undefined} hideChrome />
      </MemoryRouter>,
    );
    expect(await screen.findByText("Active Stage")).toBeInTheDocument();
    expect(screen.getByText("SQ01 Opening")).toBeInTheDocument();

    // Open inspector by clicking sequence
    fireEvent.click(screen.getByText("SQ01 Opening"));
    expect(await screen.findByLabelText("Detail inspector")).toBeInTheDocument();

    // Switch to Obsidian Graph
    rerender(
      <MemoryRouter>
        <Diagrams data={data} catalog={catalog} activeId={conn.id} onChange={() => undefined} hideChrome />
      </MemoryRouter>,
    );
    expect(await screen.findByLabelText("Obsidian connection graph")).toBeInTheDocument();
    expect(screen.getByText("Aria Vanguard")).toBeInTheDocument();

    // Switch to Flowchart
    rerender(
      <MemoryRouter>
        <Diagrams data={data} catalog={catalog} activeId={flow.id} onChange={() => undefined} hideChrome />
      </MemoryRouter>,
    );
    expect(await screen.findByText("Production Step")).toBeInTheDocument();

    // Switch to Spatial Board
    rerender(
      <MemoryRouter>
        <Diagrams data={data} catalog={catalog} activeId={board.id} onChange={() => undefined} hideChrome />
      </MemoryRouter>,
    );
    expect(await screen.findByText("Core Concept Group")).toBeInTheDocument();
    expect(screen.getByText("World Premise")).toBeInTheDocument();
  });
});
