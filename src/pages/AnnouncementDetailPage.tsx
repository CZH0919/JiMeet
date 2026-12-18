import { ArrowLeft, ArrowRight, ExternalLink, Megaphone, ShieldAlert, Trash2 } from 'lucide-react';
import { useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { repo } from '@/data';
import { useAsync } from '@/features/useAsync';
import { useAuth } from '@/features/useAuth';
import { formatDateTime } from '@/domain/format';
import { ROLE_LABEL, TIME_KIND_LABEL } from '@/domain/labels';
import { can } from '@/domain/permissions';
import { validateModerationReason } from '@/domain/validation';
import { JobCard } from '@/components/job/JobCard';
import { Button } from '@/components/ui/Button';
import { CardRibbonDecor } from '@/components/ui/PageBanner';
import { ConfirmDialog } from '@/components/ui/ConfirmDialog';
import { ErrorState, PageLoader } from '@/components/ui/Feedback';
import { Field, Textarea } from '@/components/ui/Field';
import { Modal } from '@/components/ui/Modal';
import { toast } from '@/stores/toast';

export function AnnouncementDetailPage() {
  const { id } = useParams<{ id: string }>();
  const { user } = useAuth();
  const navigate = useNavigate();
  const { data: item, loading, error, reload } = useAsync(
    () => repo.announcements.detail(id!),
    [id],
  );
  // 公告与招聘的关联由招聘一侧建立，详情页按公告编号查询
  const related = useAsync(
    () =>
      repo.jobs.list({
        type: 'all',
        page: 1,
        pageSize: 6,
        announcementId: Number(id),
      }),
    [id],
  );

  const [deleteOpen, setDeleteOpen] = useState(false);
  const [governOpen, setGovernOpen] = useState(false);
  const [reason, setReason] = useState('');
  const [reasonErr, setReasonErr] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  if (loading) return <PageLoader />;
  if (error) return <ErrorState message={error} onRetry={reload} />;
  if (!item) return null;

  const doDeleteOwn = async () => {
    setBusy(true);
    try {
      await repo.announcements.removeOwn(item.id);
      toast.success('公告已删除');
      navigate('/', { replace: true });
    } catch (e) {
      toast.error(e instanceof Error ? e.message : '删除失败');
    } finally {
      setBusy(false);
      setDeleteOpen(false);
    }
  };

  const doGovern = async () => {
    const err = validateModerationReason(reason);
    setReasonErr(err);
    if (err) return;
    setBusy(true);
    try {
      await repo.announcements.governRemove(item.id, reason);
      toast.success('公告已删除，已通知发布者');
      navigate('/', { replace: true });
    } catch (e) {
      toast.error(e instanceof Error ? e.message : '操作失败');
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="page-shell py-8 sm:py-10">
      <Link
        to="/"
        className="mb-4 inline-flex items-center gap-1 rounded-full border border-line bg-surface/85 px-3.5 py-1.5 text-sm text-ink2 transition-colors hover:border-[#93C5FD] hover:text-primary"
      >
        <ArrowLeft size={15} /> 返回公告列表
      </Link>

      <article className="panel overflow-hidden">
        <div className="relative overflow-hidden border-b border-line bg-gradient-to-r from-[#EFF6FF] via-[#E5F0FF] to-[#F7FAFF] px-6 py-6 sm:px-9 sm:py-7">
          <CardRibbonDecor />
          <div className="relative z-10 flex items-start justify-between gap-4">
            <div className="flex min-w-0 items-start gap-3.5">
              <span className="mt-0.5 flex h-11 w-11 shrink-0 items-center justify-center rounded-lg border border-[#BFDBFE] bg-white text-primary shadow-sm">
                <Megaphone size={20} strokeWidth={1.8} />
              </span>
              <div className="min-w-0">
                <h1 className="text-2xl font-bold leading-snug tracking-tight text-primary">{item.title}</h1>
                <p className="mt-2 flex flex-wrap items-center gap-x-3 gap-y-1.5 text-xs text-ink2">
                  <span className="rounded-full bg-white/85 px-2.5 py-0.5 font-medium text-primary">
                    {TIME_KIND_LABEL[item.timeKind]}：{formatDateTime(item.eventAt)}
                  </span>
                  <span>
                    发布者{' '}
                    {item.author.cancelled
                      ? item.author.name
                      : `${item.author.name}（${ROLE_LABEL[item.author.role]}）`}
                  </span>
                  <span className="text-muted">·</span>
                  <span>发布于 {formatDateTime(item.createdAt)}</span>
                </p>
              </div>
            </div>

            {item.permissions.canDelete && (
              <div className="flex shrink-0 items-center gap-2">
                <Button size="sm" variant="danger-outline" onClick={() => setDeleteOpen(true)}>
                  <Trash2 size={14} /> 删除
                </Button>
              </div>
            )}
          </div>
        </div>

        <div className="px-6 py-7 sm:px-9 sm:py-8">
          <p className="whitespace-pre-wrap text-[15px] leading-8 text-ink2">{item.content}</p>

          <div className="mt-6 flex flex-wrap items-center gap-3">
            {item.linkUrl && (
              <a
                href={item.linkUrl}
                target="_blank"
                rel="noreferrer noopener"
                className="inline-flex h-9 items-center gap-1.5 rounded-full border border-[#BFDBFE] bg-surface px-4 text-sm font-medium text-primary transition-colors hover:bg-primary-soft"
              >
                <ExternalLink size={15} /> 查看相关链接
              </a>
            )}
            {related.data && related.data.total > 0 && (
              <Link
                to={`/announcements/${item.id}/jobs`}
                className="inline-flex h-9 items-center gap-1.5 rounded-full border border-[#BFDBFE] bg-surface px-4 text-sm font-medium text-primary transition-colors hover:bg-primary-soft"
              >
                查看相关招聘（{related.data.total}）<ArrowRight size={15} />
              </Link>
            )}
          </div>

          {related.data && related.data.total > 0 && (
            <section className="mt-8 border-t border-line pt-6">
              <div className="flex items-center justify-between gap-3">
                <h2 className="flex items-center gap-2 text-base font-semibold text-primary">
                  <span className="h-4 w-1 rounded-full bg-primary" /> 相关招聘
                </h2>
                <Link
                  to={`/announcements/${item.id}/jobs`}
                  className="inline-flex items-center gap-1 text-sm font-medium text-primary hover:underline"
                >
                  查看全部 <ArrowRight size={14} />
                </Link>
              </div>
              <div className="mt-4 grid grid-cols-1 gap-4 sm:grid-cols-2">
                {related.data.items.map((job) => (
                  <JobCard key={job.id} job={job} />
                ))}
              </div>
            </section>
          )}
        </div>
      </article>

      {/* 管理员治理区：与作者本人操作分开（SRS 2.3 / FR-11） */}
      {user?.isAdmin && can.governDeleteAnnouncement(item) && (
        <section className="mt-5 rounded-lg border border-danger/25 border-l-4 border-l-danger bg-danger-soft/45 px-6 py-5">
          <h2 className="flex items-center gap-2 text-sm font-semibold text-danger">
            <ShieldAlert size={16} /> 管理员操作
          </h2>
          <p className="mt-1 text-xs leading-relaxed text-ink2">
            删除公告需填写原因，并通知发布者。
          </p>
          <Button variant="danger" size="sm" className="mt-3" onClick={() => setGovernOpen(true)}>
            <Trash2 size={14} /> 管理员删除
          </Button>
        </section>
      )}

      <ConfirmDialog
        open={deleteOpen}
        title="删除公告"
        description={`确认删除「${item.title}」？删除后公告从列表移除，不可恢复。`}
        confirmText="确认删除"
        loading={busy}
        onConfirm={doDeleteOwn}
        onCancel={() => setDeleteOpen(false)}
      />

      <Modal
        open={governOpen}
        title="删除公告"
        onClose={() => setGovernOpen(false)}
        footer={
          <>
            <Button variant="secondary" onClick={() => setGovernOpen(false)}>
              取消
            </Button>
            <Button variant="danger" onClick={doGovern} loading={busy}>
              确认删除
            </Button>
          </>
        }
      >
        <div className="flex flex-col gap-3">
          <p className="text-sm leading-relaxed text-ink2">
            删除「{item.title}」并通知发布者，原因将写入审计日志。
          </p>
          <Field error={reasonErr ?? undefined} hint="1～500 字">
            <Textarea
              value={reason}
              onChange={(e) => {
                setReason(e.target.value);
                setReasonErr(null);
              }}
              placeholder="请填写删除原因"
              maxLength={500}
            />
          </Field>
        </div>
      </Modal>
    </div>
  );
}
