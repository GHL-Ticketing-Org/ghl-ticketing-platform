// app/eventos/loading.tsx
// Skeleton del listado de eventos (carrusel + grilla).
export default function Loading() {
  return (
    <main className="min-h-screen bg-[#F4F6F8] overflow-x-hidden">
      <section className="relative flex min-h-[70dvh] w-full animate-pulse flex-col justify-center overflow-hidden bg-[#1A202C] px-6 pb-16 pt-32 md:px-16">
        <div className="mx-auto flex w-full max-w-7xl flex-col gap-12 lg:flex-row">
          <div className="w-full space-y-5 lg:w-[35%]">
            <div className="h-4 w-32 rounded bg-white/15" />
            <div className="h-16 w-4/5 rounded bg-white/15" />
            <div className="h-4 w-full rounded bg-white/10" />
            <div className="h-4 w-2/3 rounded bg-white/10" />
          </div>
          <div className="flex w-full gap-6 overflow-hidden lg:w-[65%]">
            {Array.from({ length: 2 }).map((_, index) => (
              <div
                key={index}
                className="h-[420px] w-[280px] shrink-0 rounded-xl bg-white/10"
              />
            ))}
          </div>
        </div>
      </section>

      <section className="bg-white py-20">
        <div className="mx-auto max-w-7xl px-6">
          <div className="mb-10 h-10 w-72 animate-pulse rounded bg-gray-200" />
          <div className="h-[360px] animate-pulse rounded-3xl bg-gray-200 md:h-[500px]" />
        </div>
      </section>

      <section className="bg-[#F4F6F8] py-20">
        <div className="mx-auto max-w-7xl space-y-6 px-6">
          {Array.from({ length: 4 }).map((_, index) => (
            <div
              key={index}
              className="h-28 animate-pulse rounded-2xl bg-gray-200"
            />
          ))}
        </div>
      </section>
    </main>
  );
}
