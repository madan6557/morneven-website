import { useRef, useState, type ReactNode } from "react";
import { ChevronDown, MoreHorizontal, Save, type LucideIcon } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { cn } from "@/lib/utils";

type Action = {
  title: string;
  icon: LucideIcon;
  run: () => void;
  focusAfter?: () => HTMLElement | null;
  disabled?: boolean;
  destructive?: boolean;
};

export function ActionPicker({ label, children, actions, disabled, primary, grid }: {
  label: string; children?: ReactNode; actions: Action[]; disabled?: boolean; primary?: boolean; grid?: boolean;
}) {
  const [open, setOpen] = useState(false);
  const focusAfter = useRef<Action["focusAfter"]>();
  return <Popover open={open} onOpenChange={setOpen}>
    <PopoverTrigger asChild>
      <Button type="button" aria-label={label} title={label} disabled={disabled}
        variant={primary ? "default" : children ? "outline" : "ghost"}
        size={children ? "default" : "icon"} className="shrink-0 max-sm:min-h-11 max-sm:min-w-11">
        {children ? <>{children}<ChevronDown aria-hidden /></> : <MoreHorizontal aria-hidden />}
      </Button>
    </PopoverTrigger>
    <PopoverContent align={children ? "start" : "end"} collisionPadding={12} aria-label={label}
      onCloseAutoFocus={(event) => {
        const target = focusAfter.current?.();
        focusAfter.current = undefined;
        // Respect focus if the user already opened another picker or started typing.
        const focusMoved = document.activeElement !== document.body;
        if (target || focusMoved) event.preventDefault();
        if (!focusMoved) target?.focus({ preventScroll: true });
      }}
      className={cn("grid max-h-[var(--radix-popover-content-available-height)] w-56 max-w-[calc(100vw-1.5rem)] gap-1 overflow-y-auto overscroll-contain p-1.5 data-[state=closed]:animate-none", grid && "w-80 grid-cols-2")}>
      {actions.map(({ title, icon: Icon, run, disabled, destructive, focusAfter: nextFocus }) => (
        <Button key={title} type="button" variant="ghost" disabled={disabled}
          className={cn("h-auto min-h-11 min-w-0 justify-start whitespace-normal px-2.5 text-left [overflow-wrap:anywhere]", destructive && "text-destructive hover:text-destructive")}
          onClick={() => { focusAfter.current = nextFocus; setOpen(false); run(); }}>
          <Icon aria-hidden /> {title}
        </Button>
      ))}
    </PopoverContent>
  </Popover>;
}

export function DraftBar({ label, busy, onSave }: { label: string; busy: boolean; onSave: () => void }) {
  return <div className="sticky bottom-0 z-20 flex flex-wrap items-center justify-between gap-2 border-t bg-background py-3 pb-[max(0.75rem,env(safe-area-inset-bottom))]">
    <span role="status" className="text-sm text-muted-foreground">Unsaved<span className="hidden sm:inline"> changes</span></span>
    <Button type="button" className="min-h-11" isLoading={busy} loadingText="Saving…" onClick={onSave}>
      <Save aria-hidden /> {label}
    </Button>
  </div>;
}
