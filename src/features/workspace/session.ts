import { useAuth } from "@/contexts/AuthContext";

export function useWorkspaceUserId() {
  const { isAuthenticated, role, userId } = useAuth();
  return isAuthenticated && role !== "guest" ? userId : null;
}

export function workspaceQueryKey(userId: string | null, ...parts: string[]) {
  return ["private-workspace", userId, ...parts] as const;
}
