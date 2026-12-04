import { Card, Skeleton } from '@/components/shared';

export function ProfileSkeleton({ customer }: { customer: boolean }) {
  return <div role="status" aria-busy="true" aria-label="Đang tải hồ sơ cá nhân" className="grid items-start gap-6 lg:grid-cols-[320px_minmax(0,1fr)]">
    <span className="sr-only">Đang tải toàn bộ hồ sơ cá nhân…</span>
    <div className="space-y-5" aria-hidden="true">
      <Card className="!bg-white !p-0 overflow-hidden">
        <Skeleton className="h-24 rounded-none" />
        <div className="space-y-4 px-6 pb-6"><Skeleton className="relative -mt-10 size-20 rounded-2xl border-4 border-white" /><Skeleton className="h-6 w-3/4" /><Skeleton className="h-6 w-24 rounded-full" /><Skeleton className="h-4 w-full" /></div>
      </Card>
      <Card className="!bg-white"><Skeleton className="mb-4 h-6 w-40" /><div className="grid grid-cols-2 gap-3">{Array.from({ length: customer ? 4 : 2 }, (_, i) => <Skeleton key={i} className="h-28 rounded-xl" />)}</div></Card>
    </div>
    <div className="space-y-5" aria-hidden="true">
      <Card className="!bg-white"><Skeleton className="mb-5 h-6 w-44" /><div className="grid gap-5 sm:grid-cols-2">{Array.from({ length: 4 }, (_, i) => <div key={i} className="space-y-2"><Skeleton className="h-3 w-24" /><Skeleton className="h-12 w-full rounded-xl" /></div>)}</div></Card>
      {customer && <Card className="!bg-white"><Skeleton className="mb-5 h-6 w-44" /><div className="grid gap-3 sm:grid-cols-3">{[0, 1, 2].map(i => <Skeleton key={i} className="h-24 rounded-xl" />)}</div><Skeleton className="mt-4 h-3 w-2/3" /></Card>}
      {[0, 1].map(i => <Card key={i} className="!bg-white"><Skeleton className="mb-5 h-6 w-44" /><div className="space-y-5">{[0, 1].map(row => <div key={row} className="flex items-center justify-between gap-4"><Skeleton className="h-5 w-1/3" /><Skeleton className="h-11 w-44 rounded-xl" /></div>)}</div></Card>)}
      {customer && <Card className="!bg-white"><Skeleton className="h-16 w-full" /></Card>}
    </div>
  </div>;
}
