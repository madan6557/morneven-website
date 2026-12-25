import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { render, screen, waitFor } from "@testing-library/react";
import { MemoryRouter, Route, Routes } from "react-router-dom";
import { StrictMode } from "react";
import { AuthProvider, useAuth } from "@/contexts/AuthContext";
import { openWard } from "@/lib/ward";
import WardReturn from "@/pages/WardReturn";

const tokens = {
  token: "website-token",
  refreshToken: "website-refresh",
  user: { id: "u1", email: "dev@example.com", username: "dev", role: "personel", level: 1, track: "executive" },
};
let opened: URL[] = [];
let answer: () => Response;
const requests: { path: string; body: { code?: string; verifier?: string } }[] = [];

beforeEach(() => {
  localStorage.clear();
  sessionStorage.clear();
  opened = [];
  requests.length = 0;
  answer = () => Response.json({ data: tokens });
  vi.stubGlobal("location", { ...window.location, assign: (url: string) => opened.push(new URL(url)), hash: "" });
  vi.stubGlobal("fetch", vi.fn(async (input: string, init?: RequestInit) => {
    if (input !== "https://ward.morneven.com/api/sso/website") return Response.json({ data: {} });
    requests.push({ path: input, body: JSON.parse(String(init?.body)) });
    return answer();
  }));
});
afterEach(() => vi.unstubAllGlobals());

const Home = () => <p>home of {useAuth().username}</p>;
const comeBack = (hash: string) => {
  window.location.hash = hash;
  return render(
    <StrictMode>
      <AuthProvider>
        <MemoryRouter initialEntries={["/auth/ward"]}>
          <Routes>
            <Route path="/auth/ward" element={<WardReturn />} />
            <Route path="/lore" element={<Home />} />
          </Routes>
        </MemoryRouter>
      </AuthProvider>
    </StrictMode>,
  );
};

it("signs in with the code from WARD and opens the page the person wanted", async () => {
  await openWard("/lore", "signup");
  const query = opened[0].searchParams;
  expect(opened[0].origin + opened[0].pathname).toBe("https://ward.morneven.com/infra-access");
  expect(query.get("audience")).toBe("website");
  expect(query.get("view")).toBe("signup");
  expect(query.get("challenge")).toMatch(/^[-_A-Za-z0-9]{43}$/);

  comeBack(`#code=the-code&state=${query.get("state")}`);
  expect(await screen.findByText("home of dev")).toBeInTheDocument();
  expect(localStorage.getItem("morneven_api_token")).toBe("website-token");
  expect(requests).toHaveLength(1);
  const { code, verifier } = requests[0].body;
  expect(code).toBe("the-code");
  const digest = new Uint8Array(await crypto.subtle.digest("SHA-256", new TextEncoder().encode(verifier)));
  const challenge = atob(query.get("challenge")!.replace(/-/g, "+").replace(/_/g, "/"));
  expect(challenge).toBe(String.fromCharCode(...digest));
});

it("refuses an answer that this tab did not ask for", async () => {
  await openWard();
  comeBack("#code=the-code&state=someone-else");
  expect(await screen.findByText(/has expired/)).toBeInTheDocument();
  expect(requests).toHaveLength(0);
});

it("asks WARD again once when its session has just ended", async () => {
  answer = () => Response.json({ error: "Sign in required" }, { status: 401 });
  await openWard("/lore");
  const first = comeBack(`#code=a&state=${opened[0].searchParams.get("state")}`);
  await waitFor(() => expect(opened).toHaveLength(2));
  first.unmount();
  comeBack(`#code=b&state=${opened[1].searchParams.get("state")}`);
  expect(await screen.findByText("Sign in required")).toBeInTheDocument();
  expect(opened).toHaveLength(2);
});
