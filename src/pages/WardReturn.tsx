import { useEffect, useRef, useState } from "react";
import { useNavigate } from "react-router-dom";
import { Button } from "@/components/ui/button";
import { useAuth, type AuthResponse } from "@/contexts/AuthContext";
import { finishWard, openWard } from "@/lib/ward";

/** Where WARD sends people after they sign in. */
export default function WardReturn() {
  const { completeSignIn } = useAuth();
  const navigate = useNavigate();
  const [error, setError] = useState("");
  const started = useRef(false);

  useEffect(() => {
    // The code works once, and development mode runs effects twice.
    if (started.current) return;
    started.current = true;
    const { hash } = window.location;
    window.history.replaceState(window.history.state, "", "/auth/ward");
    finishWard<AuthResponse>(hash)
      .then((result) => {
        if (!result) return;
        completeSignIn(result.data);
        navigate(result.destination, { replace: true });
      })
      .catch((reason: unknown) => setError(reason instanceof Error ? reason.message : "Sign-in failed"));
  }, [completeSignIn, navigate]);

  return (
    <main className="min-h-screen flex flex-col items-center justify-center gap-4 bg-background p-4 text-center">
      <p role="status" className="text-sm text-muted-foreground">{error || "Signing you in…"}</p>
      {error && <Button type="button" onClick={() => void openWard()}>Sign in with WARD</Button>}
    </main>
  );
}

/** Older links, such as reset notifications, lead to the form in WARD. */
export function ConfirmResetInWard() {
  useEffect(() => void openWard("/home", "confirm"), []);
  return null;
}
