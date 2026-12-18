import { ArrowLeft } from 'lucide-react';
import { useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { repo } from '@/data';
import { useAsync } from '@/features/useAsync';
import { JobCard } from '@/components/job/JobCard';
import { PageBanner } from '@/components/ui/PageBanner';
import { EmptyState, ErrorState, PageLoader } from '@/components/ui/Feedback';
import { Pagination } from '@/components/ui/Pagination';

const PAGE_SIZE = 9;

/**
 * 公告下的相关招聘列表。
 * 关联由发布招聘时选择的 announcement_id 建立，一条公告可关联多条招聘。
 */
export function AnnouncementJobsPage() {
  const { id } = useParams<{ id: string }>();
  const [page, setPage] = useState(1);

  const announcement = useAsync(() => repo.announcements.detail(id!), [id]);
  const jobs = useAsync(
    () =>
      repo.jobs.list({
        type: 'all',
        page,
        pageSize: PAGE_SIZE,
        announcementId: Number(id),
      }),
    [id, page],
  );

  return (
    <div className="page-shell py-8 sm:py-10">
      <Link
        to={`/announcements/${id}`}
        className="mb-4 inline-flex items-center gap-1 rounded-full border border-line bg-surface/85 px-3.5 py-1.5 text-sm text-ink2 transition-colors hover:border-[#93C5FD] hover:text-primary"
      >
        <ArrowLeft size={15} /> 返回公告
      </Link>

      <section className="panel overflow-hidden">
        <PageBanner
          variant="arches"
          title="相关招聘"
          subtitle={announcement.data ? `「${announcement.data.title}」下的招聘` : '该公告关联的招聘'}
        />

        <div className="px-6 py-6 sm:px-8">
          {jobs.loading ? (
            <PageLoader text="正在加载相关招聘…" />
          ) : jobs.error ? (
            <ErrorState message={jobs.error} onRetry={jobs.reload} />
          ) : !jobs.data || jobs.data.items.length === 0 ? (
            <EmptyState title="暂无相关招聘" description="发布招聘时选择该公告后，会展示在这里。" />
          ) : (
            <>
              <p className="mb-4 text-sm text-ink2">
                共 <span className="font-semibold text-primary">{jobs.data.total}</span> 条
              </p>
              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
                {jobs.data.items.map((job) => (
                  <JobCard key={job.id} job={job} />
                ))}
              </div>
              <Pagination
                page={page}
                pageSize={PAGE_SIZE}
                total={jobs.data.total}
                onChange={setPage}
              />
            </>
          )}
        </div>
      </section>
    </div>
  );
}
