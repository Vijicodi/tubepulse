/**
 * A job's state as a shape, not just a word: a coloured dot inside a pill, so
 * a failed run in a list of ten is visible without reading any of them. The
 * colours live in index.css (`status-pill`), keyed by `data-state`.
 */
const LABELS: Record<string, string> = {
  succeeded: "Done",
  failed: "Failed",
  running: "Running",
  queued: "Queued",
};

export function StatusPill({ status }: { status: string }) {
  return (
    <span className="status-pill" data-state={status}>
      <span className="status-dot" aria-hidden />
      {LABELS[status] ?? status}
    </span>
  );
}
