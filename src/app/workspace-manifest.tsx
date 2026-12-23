"use client";

import { usePathname } from "next/navigation";

// The manifest is behind the existing session middleware, like the workspace.
export function WorkspaceManifest() {
  const path = usePathname();
  if (!path || path === "/login") return null;
  return <link rel="manifest" href="/manifest.webmanifest" crossOrigin="use-credentials" />;
}
