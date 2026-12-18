import { FileText, Megaphone, ShieldCheck } from 'lucide-react';
import { useState } from 'react';
import { Link } from 'react-router-dom';
import { repo } from '@/data';
import { useAsync } from '@/features/useAsync';
import { useAuth } from '@/features/useAuth';
import { usePendingSubmissionCount } from '@/features/useSubmissionReview';
import { formatDateTime } from '@/domain/format';
import { TIME_KIND_LABEL } from '@/domain/labels';
import { Button } from '@/components/ui/Button';
import { PageBanner } from '@/components/ui/PageBanner';
import { PublishAnnouncementButton } from '@/components/announcement/PublishAnnouncementButton';
import { EmptyState, ErrorState, PageLoader } from '@/components/ui/Feedback';
import { Pagination } from '@/components/ui/Pagination';

const PAGE_SIZE = 6;

/**
 * 首页 = 公告。
 * 公告与「招聘」不同类：管理员可直接发布，普通用户投稿经审核后发布，
 * 按发布时间倒序展示。首页提供发布公告入口；管理员另有带待审红点的审核工作台入口。
 */
export function HomePage() {
  const { user, ready } = useAuth();
  const [page, setPage] = useState(1);
  const pending = usePendingSubmissionCount();
  const { data, loading, error, reload } = useAsync(
    () => (user ? repo.announcements.list({ page, pageSize: PAGE_SIZE }) : Promise.resolve(null)),
    [page, user?.id],
  );

  return (
    <div className="page-shell py-8 sm:py-10">
      <section className="panel overflow-hidden">
        <PageBanner
          variant="arches"
          title="公告"
          subtitle="校内竞赛与活动公告"
          actions={
            <>
              {user && (
                <Link
                  to="/me?tab=submissions"
                  className="whitespace-nowrap rounded-full border border-white/85 bg-white/70 px-4 py-1.5 text-xs font-medium text-primary backdrop-blur-sm transition-colors hover:bg-white"
                >
                  我的投稿
                </Link>
              )}
              {user?.isAdmin && (
                <Link to="/admin?tab=review">
                  <Button
                    size="sm"
                    variant="secondary"
                    className="relative whitespace-nowrap rounded-full border-white/85 bg-white/80 backdrop-blur-sm"
                  >
                    <ShieldCheck size={15} /> 公告审核工作台
                    {pending.count > 0 && (
                      <span className="ml-1 inline-flex h-4 min-w-4 items-center justify-center rounded-full bg-danger px-1 text-[10px] font-semibold leading-none text-white">
                        {pending.count > 99 ? '99+' : pending.count}
                      </span>
                    )}
                  </Button>
                </Link>
              )}
              <PublishAnnouncementButton className="whitespace-nowrap" />
            </>
          }
        />

        <div className="px-6 py-6 sm:px-9 sm:py-7">
          {!ready ? (
            <PageLoader />
          ) : !user ? (
            <EmptyState
              icon={<Megaphone className="h-7 w-7" />}
              title="登录后查看公告"
              description="公告由管理员发布或经审核后公开。"
              action={
                <Link to="/login">
                  <Button size="sm" variant="solid">
                    去登录
                  </Button>
                </Link>
              }
            />
          ) : loading ? (
            <PageLoader text="正在加载公告…" />
          ) : error ? (
            <ErrorState message={error} onRetry={reload} />
          ) : !data || data.items.length === 0 ? (
            <EmptyState
              icon={<Megaphone className="h-7 w-7" />}
              title="暂无公告"
              description="发布后将展示在首页。"
            />
          ) : (
            <>
              <ul className="flex flex-col gap-3">
                {data.items.map((a) => (
                  <li key={a.id}>
                    <Link
                      to={`/announcements/${a.id}`}
                      className="list-row group flex items-center gap-4 border-l-[3px] border-l-primary px-5 py-4"
                    >
                      <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-md border border-[#DBEAFE] bg-primary-soft text-[#2563EB]">
                        <FileText size={20} strokeWidth={1.8} />
                      </span>
                      <span className="min-w-0 flex-1">
                        <span className="block truncate text-[15px] font-medium text-ink transition-colors group-hover:text-primary">
                          {a.title}
                        </span>
                        <span className="mt-1 flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-ink2">
                          <span>
                            {TIME_KIND_LABEL[a.timeKind]} {formatDateTime(a.eventAt)}
                          </span>
                          {a.linkUrl && (
                            <>
                              <span className="text-muted">·</span>
                              <span>含相关链接</span>
                            </>
                          )}
                        </span>
                      </span>
                      <time className="hidden shrink-0 rounded-full bg-primary-soft px-3 py-1 text-xs font-medium tabular-nums text-primary sm:block">
                        {formatDateTime(a.createdAt)}
                      </time>
                    </Link>
                  </li>
                ))}
              </ul>

              <Pagination page={page} pageSize={PAGE_SIZE} total={data.total} onChange={setPage} />
            </>
          )}
        </div>
      </section>
    </div>
  );
}
