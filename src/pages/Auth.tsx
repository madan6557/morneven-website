import { useState, type FormEvent } from "react";
import { useLocation, useNavigate } from "react-router-dom";
import { motion } from "framer-motion";
import { Button } from "@/components/ui/button";
import { useAuth } from "@/contexts/AuthContext";
import { openWard } from "@/lib/ward";

/** WARD only returns to the live website, so local development signs in directly. */
function DevelopmentLogin({ destination }: { destination: string }) {
  const { login } = useAuth();
  const navigate = useNavigate();
  const [error, setError] = useState("");

  const submit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    try {
      await login(String(form.get("email")), String(form.get("password")));
      navigate(destination);
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : "Sign-in failed");
    }
  };

  const inputClass = "h-11 w-full rounded-sm border border-border bg-card px-3 text-base text-foreground";
  return (
    <form onSubmit={submit} className="space-y-3 border-t border-border pt-4">
      <p className="text-sm text-muted-foreground">Local development</p>
      <input name="email" aria-label="Email" placeholder="Email" autoComplete="username" required className={inputClass} />
      <input name="password" type="password" aria-label="Password" placeholder="Password" autoComplete="current-password" required className={inputClass} />
      {error && <p role="alert" className="text-xs text-destructive">{error}</p>}
      <Button type="submit" variant="outline" className="w-full">Sign in locally</Button>
    </form>
  );
}

export default function Auth() {
  const [error, setError] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const navigate = useNavigate();
  const topic = useLocation().state?.topic;
  const destination = ["/projects", "/lore", "/maps", "/gallery"].includes(topic) ? topic : "/home";
  const { guestLogin } = useAuth();

  const handleGuest = async () => {
    setError("");
    setSubmitting(true);
    try {
      await guestLogin();
      navigate(destination);
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : "Guest access failed");
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <main className="min-h-screen flex items-center justify-center bg-background p-4 relative overflow-hidden">
      <motion.div
        initial={{ opacity: 0, scale: 0.95 }}
        animate={{ opacity: 1, scale: 1 }}
        className="relative w-full max-w-sm space-y-6 z-10"
      >
        <div className="pointer-events-none absolute -top-4 left-1/2 -translate-x-1/2 w-[285%] mecha-line opacity-60" />
        <div className="pointer-events-none absolute -bottom-4 left-1/2 -translate-x-1/2 w-[285%] mecha-line opacity-60" />

        <div className="text-center space-y-1">
          <p className="font-display text-[10px] tracking-[0.3em] text-muted-foreground uppercase mb-2">Morneven Institute</p>
          <h1 className="font-display text-xl tracking-[0.15em] text-primary">Sign in</h1>
          <div className="mecha-line w-24 mx-auto" />
        </div>

        <p className="text-center text-sm text-muted-foreground">
          You sign in at WARD with your Morneven account and come back here.
        </p>

        <div className="space-y-3">
          <Button type="button" size="lg" className="w-full" onClick={() => void openWard(destination)} disabled={submitting}>
            Sign in with WARD
          </Button>
          <Button type="button" variant="outline" size="lg" className="w-full" onClick={handleGuest} disabled={submitting}>
            Continue as guest
          </Button>
          {error && <p role="alert" className="text-xs text-destructive">{error}</p>}
        </div>

        <div className="flex flex-wrap justify-center border-t border-border pt-2">
          <Button type="button" variant="link" onClick={() => void openWard(destination, "signup")}>Create account</Button>
          <Button type="button" variant="link" onClick={() => void openWard(destination, "request")}>Forgot password?</Button>
        </div>

        {import.meta.env.DEV && <DevelopmentLogin destination={destination} />}
      </motion.div>
    </main>
  );
}
