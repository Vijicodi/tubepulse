/**
 * Shown the instant a workspace link is clicked, while the server renders the
 * next page. Without it the old page sat frozen for the whole round trip
 * (2-4 s measured on the live site on 6 Dec 2026), which reads as "the click
 * did nothing" and invites a second click. Next prefetches this boundary with
 * every sidebar link, so it appears with no network wait at all.
 *
 * The shape mirrors WorkspacePanel (title, description, stat strip, rows) so
 * the real page lands in the same place instead of jumping.
 */
export default function WorkspaceLoading() {
  return (
    <div data-loading className="flex min-h-full flex-col gap-4" aria-busy="true" aria-live="polite">
      <span className="sr-only">Loading</span>
      <div className="space-y-3">
        <div className="skeleton-bar h-10 w-56 rounded-lg" />
        <div className="skeleton-bar h-4 w-full max-w-md rounded" />
      </div>
      <div className="border-border/60 bg-border/60 grid gap-px overflow-hidden rounded-xl border sm:grid-cols-3">
        {[0, 1, 2].map((i) => (
          <div key={i} className="bg-background space-y-3 p-5">
            <div className="skeleton-bar h-2.5 w-24 rounded" />
            <div className="skeleton-bar h-9 w-16 rounded-md" />
            <div className="skeleton-bar h-3 w-32 rounded" />
          </div>
        ))}
      </div>
      <div className="border-border/60 overflow-hidden rounded-xl border">
        {[0, 1, 2, 3, 4].map((i) => (
          <div key={i} className="border-border/40 flex items-center gap-4 border-b px-4 py-3.5 last:border-b-0">
            <div className="skeleton-bar h-3.5 flex-1 rounded" />
            <div className="skeleton-bar h-3.5 w-20 rounded" />
            <div className="skeleton-bar h-5 w-12 rounded-full" />
          </div>
        ))}
      </div>
    </div>
  );
}
