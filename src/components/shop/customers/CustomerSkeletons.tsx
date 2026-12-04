import { Card, Skeleton } from '@/components/shared';

function Fields({ count, columns }: { count: number; columns: string }) {
  return <div className={`grid gap-4 ${columns}`}>{Array.from({ length: count }, (_, index) => <div key={index} className="space-y-2"><Skeleton className="h-3 w-24" /><Skeleton className="h-11 w-full rounded-xl" /></div>)}</div>;
}

function Rows() {
  return <div className="space-y-4 overflow-hidden">
    <div className="flex gap-4 border-b border-border pb-3">{[0, 1, 2, 3, 4].map(index => <Skeleton key={index} className="h-3 flex-1" />)}</div>
    {[0, 1, 2, 3, 4].map(index => <div key={index} className="flex items-center gap-4 border-b border-border/50 pb-4"><div className="flex-1 space-y-2"><Skeleton className="h-4 w-3/4" /><Skeleton className="h-3 w-1/2" /></div><Skeleton className="h-6 w-20 rounded-full" /><Skeleton className="h-4 flex-1" /><Skeleton className="h-4 flex-1" /></div>)}
  </div>;
}

export function CustomerPageSkeleton() {
  return <div role="status" aria-busy="true" aria-label="Đang tải trang khách hàng" className="space-y-5">
    <span className="sr-only">Đang tải toàn bộ trang khách hàng…</span>
    <div aria-hidden="true" className="space-y-5">
      <Card className="!bg-white"><div className="flex items-center gap-4"><Skeleton className="size-14 shrink-0 rounded-2xl" /><div className="flex-1 space-y-3"><Skeleton className="h-6 w-40" /><Skeleton className="h-4 w-2/3" /></div></div></Card>
      <div className="grid gap-3 sm:grid-cols-3">{[0, 1, 2].map(index => <Card key={index} className="!bg-white !p-4"><div className="flex items-center justify-between gap-3"><Skeleton className="h-3 w-28" /><Skeleton className="size-7 rounded-lg" /></div><Skeleton className="mt-2 h-7 w-16" /><Skeleton className="mt-2 h-3 w-36" /></Card>)}</div>
      <Card className="!bg-white">
        <div className="mb-5 flex items-center justify-between gap-4"><div className="flex-1 space-y-2"><Skeleton className="h-5 w-44" /><Skeleton className="h-3 w-32" /></div><Skeleton className="h-9 w-24 rounded-xl" /></div>
        <div className="mb-6 grid items-end gap-3 sm:grid-cols-[minmax(0,1fr)_208px_100px]"><Fields count={1} columns="" /><Fields count={1} columns="" /><Skeleton className="h-11 rounded-xl" /></div>
        <Rows />
        <div className="mt-5 flex justify-center gap-2">{[0, 1, 2].map(index => <Skeleton key={index} className="size-8" />)}</div>
      </Card>
    </div>
  </div>;
}

export function CustomerDetailsSkeleton() {
  return <div role="status" aria-busy="true" aria-label="Đang tải hồ sơ khách hàng">
    <span className="sr-only">Đang tải toàn bộ hồ sơ và lịch sử khách hàng…</span>
    <div aria-hidden="true" className="space-y-5">
      <div className="flex items-center justify-between gap-4 rounded-2xl bg-brand-pink-surface p-4"><div className="flex-1 space-y-3"><Skeleton className="h-5 w-44" /><Skeleton className="h-4 w-2/3" /></div><Skeleton className="h-6 w-24 rounded-full" /></div>
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-5">{[0, 1, 2, 3, 4].map(index => <div key={index} className="space-y-3 rounded-xl border border-border p-3"><Skeleton className="h-3 w-full" /><Skeleton className="h-6 w-10" /></div>)}</div>
      <Card className="!bg-white !shadow-none"><Skeleton className="mb-5 h-5 w-40" /><Fields count={9} columns="sm:grid-cols-2 lg:grid-cols-3" /></Card>
      <Card className="!bg-white !shadow-none"><Skeleton className="mb-3 h-5 w-40" /><Skeleton className="mb-5 h-3 w-2/3" /><Fields count={8} columns="sm:grid-cols-2 lg:grid-cols-4" /><Skeleton className="mt-4 h-3 w-full" /></Card>
      <Card className="!bg-white !shadow-none"><div className="mb-5 flex gap-2 overflow-hidden">{[0, 1, 2, 3, 4].map(index => <Skeleton key={index} className="h-8 w-24 shrink-0" />)}</div><Rows /></Card>
    </div>
  </div>;
}
