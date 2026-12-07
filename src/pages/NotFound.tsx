import { Link } from "react-router-dom";

const NotFound = () => {
  return (
    <main className="flex min-h-screen items-center justify-center bg-background p-6 text-foreground">
      <div className="w-full max-w-sm space-y-4 text-center">
        <p className="font-display text-[10px] uppercase tracking-[0.3em] text-muted-foreground">
          Morneven Institute
        </p>
        <h1 className="font-display text-4xl font-bold tracking-[0.15em] text-primary">404</h1>
        <div className="mecha-line mx-auto w-24" />
        <p className="font-body text-sm text-muted-foreground">
          The requested page could not be found.
        </p>
        <div className="pt-2">
          <Link
            to="/"
            className="inline-flex items-center justify-center hud-border-sm bg-primary px-6 py-2 font-display text-xs uppercase tracking-[0.2em] text-primary-foreground transition-opacity hover:opacity-90"
          >
            Return to Home
          </Link>
        </div>
      </div>
    </main>
  );
};

export default NotFound;
