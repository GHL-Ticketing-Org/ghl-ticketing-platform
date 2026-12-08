// app/galeria/[categoria]/loading.tsx
// Skeleton de la galería por categoría.
export default function Loading() {
  return (
    <main className="min-h-screen bg-[#F4F6F8] overflow-x-hidden">
      <div className="mx-auto max-w-7xl px-6 pb-20 pt-32">
        <div className="mb-10 space-y-4">
          <div className="h-4 w-32 animate-pulse rounded bg-gray-200" />
          <div className="h-12 w-80 max-w-full animate-pulse rounded bg-gray-200" />
          <div className="h-4 w-64 max-w-full animate-pulse rounded bg-gray-200" />
        </div>
        <div className="columns-1 gap-4 sm:columns-2 lg:columns-3">
          {Array.from({ length: 9 }).map((_, index) => (
            <div
              key={index}
              className="mb-4 animate-pulse rounded-2xl bg-gray-200"
              style={{ height: `${180 + (index % 3) * 60}px` }}
            />
          ))}
        </div>
      </div>
    </main>
  );
}
