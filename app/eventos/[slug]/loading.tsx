// app/eventos/[slug]/loading.tsx
// Skeleton del detalle de evento.
export default function Loading() {
  return (
    <main className="min-h-screen overflow-x-hidden bg-[#F4F6F8]">
      <section className="relative h-[70dvh] min-h-[520px] w-full animate-pulse overflow-hidden bg-[#0A1F2E]">
        <div className="absolute inset-0 bg-gradient-to-t from-black/90 via-black/40 to-transparent" />
        <div className="absolute bottom-16 left-5 right-5 max-w-2xl space-y-5 md:left-16">
          <div className="h-6 w-32 rounded bg-[#C5A059]/40" />
          <div className="h-14 w-4/5 rounded bg-white/15" />
          <div className="h-4 w-64 rounded bg-white/10" />
          <div className="h-4 w-52 rounded bg-white/10" />
          <div className="h-14 w-56 rounded-xl bg-white/15" />
        </div>
      </section>

      <div className="h-14 w-full border-b border-gray-200 bg-white" />

      <section className="py-16">
        <div className="mx-auto max-w-6xl px-5">
          <div className="mb-10 h-10 w-64 animate-pulse rounded bg-white/20" />
          <div className="grid grid-cols-1 gap-5 md:grid-cols-3">
            {Array.from({ length: 3 }).map((_, index) => (
              <div
                key={index}
                className="h-64 animate-pulse rounded-2xl bg-white"
              />
            ))}
          </div>
        </div>
      </section>
    </main>
  );
}
