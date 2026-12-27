export function SkeletonCard() {
  return (
    <div className="clay-card flex flex-col gap-3 p-4" aria-hidden="true">
      <div className="skeleton-shimmer aspect-[4/3] w-full rounded-[20px]" />
      <div className="space-y-2 pt-1">
        <div className="skeleton-shimmer h-5 w-3/4 rounded-lg" />
        <div className="skeleton-shimmer h-4 w-1/2 rounded-lg" />
      </div>
      <div className="mt-2 grid grid-cols-4 gap-2">
        <div className="skeleton-shimmer h-11 rounded-[16px]" />
        <div className="skeleton-shimmer h-11 rounded-[16px]" />
        <div className="skeleton-shimmer h-11 rounded-[16px]" />
        <div className="skeleton-shimmer h-11 rounded-[16px]" />
      </div>
    </div>
  );
}
