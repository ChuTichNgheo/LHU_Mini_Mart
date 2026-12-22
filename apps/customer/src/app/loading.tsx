export default function Loading() {
  return (
    <div className="bg-white" aria-busy="true" aria-label="Đang tải nội dung">
      <div className="h-9 w-full animate-pulse bg-[#EBF3FF]" />
      <div className="mx-auto flex max-w-7xl items-start">
        <div className="w-[84px] shrink-0 space-y-2 border-r border-[#F1F5F9] p-2 lg:w-[116px]">
          {Array.from({ length: 6 }).map((_, idx) => (
            <div key={idx} className="h-14 animate-pulse rounded-xl bg-[#F5F7FA]" />
          ))}
        </div>
        <div className="grid flex-1 grid-cols-2 gap-3 p-3 lg:grid-cols-4 lg:gap-5 lg:p-6">
          {Array.from({ length: 8 }).map((_, idx) => (
            <div key={idx} className="space-y-2">
              <div className="aspect-square w-full animate-pulse rounded-xl bg-[#F5F7FA]" />
              <div className="h-4 w-5/6 animate-pulse rounded bg-[#F5F7FA]" />
              <div className="h-4 w-1/2 animate-pulse rounded bg-[#F5F7FA]" />
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}
