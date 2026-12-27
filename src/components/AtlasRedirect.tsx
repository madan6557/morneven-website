import { Navigate, useLocation } from "react-router-dom";

/** Saved news and events, some written by the backend, link to /map; the page is /maps. */
export function AtlasRedirect() {
  const { search, hash } = useLocation();
  return <Navigate to={{ pathname: "/maps", search, hash }} replace />;
}
