import { useQuery } from "@tanstack/react-query";
import { useState } from "react";

const CHECK_EVERY_MS = 5 * 60_000;

/**
 * The main script of the build on the server, from `/version.json`; null if it
 * does not say (an older build; the dev server answers with the page).  Its
 * name holds a hash of the code, so it changes exactly when the page does.
 * The commit would not do: it can be unknown, or the same for two local builds.
 */
export async function readEntry(fetcher: typeof fetch = fetch): Promise<string | null> {
  const response = await fetcher("/version.json", { cache: "no-cache" });
  if (!response.ok) throw new Error(`HTTP ${response.status}`);
  const build: unknown = await response.json().catch(() => null);
  const entry = typeof build === "object" && build !== null && "entry" in build ? build.entry : null;
  return typeof entry === "string" ? entry : null;
}

/**
 * Whether the server has another build than this page, which runs `own`
 * (the path of its main script).  Asked when the tab becomes visible and every
 * few minutes while it is.  `later` hides that build, not the ones after it.
 */
export function useNewVersion(own: string): { readonly available: boolean; readonly later: () => void } {
  const [hidden, setHidden] = useState<string | null>(null);
  const { data: entry = null } = useQuery({
    queryKey: ["version"],
    queryFn: () => readEntry(),
    refetchInterval: CHECK_EVERY_MS,
    refetchOnWindowFocus: "always",
    retry: false,
  });
  return { available: entry !== null && entry !== own && entry !== hidden, later: () => setHidden(entry) };
}
