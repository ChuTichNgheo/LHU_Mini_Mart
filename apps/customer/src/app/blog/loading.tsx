export default function BlogLoading() {
  return (
    <div className="space-y-4" aria-busy="true" aria-label="Đang tải Cẩm nang LHU">
      {/* Header Cẩm nang */}
      <div className="rounded-3xl border border-[#E6DFD3] bg-white p-5">
        <div className="h-4 w-32 animate-pulse rounded-full bg-[#EFEAE0]" />
        <div className="mt-2.5 h-7 w-3/4 animate-pulse rounded-xl bg-[#EFEAE0]" />
        <div className="mt-2 h-4 w-2/3 animate-pulse rounded-lg bg-[#F5F1E9]" />
      </div>

      {/* Hàng chuyên mục */}
      <div className="flex items-center gap-2 overflow-hidden">
        {Array.from({ length: 4 }).map((_, idx) => (
          <div
            key={idx}
            className="h-9 w-28 shrink-0 animate-pulse rounded-full border border-[#E6DFD3] bg-white/80"
          />
        ))}
      </div>

      {/* Danh sách bài viết */}
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
        {Array.from({ length: 6 }).map((_, idx) => (
          <div
            key={idx}
            className="overflow-hidden rounded-3xl border border-[#E6DFD3] bg-white p-3"
          >
            <div className="aspect-[16/10] w-full animate-pulse rounded-2xl bg-[#EFEAE0]" />
            <div className="mt-3 h-5 w-5/6 animate-pulse rounded-lg bg-[#EFEAE0]" />
            <div className="mt-2 h-4 w-full animate-pulse rounded-lg bg-[#F5F1E9]" />
            <div className="mt-1.5 h-4 w-2/3 animate-pulse rounded-lg bg-[#F5F1E9]" />
          </div>
        ))}
      </div>
    </div>
  );
}
