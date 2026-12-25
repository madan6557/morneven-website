import { describe, expect, it } from "vitest";
import atlasFile from "../../../public/gemora/atlas.json";
import landFile from "../../../public/gemora/land.json";
import {
  boundsOf,
  contains,
  formatCoordinates,
  formatPath,
  isLake,
  orient,
  parseCoordinates,
  parsePath,
  pullVertex,
  signedArea,
  simplify,
  translate,
} from "./geometry";
import type { Ring } from "./geometry";
import { applyEdits, countEdits, findEdits, noEdits, surveyMap } from "./mapData";
import type { Atlas } from "./model";

const survey = surveyMap(atlasFile as unknown as Atlas, landFile);
const square: Ring = [[0, 0], [100, 0], [100, 100], [0, 100]];
const lake: Ring = [[40, 40], [60, 40], [60, 60], [40, 60]];

describe("outlines", () => {
  it("reads and writes every surveyed coast without changing it", () => {
    for (const { d } of [...survey.land, ...survey.lost, ...survey.bank]) expect(formatPath(parsePath(d))).toBe(d);
  });

  it("knows lakes from land and winds them in opposite directions", () => {
    expect([isLake([square, lake], 0), isLake([square, lake], 1)]).toEqual([false, true]);
    expect([contains([square, lake], [50, 50]), contains([square, lake], [10, 10])]).toEqual([false, true]);
    for (const rings of [[square, lake], [[...square].reverse(), lake]]) {
      const [land, hole] = orient(rings).map(signedArea);
      expect(Math.sign(land)).toBe(1);
      expect(Math.sign(hole)).toBe(-1);
    }
  });

  it("stops at the map edge without bending the coast", () => {
    const moved = translate([square], -500, 1e9);
    expect(boundsOf(moved)).toEqual([0, 179900, 100, 180000]);
  });

  it("pulls only the coast near a dragged point", () => {
    const pulled = pullVertex(square, 0, 10, 0, 120);
    expect(pulled[0]).toEqual([10, 0]);
    expect(pulled[1][0]).toBeGreaterThan(100);
    expect(pulled[1][0]).toBeLessThan(110);
    expect(pulled[2]).toEqual([100, 100]);
    expect(pullVertex(square, 0, 10, 0, 0).slice(1)).toEqual(square.slice(1));
  });

  it("simplifies within its tolerance and never below a triangle", () => {
    const wavy: Ring = Array.from({ length: 200 }, (_, i) => {
      const a = (i / 200) * Math.PI * 2;
      return [1000 + Math.cos(a) * 500, 1000 + Math.sin(a) * 500];
    });
    const plain = simplify(wavy, 5);
    expect(plain.length).toBeLessThan(40);
    expect(Math.abs(signedArea(plain) / signedArea(wavy) - 1)).toBeLessThan(0.03);
    expect(simplify(wavy, 1e6).length).toBeGreaterThanOrEqual(3);
  });

  it("round-trips typed coordinates and reads GeoJSON", () => {
    const rings = parsePath(survey.bank[0].d);
    expect(formatPath(parseCoordinates(formatCoordinates(rings)))).toBe(survey.bank[0].d);
    const geo = { type: "Feature", geometry: { type: "Polygon", coordinates: [[[0, 0], [10, 0], [10, 10]]] } };
    expect(parseCoordinates(JSON.stringify(geo))).toEqual([[[180000, 90000], [190000, 90000], [190000, 80000]]]);
    for (const bad of ["", "1, 2\n3, 4", "1, 2\n3\n4, 5", "181, 0\n0, 0\n1, 1", "{oops"])
      expect(() => parseCoordinates(bad)).toThrow();
  });
});

describe("published edits", () => {
  it("gives every surveyed item its own stable ID", () => {
    for (const items of Object.values(survey))
      expect(new Set(items.map((item: { id: string }) => item.id)).size).toBe(items.length);
  });

  it("rebuilds the edited map from the difference alone", () => {
    const [first, second, ...rest] = survey.land;
    const edited = {
      ...survey,
      land: [{ ...first, name: "North" }, ...rest, { id: "land-new", d: "M0,0 10,0 10,10Z" }],
      sites: survey.sites.filter((s) => s.id !== "iron"),
      routes: survey.routes.filter((r) => r.a !== "iron" && r.b !== "iron"),
    };
    const edits = findEdits(survey, edited);
    expect(edits.land.set.map((p) => p.id)).toEqual([first.id, "land-new"]);
    expect(edits.land.del).toEqual([second.id]);
    expect(applyEdits(survey, JSON.parse(JSON.stringify(edits)))).toEqual(edited);
    expect(countEdits(findEdits(survey, applyEdits(survey, noEdits())))).toBe(0);
  });

  it("drops routes that lost an end and never empties the map", () => {
    const edits = noEdits();
    edits.sites.del = ["lira"];
    const map = applyEdits(survey, edits);
    expect(map.routes.some((r) => r.a === "lira" || r.b === "lira")).toBe(false);
    edits.sites.del = survey.sites.map((s) => s.id);
    expect(applyEdits(survey, edits).sites).toBe(survey.sites);
  });
});
