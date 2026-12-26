import { Link } from "react-router-dom";
import { ArrowRight, BookOpen, FlaskConical, Image, Map } from "lucide-react";
import { buttonVariants } from "@/components/ui/button";
import { useAuth } from "@/contexts/AuthContext";
import logoColor from "@/assets/logo-color.webp";
import kronLogo from "@/assets/kron-logo.svg";
import omniLogo from "@/assets/omni-logo.svg";
import waveLogo from "@/assets/wave-logo.svg";

const sections = [
  { href: "#features", label: "Archive" },
  { href: "#about", label: "About" },
  { href: "#technologies", label: "Software" },
];

const archiveLinks = [
  { to: "/projects", icon: FlaskConical, title: "Projects", description: "Research and experiments" },
  { to: "/lore", icon: BookOpen, title: "Lore", description: "Characters, places, and technology" },
  { to: "/maps", icon: Map, title: "Maps", description: "Regions and landmarks of Gemora" },
  { to: "/gallery", icon: Image, title: "Gallery", description: "Concept art and community work" },
];

const software = [
  {
    name: "OMNI",
    logo: omniLogo,
    platform: "Windows 11",
    description: "Restore images and video with upscaling, inpainting, and optical flow.",
  },
  {
    name: "KRON",
    logo: kronLogo,
    platform: "Android",
    description: "Track personal finances offline with encrypted on-device storage.",
  },
  {
    name: "WAVE",
    logo: waveLogo,
    platform: "Windows",
    description: "Play and trim audio with global hotkeys, an overlay, and virtual audio routing.",
  },
  {
    name: "HIVE",
    logo: logoColor,
    platform: "Web, by invitation",
    description: "Deploy apps, databases, and storage from a repository or an image.",
  },
];

const hiveUrl = "https://hive.morneven.com";

export default function Landing() {
  const { isAuthenticated } = useAuth();
  const archivePath = isAuthenticated ? "/home" : "/auth";

  return (
    <div className="min-h-dvh bg-background text-foreground">
      <header className="sticky top-0 z-40 border-b border-border bg-background/95 backdrop-blur">
        <div className="mx-auto grid max-w-6xl grid-cols-[1fr_auto] items-center gap-x-2 px-4 sm:gap-x-6 sm:px-8 md:grid-cols-[1fr_auto_1fr]">
          <Link to="/" className="col-start-1 row-start-1 flex min-h-14 w-fit items-center gap-2 font-display text-xs font-semibold tracking-wide text-foreground">
            <img src={logoColor} alt="" className="size-7 shrink-0" />
            Morneven
          </Link>
          <nav aria-label="On this page" className="col-span-2 row-start-2 flex flex-wrap gap-x-4 border-t border-border/70 sm:gap-x-6 md:col-span-1 md:col-start-2 md:row-start-1 md:border-t-0">
            {sections.map(({ href, label }) => (
              <a key={href} href={href} className="inline-flex min-h-11 items-center text-sm font-medium text-muted-foreground hover:text-primary">
                {label}
              </a>
            ))}
          </nav>
          <Link to={archivePath} className={buttonVariants({ variant: "outline", className: "col-start-2 row-start-1 justify-self-end md:col-start-3" })}>
            {isAuthenticated ? "Open archive" : "Sign in"}
          </Link>
        </div>
      </header>

      <main>
        <section className="border-b border-border bg-[radial-gradient(ellipse_at_top_right,hsl(var(--primary)/0.10),transparent_65%)]">
          <div className="mx-auto grid max-w-6xl items-center gap-8 px-4 py-10 sm:px-8 sm:py-16 md:grid-cols-[minmax(0,1.35fr)_minmax(0,1fr)] md:py-24">
            <div className="min-w-0">
              <h1 className="font-display text-[clamp(1.75rem,8.5vw,2.8rem)] font-bold uppercase leading-tight tracking-[0.06em] text-primary sm:text-5xl md:text-[clamp(2.25rem,4.8vw,4rem)]">
                Morneven
                <span className="mt-1 block text-[0.55em] font-medium tracking-[0.14em] text-foreground">Institute</span>
              </h1>
              <p className="mt-5 max-w-[42ch] text-base leading-relaxed text-muted-foreground sm:text-lg">
                A sci-fi fantasy archive about the people, research, and history of Gemora.
              </p>
              <div className="mt-6 flex flex-wrap gap-3">
                <Link to={archivePath} className={buttonVariants({ size: "lg", className: "px-5" })}>
                  Enter archive <ArrowRight aria-hidden />
                </Link>
                <a href="#features" className={buttonVariants({ size: "lg", variant: "outline", className: "px-5" })}>Browse topics</a>
              </div>
            </div>
            <div aria-hidden="true" className="order-first w-fit md:order-last md:justify-self-center">
              <div className="grid aspect-square w-24 place-items-center rounded-xl border border-primary/20 bg-card/60 sm:w-32 md:w-[clamp(12rem,27vw,21rem)] md:rounded-[2rem]">
                <img src={logoColor} alt="" className="w-3/4 object-contain drop-shadow-lg" />
              </div>
            </div>
          </div>
        </section>

        <div className="mx-auto max-w-6xl px-4 sm:px-8">
          <section id="features" className="scroll-mt-32 py-10 sm:py-14 md:scroll-mt-20">
            <h2 className="mb-5 font-display text-xl font-semibold sm:text-2xl">Explore the archive</h2>
            <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
              {archiveLinks.map(({ to, icon: Icon, title, description }) => (
                <Link key={to} to={isAuthenticated ? to : "/auth"} state={{ topic: to }} className="group flex items-start gap-3 rounded-lg border border-border bg-card p-4 hover:border-primary/55">
                  <Icon className="mt-0.5 size-5 shrink-0 text-primary" aria-hidden />
                  <div className="min-w-0 flex-1">
                    <h3 className="font-semibold group-hover:text-primary">{title}</h3>
                    <p className="mt-1 text-sm leading-5 text-muted-foreground">{description}</p>
                  </div>
                  <ArrowRight className="mt-1 size-4 shrink-0 text-muted-foreground group-hover:text-primary" aria-hidden />
                </Link>
              ))}
            </div>
          </section>

          <section id="about" className="scroll-mt-32 border-t border-border py-10 sm:py-14 md:scroll-mt-20">
            <h2 className="mb-4 font-display text-xl font-semibold sm:text-2xl">About the institute</h2>
            <p className="max-w-[66ch] leading-relaxed text-muted-foreground">
              The Final Resonance ended the old world. Five years later, survivors and Jewerlians founded
              the institute together. Humans, Jewerlians, and Demi-humans still lead it side by side, to
              develop technology for peace and to keep the history of Gemora.
            </p>
          </section>

          <section id="technologies" className="scroll-mt-32 border-t border-border py-10 sm:py-14 md:scroll-mt-20">
            <h2 className="mb-5 font-display text-xl font-semibold sm:text-2xl">Software</h2>
            <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
              {software.map(({ name, logo, platform, description }) => (
                <article key={name} className="rounded-lg border border-border bg-card p-5">
                  <div className="flex items-center gap-3">
                    <img src={logo} alt="" className="size-10 shrink-0" loading="lazy" />
                    <div>
                      <h3 className="font-display text-base font-semibold">{name}</h3>
                      <p className="text-sm text-muted-foreground">{platform}</p>
                    </div>
                  </div>
                  <p className="mt-4 text-sm leading-6 text-muted-foreground">{description}</p>
                  {name === "KRON" && (
                    <div className="mt-3 flex flex-wrap gap-x-4">
                      <Link to="/privacy" className="inline-flex min-h-11 items-center text-sm text-primary underline underline-offset-4">Privacy policy</Link>
                      <Link to="/terms" className="inline-flex min-h-11 items-center text-sm text-primary underline underline-offset-4">Terms of service</Link>
                    </div>
                  )}
                  {name === "HIVE" && (
                    <div className="mt-3 flex flex-wrap gap-x-4">
                      <a href={`${hiveUrl}/docs`} className="inline-flex min-h-11 items-center text-sm text-primary underline underline-offset-4">Documentation</a>
                      <a href={hiveUrl} className="inline-flex min-h-11 items-center text-sm text-primary underline underline-offset-4">Open HIVE</a>
                    </div>
                  )}
                </article>
              ))}
            </div>
          </section>
        </div>
      </main>

      <footer className="border-t border-border">
        <p className="mx-auto max-w-6xl px-4 py-6 text-sm text-muted-foreground sm:px-8">© 2026 Morneven Institute</p>
      </footer>
    </div>
  );
}
