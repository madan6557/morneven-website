import { beforeEach, expect, it, vi } from "vitest";
import { apiRequest } from "@/services/restClient";
import { saveMapMarkers, setMapImageRemote } from "./mapApi";

vi.mock("@/services/restClient", () => ({ apiRequest: vi.fn() }));
beforeEach(() => vi.mocked(apiRequest).mockReset().mockResolvedValue([]));

// The backend rejects a bare list and ignores an address under another name.
it("sends markers and the background image in the shape the backend reads", async () => {
  const marker = { id: "mk-1", name: "Gate", status: "safe" as const, x: 0.5, y: 0.5, description: "" };
  await saveMapMarkers([marker]);
  expect(apiRequest).toHaveBeenLastCalledWith("/map/markers", { method: "PUT", body: { markers: [marker] } });
  await setMapImageRemote("/files/map.png");
  expect(apiRequest).toHaveBeenLastCalledWith("/map/image", { method: "PUT", body: { imageUrl: "/files/map.png" } });
});
