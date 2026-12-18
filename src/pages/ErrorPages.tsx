import { Link } from 'react-router-dom';
import { Button } from '@/components/ui/Button';
import { CardRibbonDecor } from '@/components/ui/PageBanner';

export function ForbiddenPage() {
  return (
    <div className="page-shell flex min-h-[60vh] items-center justify-center py-16">
      <div className="panel relative flex w-full max-w-md flex-col items-center gap-4 overflow-hidden px-8 py-12 text-center">
        <CardRibbonDecor />
        <p className="relative z-10 text-6xl font-bold tracking-tight text-primary">403</p>
        <p className="relative z-10 text-lg font-semibold text-ink">无权访问</p>
        <p className="relative z-10 max-w-sm text-sm leading-relaxed text-ink2">
          当前账号无权访问该页面。
        </p>
        <Link to="/" className="relative z-10 mt-1">
          <Button className="rounded-full px-6">返回首页</Button>
        </Link>
      </div>
    </div>
  );
}

export function NotFoundPage() {
  return (
    <div className="page-shell flex min-h-[60vh] items-center justify-center py-16">
      <div className="panel relative flex w-full max-w-md flex-col items-center gap-4 overflow-hidden px-8 py-12 text-center">
        <CardRibbonDecor />
        <p className="relative z-10 text-6xl font-bold tracking-tight text-primary">404</p>
        <p className="relative z-10 text-lg font-semibold text-ink">页面不存在</p>
        <p className="relative z-10 text-sm text-ink2">页面不存在或已被移除。</p>
        <Link to="/" className="relative z-10 mt-1">
          <Button className="rounded-full px-6">返回首页</Button>
        </Link>
      </div>
    </div>
  );
}
