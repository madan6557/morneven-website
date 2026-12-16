import { useState, useEffect } from "react";
import { Outlet } from "react-router-dom";
import { AppSidebar } from "./AppSidebar";
import NotificationBell from "./NotificationBell";
import { Dialog, DialogTrigger } from "@/components/ui/dialog";
import { Menu } from "lucide-react";
import { useIsMobile } from "@/hooks/use-mobile";
import { DesktopSyncBar } from "@/components/DesktopSyncBar";
import { isDesktopApp } from "@/services/desktop/runtime";

export function AppLayout() {
  const isMobile = useIsMobile();
  const [expanded, setExpanded] = useState(() => window.matchMedia("(min-width: 1024px)").matches);
  const [mobileOpen, setMobileOpen] = useState(false);

  // Default: minimized on tablet/narrow desktops (<1024), expanded on wide desktops
  useEffect(() => {
    if (typeof window === "undefined") return;
    const mql = window.matchMedia("(min-width: 1024px)");
    const apply = () => setExpanded(mql.matches);
    apply();
    mql.addEventListener("change", apply);
    setMobileOpen(false);
    return () => mql.removeEventListener("change", apply);
  }, [isMobile]);

  return (
    <Dialog open={mobileOpen && isMobile} onOpenChange={setMobileOpen}>
      <div className="min-h-screen flex w-full">
        <AppSidebar
          expanded={expanded}
          onToggleExpand={() => setExpanded((e) => !e)}
          onClose={() => setMobileOpen(false)}
          isMobile={isMobile}
        />
        <main className="flex-1 min-w-0 overflow-x-clip bg-transparent">
          {isDesktopApp && <DesktopSyncBar />}
          {/* Mobile header with hamburger */}
          {isMobile ? (
            <div className="sticky top-0 z-30 h-12 flex items-center px-4 border-b border-border bg-background/80 backdrop-blur-sm">
              <DialogTrigger asChild>
                <button
                  className="grid size-11 place-items-center rounded-md hover:bg-muted transition-colors"
                  aria-label="Open navigation"
                >
                  <Menu className="h-5 w-5 text-foreground" />
                </button>
              </DialogTrigger>
              <span className="ml-2 font-display text-xs tracking-[0.2em] text-primary uppercase">
                Morneven
              </span>
              {!isDesktopApp ? <div className="ml-auto"><NotificationBell /></div> : null}
            </div>
          ) : (
            <div className="sticky top-0 z-30 h-12 flex items-center justify-end px-4 border-b border-border/50 bg-background/60 backdrop-blur-sm">
              {!isDesktopApp ? <NotificationBell /> : null}
            </div>
          )}
          <Outlet />
        </main>
      </div>
    </Dialog>
  );
}
