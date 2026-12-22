export default function BlogLoading() {
  return (
    <div className="space-y-4" aria-busy="true" aria-label="Đang tải Cẩm nang LHU">
      <div className="rounded-2xl border border-[#E5E7EB] bg-white p-5">
        <div className="h-4 w-32 animate-pulse rounded-full bg-[#EBF3FF]" />
        <div className="mt-2.5 h-7 w-3/4 animate-pulse rounded-xl bg-[#F5F7FA]" />
        <div className="mt-2 h-4 w-2/3 animate-pulse rounded-lg bg-[#F5F7FA]" />
      </div>

      <div className="grid gap-4 sm:grid-cols-2">
        {Array.from({ length: 4 }).map((_, idx) => (
          <div key={idx} className="rounded-2xl border border-[#E5E7EB] bg-white p-4">
            <div className="h-4 w-24 animate-pulse rounded-full bg-[#EBF3FF]" />
            <div className="mt-3 h-5 w-5/6 animate-pulse rounded-lg bg-[#F5F7FA]" />
            <div className="mt-2 h-4 w-full animate-pulse rounded-lg bg-[#F5F7FA]" />
            <div className="mt-1.5 h-4 w-2/3 animate-pulse rounded-lg bg-[#F5F7FA]" />
          </div>
        ))}
      </div>
    </div>
  );
}
