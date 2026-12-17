export default function Loading() {
  return (
    <div className="space-y-3" aria-busy="true" aria-label="Đang tải nội dung">
      {/* Skeleton thanh tìm kiếm */}
      <div className="h-[42px] w-full animate-pulse rounded-2xl border border-[#E6DFD3] bg-white/80 md:h-11" />

      {/* Skeleton Compact Strip 1 dòng */}
      <div className="h-11 w-full animate-pulse rounded-2xl border border-[#E6DFD3] bg-white/75" />

      {/* Skeleton hàng danh mục */}
      <div className="flex items-center gap-2 overflow-hidden">
        {Array.from({ length: 5 }).map((_, idx) => (
          <div
            key={idx}
            className="h-9 w-20 shrink-0 animate-pulse rounded-full border border-[#E6DFD3] bg-white/80"
          />
        ))}
      </div>

      {/* Skeleton lưới sản phẩm 2 cột mobile / 4 cột desktop */}
      <div className="grid grid-cols-2 gap-2.5 sm:gap-4 lg:grid-cols-4">
        {Array.from({ length: 6 }).map((_, idx) => (
          <div
            key={idx}
            className="h-56 animate-pulse rounded-2xl border border-[#E6DFD3] bg-[#EFEAE0]/70 sm:h-64 sm:rounded-3xl"
          />
        ))}
      </div>
    </div>
  );
}
