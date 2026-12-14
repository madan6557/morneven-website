import { describe, expect, it } from "vitest";
import { canAccessBotManager, canAccessOwnedBotManager } from "@/lib/pl";

describe("owned bot manager access", () => {
  it("starts at PL3 for active member accounts", () => {
    expect(canAccessOwnedBotManager(1, "personel")).toBe(false);
    expect(canAccessOwnedBotManager(2, "personel")).toBe(false);
    expect(canAccessOwnedBotManager(3, "personel")).toBe(true);
    expect(canAccessOwnedBotManager(7, "author")).toBe(true);
    expect(canAccessOwnedBotManager(3, "guest")).toBe(false);
  });
});

describe("bot manager access", () => {
  it("allows PL7 author and admin", () => {
    expect(canAccessBotManager(7, "author")).toBe(true);
    expect(canAccessBotManager(7, "admin")).toBe(true);
  });

  it("blocks security, guest, and lower clearance users", () => {
    expect(canAccessBotManager(7, "security")).toBe(false);
    expect(canAccessBotManager(0, "guest")).toBe(false);
    expect(canAccessBotManager(6, "author")).toBe(false);
  });
});
