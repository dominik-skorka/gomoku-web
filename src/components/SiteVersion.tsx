import { useQuery } from "@tanstack/react-query";
import { readManifest, releaseUrl } from "../lib/about";
import { t } from "../lib/i18n";
import { linkClass, NewTabIcon } from "./ui";

/**
 * The version of the website, which leads to its release; that of the page if
 * there is no manifest.  Asked once: a page that stays open while the website
 * is updated is still the old one.
 */
export function SiteVersion() {
  const { data: manifest, isPending } = useQuery({
    queryKey: ["site-version"],
    queryFn: () => readManifest(),
    staleTime: Number.POSITIVE_INFINITY,
    networkMode: "always",
  });
  if (isPending) return null;
  const url = manifest && releaseUrl(manifest);
  if (!manifest) return `${t.version} ${__APP_VERSION__} (${__GIT_SHA__})`;
  if (!url) return `${t.version} ${manifest.version}`;
  return (
    <>
      {t.version}{" "}
      <a
        href={url}
        target="_blank"
        rel="noreferrer"
        className={`${linkClass} inline-flex min-h-6 items-center gap-1 hover:text-fg`}
      >
        {manifest.version} <NewTabIcon />
      </a>
    </>
  );
}
