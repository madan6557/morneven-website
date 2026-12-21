import type { Data, Diagram } from "./types";

const eq = (a: unknown, b: unknown) => JSON.stringify(a) === JSON.stringify(b);

function mergeById<T extends { id: string }>(
  baseList: T[],
  localList: T[],
  remoteList: T[],
  conflicts: string[],
  label: string,
  mergeItem?: (base: T, local: T, remote: T) => T | null,
): T[] {
  const baseMap = new Map(baseList.map((item) => [item.id, item]));
  const localMap = new Map(localList.map((item) => [item.id, item]));
  const remoteMap = new Map(remoteList.map((item) => [item.id, item]));
  const order: string[] = [];
  for (const list of [remoteList, localList]) {
    for (const item of list) if (!order.includes(item.id)) order.push(item.id);
  }
  const result: T[] = [];
  for (const id of order) {
    const b = baseMap.get(id);
    const l = localMap.get(id);
    const r = remoteMap.get(id);
    if (!b) {
      if (l && r && !eq(l, r)) {
        conflicts.push(`${label}:${id}`);
        result.push(l);
      } else if (l) result.push(l);
      else if (r) result.push(r);
      continue;
    }
    const localChanged = !eq(b, l);
    const remoteChanged = !eq(b, r);
    if (!localChanged) {
      if (r) result.push(r);
      continue;
    }
    if (!remoteChanged) {
      if (l) result.push(l);
      continue;
    }
    if (eq(l, r)) {
      if (l) result.push(l);
      continue;
    }
    if (l && r && mergeItem) {
      const merged = mergeItem(b, l, r);
      if (merged) {
        result.push(merged);
        continue;
      }
    }
    conflicts.push(`${label}:${id}`);
    if (l) result.push(l);
    else if (r) result.push(r);
  }
  return result;
}

function mergeDiagram(base: Diagram, local: Diagram, remote: Diagram, conflicts: string[]): Diagram | null {
  if (base.kind !== local.kind || base.kind !== remote.kind) return null;
  if (base.kind === "flow" && local.kind === "flow" && remote.kind === "flow") {
    return {
      ...remote,
      title: !eq(base.title, local.title) ? local.title : remote.title,
      nodes: mergeById(base.nodes, local.nodes, remote.nodes, conflicts, `diagram.${base.id}.node`),
      edges: mergeById(base.edges, local.edges, remote.edges, conflicts, `diagram.${base.id}.edge`),
    };
  }
  if (base.kind === "board" && local.kind === "board" && remote.kind === "board") {
    return {
      ...remote,
      title: !eq(base.title, local.title) ? local.title : remote.title,
      nodes: mergeById(base.nodes, local.nodes, remote.nodes, conflicts, `board.${base.id}.node`),
      edges: mergeById(base.edges, local.edges, remote.edges, conflicts, `board.${base.id}.edge`),
      frames: mergeById(base.frames, local.frames, remote.frames, conflicts, `board.${base.id}.frame`),
    };
  }
  if (base.kind === "star" && local.kind === "star" && remote.kind === "star") {
    return {
      ...remote,
      title: !eq(base.title, local.title) ? local.title : remote.title,
      stages: mergeById(base.stages, local.stages, remote.stages, conflicts, `star.${base.id}.stage`),
      sequences: mergeById(base.sequences, local.sequences, remote.sequences, conflicts, `star.${base.id}.seq`, (bs, ls, rs) => ({
        ...rs,
        name: !eq(bs.name, ls.name) ? ls.name : rs.name,
        summary: !eq(bs.summary, ls.summary) ? ls.summary : rs.summary,
        links: !eq(bs.links, ls.links) ? ls.links : rs.links,
        resource: !eq(bs.resource, ls.resource) ? ls.resource : rs.resource,
        shots: mergeById(bs.shots, ls.shots, rs.shots, conflicts, `star.${base.id}.${bs.id}.shot`),
      })),
    };
  }
  if (base.kind === "connections" && local.kind === "connections" && remote.kind === "connections") {
    return {
      ...remote,
      title: !eq(base.title, local.title) ? local.title : remote.title,
      pinned: { ...(remote.pinned ?? {}), ...(local.pinned ?? {}) },
      customEdges: mergeById(base.customEdges ?? [], local.customEdges ?? [], remote.customEdges ?? [], conflicts, `conn.${base.id}.edge`),
      hiddenGroups: !eq(base.hiddenGroups, local.hiddenGroups) ? local.hiddenGroups : remote.hiddenGroups,
    };
  }
  return null;
}

export function mergeWorkspaceData(base: Data, local: Data, remote: Data): { merged: Data; conflicts: string[] } {
  const conflicts: string[] = [];
  const merged: Data = {
    schemaVersion: 1,
    tasks: mergeById(base.tasks, local.tasks, remote.tasks, conflicts, "task"),
    pages: mergeById(base.pages, local.pages, remote.pages, conflicts, "page"),
    databases: mergeById(base.databases, local.databases, remote.databases, conflicts, "database", (bd, ld, rd) => ({
      ...rd,
      title: !eq(bd.title, ld.title) ? ld.title : rd.title,
      fields: !eq(bd.fields, ld.fields) ? ld.fields : rd.fields,
      views: !eq(bd.views, ld.views) ? ld.views : rd.views,
      records: mergeById(bd.records, ld.records, rd.records, conflicts, `db.${bd.id}.record`),
    })),
    reports: mergeById(base.reports, local.reports, remote.reports, conflicts, "report"),
    diagrams: mergeById(base.diagrams, local.diagrams, remote.diagrams, conflicts, "diagram", (bd, ld, rd) =>
      mergeDiagram(bd, ld, rd, conflicts)),
  };
  return { merged, conflicts };
}
