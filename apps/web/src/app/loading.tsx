export default function Loading() {
  return (
    <main
      id="main-content"
      tabIndex={-1}
      aria-busy="true"
      aria-label="Sedang memuat Nusantra"
      className="mx-auto max-w-3xl px-4 py-6 focus:outline-none"
    >
      <div className="space-y-4">
        <div className="h-10 w-44 animate-pulse rounded-pill bg-card motion-reduce:animate-none" />
        {[1, 2, 3].map((n) => (
          <div
            key={n}
            className="animate-pulse rounded-card border border-border bg-card p-5 shadow-float motion-reduce:animate-none"
          >
            <div className="h-4 w-28 rounded bg-muted" />
            <div className="mt-3 h-6 w-2/3 rounded bg-muted" />
            <div className="mt-2 h-3.5 w-1/2 rounded bg-muted" />
          </div>
        ))}
      </div>
    </main>
  );
}
