// WARD is the only place to sign in, register and reset a password. It sends
// people back to /auth/ward with a code that only this browser tab can use.
const WARD_URL = "https://ward.morneven.com";
const PENDING_KEY = "ward_sign_in";

export type WardView = "signup" | "request" | "confirm";

interface Pending {
  state: string;
  verifier: string;
  destination: string;
  retried: boolean;
}

const base64url = (bytes: Uint8Array) =>
  btoa(String.fromCharCode(...bytes)).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
const random = () => base64url(crypto.getRandomValues(new Uint8Array(32)));

export async function openWard(destination = "/home", view?: WardView, retried = false): Promise<void> {
  const state = random();
  const verifier = random();
  const digest = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(verifier));
  sessionStorage.setItem(PENDING_KEY, JSON.stringify({ state, verifier, destination, retried } satisfies Pending));
  const query = new URLSearchParams({ audience: "website", state, challenge: base64url(new Uint8Array(digest)) });
  if (view) query.set("view", view);
  window.location.assign(`${WARD_URL}/infra-access?${query}`);
}

/**
 * Exchanges the code in the address for this website's tokens. Returns null
 * when WARD has to ask for the password again and is opening for that.
 */
export async function finishWard<T>(hash: string): Promise<{ data: T; destination: string } | null> {
  const answer = new URLSearchParams(hash.replace(/^#/, ""));
  const pending = JSON.parse(sessionStorage.getItem(PENDING_KEY) ?? "null") as Pending | null;
  sessionStorage.removeItem(PENDING_KEY);
  const code = answer.get("code");
  if (!pending || !code || answer.get("state") !== pending.state) throw new Error("This sign-in has expired. Start again.");

  // Served by WARD on this domain.
  const response = await fetch("/infra-access/website", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ code, verifier: pending.verifier }),
    signal: AbortSignal.timeout(15_000),
  });
  const body = await response.json().catch(() => null);
  if (response.ok && body?.data) return { data: body.data, destination: pending.destination };
  // For example, the person signed out on the website moments ago.
  if (response.status === 401 && !pending.retried) {
    await openWard(pending.destination, undefined, true);
    return null;
  }
  throw new Error(body?.error ?? "Sign-in is temporarily unavailable. Try again shortly.");
}
