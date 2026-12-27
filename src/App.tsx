import { Fragment, lazy, Suspense, useEffect, useRef, type ReactNode } from "react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { BrowserRouter, HashRouter, Navigate, Route, Routes, useLocation } from "react-router-dom";
import { Toaster as Sonner } from "@/components/ui/sonner";
import { Toaster } from "@/components/ui/toaster";
import { TooltipProvider } from "@/components/ui/tooltip";
import { ValidationDialogProvider } from "@/components/ui/validation-dialog";
import { AuthProvider, useAuth } from "@/contexts/AuthContext";
import { useWorkspaceUserId, workspaceQueryKey } from "@/features/workspace/session";
import { AtlasRedirect } from "@/components/AtlasRedirect";
import { AuthorRoute } from "@/components/AuthorRoute";
import { DesktopWorkspaceGate } from "@/components/DesktopWorkspaceGate";
import { applyTheme, resolveInitialTheme } from "@/lib/theme";
import { canAccessBotManager, canEditWorldMap } from "@/lib/pl";
import { isDesktopApp, isDesktopPathAllowed } from "@/services/desktop/runtime";

const queryClient = new QueryClient();
const AppRouter = isDesktopApp ? HashRouter : BrowserRouter;
const WorkspaceGate = isDesktopApp ? DesktopWorkspaceGate : Fragment;
const AppLayout = lazy(() => import("./components/AppLayout").then(module => ({ default: module.AppLayout })));

const Landing = lazy(() => import("./pages/Landing"));
const Auth = lazy(() => import("./pages/Auth"));
const WardReturn = lazy(() => import("./pages/WardReturn"));
const ConfirmResetInWard = lazy(() => import("./pages/WardReturn").then((page) => ({ default: page.ConfirmResetInWard })));
const HomePage = lazy(() => import("./pages/HomePage"));
const ActivityPage = lazy(() => import("./pages/ActivityPage"));
const ProjectsPage = lazy(() => import("./pages/ProjectsPage"));
const ProjectWorkspacePage = lazy(() => import("./pages/ProjectWorkspacePage"));
const ContentLayoutPage = lazy(() => import("./pages/ContentLayoutPage"));
const ProjectDetail = lazy(() => import("./pages/ProjectDetail"));
const GalleryPage = lazy(() => import("./pages/GalleryPage"));
const GalleryDetail = lazy(() => import("./pages/GalleryDetail"));
const LorePage = lazy(() => import("./pages/LorePage"));
const CharacterDetail = lazy(() => import("./pages/CharacterDetail"));
const PlaceDetail = lazy(() => import("./pages/PlaceDetail"));
const TechDetail = lazy(() => import("./pages/TechDetail"));
const CreatureDetail = lazy(() => import("./pages/CreatureDetail"));
const OtherDetail = lazy(() => import("./pages/OtherDetail"));
const EventDetail = lazy(() => import("./pages/EventDetail"));
const MapPage = lazy(() => import("./pages/MapPage"));
const PersonnelLevelPage = lazy(() => import("./pages/PersonnelLevelPage"));
const AuthorDashboard = lazy(() => import("./pages/AuthorDashboard"));
const PersonnelManagementPage = lazy(() => import("./pages/PersonnelManagementPage"));
const SecurityPage = lazy(() => import("./pages/SecurityPage"));
const SettingsPage = lazy(() => import("./pages/SettingsPage"));
const NewsDetail = lazy(() => import("./pages/NewsDetail"));
const ManagementPage = lazy(() => import("./pages/ManagementPage"));
const ChatPage = lazy(() => import("./pages/ChatPage"));
const BotManagerPage = lazy(() => import("./pages/BotManagerPage"));
const OwnedBotManagerPage = lazy(() => import("./pages/OwnedBotManagerPage"));
const PrivacyPolicy = lazy(() => import("./pages/PrivacyPolicy"));
const TermsOfService = lazy(() => import("./pages/TermsOfService"));
const NotFound = lazy(() => import("./pages/NotFound"));

function BotManagerRoute() {
  const { isAuthenticated, personnelLevel, role } = useAuth();
  return isAuthenticated && canAccessBotManager(personnelLevel, role)
    ? <BotManagerPage />
    : <OwnedBotManagerPage />;
}

function MapRoute() {
  const { isAuthenticated, personnelLevel, role } = useAuth();
  return <MapPage canEdit={isAuthenticated && canEditWorldMap(personnelLevel, role)} />;
}

function RouteFallback() {
  return (
    <div className="min-h-screen flex items-center justify-center font-body text-sm text-muted-foreground">
      Loading page...
    </div>
  );
}

function DesktopRouteGuard({ children }: { children: ReactNode }) {
  const location = useLocation();
  if (isDesktopApp && !isDesktopPathAllowed(location.pathname) && location.pathname !== "/") {
    return <Navigate to="/author" replace />;
  }
  return children;
}

function WorkspaceCacheBoundary() {
  const userId = useWorkspaceUserId();
  const previousUser = useRef(userId);

  useEffect(() => {
    const previous = previousUser.current;
    if (previous && previous !== userId) queryClient.removeQueries({ queryKey: workspaceQueryKey(previous) });
    previousUser.current = userId;
  }, [userId]);

  return null;
}

function App() {
  useEffect(() => {
    applyTheme(resolveInitialTheme());
  }, []);

  return (
    <QueryClientProvider client={queryClient}>
      <WorkspaceGate>
        <AuthProvider>
          <WorkspaceCacheBoundary />
          <TooltipProvider>
            <ValidationDialogProvider>
              <Toaster />
              <Sonner />
            <AppRouter>
              <DesktopRouteGuard>
                <Suspense fallback={<RouteFallback />}>
                <Routes>
                <Route path="/" element={isDesktopApp ? <Navigate to="/author" replace /> : <Landing />} />
                <Route path="/auth" element={<Auth />} />
                <Route path="/auth/password-reset/confirm" element={<ConfirmResetInWard />} />
                <Route path="/auth/ward" element={<WardReturn />} />
                <Route path="/privacy" element={<PrivacyPolicy />} />
                <Route path="/terms" element={<TermsOfService />} />
                <Route path="/projects/:id/workspace" element={<ProjectWorkspacePage />} />
                <Route element={<AppLayout />}>
                  <Route path="/home" element={<HomePage />} />
                  <Route path="/activity" element={<ActivityPage />} />
                  <Route path="/projects" element={<ProjectsPage />} />
                  <Route path="/projects/:id" element={<ProjectDetail />} />
                  <Route path="/gallery" element={<GalleryPage />} />
                  <Route path="/gallery/:id" element={<GalleryDetail />} />
                  <Route path="/lore" element={<LorePage />} />
                  <Route path="/lore/:category" element={<LorePage />} />
                  <Route path="/lore/characters/:id" element={<CharacterDetail />} />
                  <Route path="/lore/places/:id" element={<PlaceDetail />} />
                  <Route path="/lore/tech/:id" element={<TechDetail />} />
                  <Route path="/lore/creatures/:id" element={<CreatureDetail />} />
                  <Route path="/lore/other/:id" element={<OtherDetail />} />
                  <Route path="/lore/events/:id" element={<EventDetail />} />
                  <Route path="/lore/personnel" element={<PersonnelLevelPage />} />
                  <Route path="/maps" element={<MapRoute />} />
                  <Route path="/map" element={<AtlasRedirect />} />
                  <Route path="/author/layout/:kind/:entityId" element={<AuthorRoute><ContentLayoutPage /></AuthorRoute>} />
                  <Route path="/author" element={<AuthorRoute><AuthorDashboard /></AuthorRoute>} />
                  <Route path="/personnel" element={<PersonnelManagementPage />} />
                  <Route path="/security" element={<SecurityPage />} />
                  <Route path="/settings" element={<SettingsPage />} />
                  <Route path="/news/:id" element={<NewsDetail />} />
                  <Route path="/management" element={<ManagementPage />} />
                  <Route path="/chat" element={<ChatPage />} />
                  <Route path="/bot-manager" element={<BotManagerRoute />} />
                  <Route path="/bot-manager/runtimes" element={<OwnedBotManagerPage />} />
                  <Route path="/bot-manager/legacy" element={<BotManagerPage />} />
                </Route>
                <Route path="*" element={<NotFound />} />
                </Routes>
                </Suspense>
              </DesktopRouteGuard>
            </AppRouter>
            </ValidationDialogProvider>
          </TooltipProvider>
        </AuthProvider>
      </WorkspaceGate>
    </QueryClientProvider>
  );
}

export default App;
