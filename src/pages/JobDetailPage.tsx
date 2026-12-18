import {
  ArrowLeft,
  CalendarClock,
  Clock3,
  Megaphone,
  MessageSquare,
  Pencil,
  ShieldAlert,
  Trash2,
  UserRound,
  Users,
} from 'lucide-react';
import { useMemo, useState } from 'react';
import type { ReactNode } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { repo } from '@/data';
import { useAsync } from '@/features/useAsync';
import { useAuth } from '@/features/useAuth';
import { canApply, isExpired, PRIVACY_NOT_CONSENTED } from '@/domain/jobStatus';
import { can } from '@/domain/permissions';
import { formatDateTime, remainingTime } from '@/domain/format';
import { APPLICATION_STATUS_LABEL, ROLE_LABEL } from '@/domain/labels';
import { validateModerationReason } from '@/domain/validation';
import { JobTypeTag, TagTag } from '@/components/job/JobTypeTag';
import { QuotaProgress } from '@/components/job/QuotaProgress';
import { JobStatusBadge } from '@/components/ui/StatusBadge';
import { Button } from '@/components/ui/Button';
import { CardRibbonDecor } from '@/components/ui/PageBanner';
import { ConfirmDialog } from '@/components/ui/ConfirmDialog';
import { ErrorState, PageLoader } from '@/components/ui/Feedback';
import { Field, Textarea } from '@/components/ui/Field';
import { Modal } from '@/components/ui/Modal';
import { ApplyDialog } from '@/components/application/ApplyDialog';
import { Avatar } from '@/components/account/Avatar';
import { toast } from '@/stores/toast';

export function JobDetailPage() {
  const { id } = useParams<{ id: string }>();
  const { user } = useAuth();
  const navigate = useNavigate();
  const { data: job, loading, error, reload } = useAsync(() => repo.jobs.detail(id!), [id]);

  const [applyOpen, setApplyOpen] = useState(false);
  const [closeOpen, setCloseOpen] = useState(false);
  const [deleteOpen, setDeleteOpen] = useState(false);
  const [governOpen, setGovernOpen] = useState(false);
  const [reason, setReason] = useState('');
  const [reasonErr, setReasonErr] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [contacting, setContacting] = useState(false);

  const decision = useMemo(() => (job ? canApply(job, user) : { ok: false, reason: '' }), [job, user]);

  if (loading) return <PageLoader />;
  if (error) return <ErrorState message={error} onRetry={reload} />;
  if (!job) return null;

  // 「未确认个人信息处理告知」是可在申请弹窗内完成确认的软阻塞，不能因此禁用按钮
  const privacyBlock =
    job.permissions?.applyBlockedCode === PRIVACY_NOT_CONSENTED && job.status === 'open' && !isExpired(job);
  const applyOk = job.permissions ? job.permissions.canApply || privacyBlock : decision.ok;
  const applyReason =
    job.status === 'full'
      ? '该招聘已满员'
      : job.status === 'closed'
        ? '该招聘已关闭'
        : job.permissions?.applyBlockedReason || (decision.ok ? '' : decision.reason);

  const canEdit = job.permissions ? job.permissions.canEdit : can.editJob(user, job);
  const canDeleteOwn = job.permissions ? job.permissions.canDelete : can.deleteJob(user, job);
  const canClose = job.permissions ? job.permissions.canClose : false;
  const canViewApps = job.permissions ? job.permissions.canViewApplications : can.manageApps(user, job);
  const canGovern = job.permissions?.canGovernDelete ?? false;
  const isPublisher = !!user && user.id === job.publisher.id;
  const canContact = !!user && !!job.publisher.id && !isPublisher;
  // 删除提示需说明受影响范围：处理中 + 已接受会转为已失效
  const affectedApplications =
    (job.applicationCounts?.processing ?? 0) + (job.applicationCounts?.accepted ?? 0);

  const contactPublisher = async () => {
    if (!job.publisher.id) return;
    setContacting(true);
    try {
      const conversation = await repo.messages.openWith(job.publisher.id, { recruitmentId: job.id });
      navigate(`/messages/${conversation.id}`);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : '无法发起聊天');
    } finally {
      setContacting(false);
    }
  };

  const doClose = async () => {
    setBusy(true);
    try {
      await repo.jobs.close(job.id);
      toast.success('招聘已关闭，不再接受新申请');
      setCloseOpen(false);
      reload();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : '操作失败');
    } finally {
      setBusy(false);
    }
  };

  const doDelete = async () => {
    setBusy(true);
    try {
      await repo.jobs.remove(job.id);
      toast.success('招聘已删除，相关申请已失效');
      navigate('/jobs', { replace: true });
    } catch (err) {
      toast.error(err instanceof Error ? err.message : '删除失败');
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
      await repo.admin.governRemoveJob(job.id, reason);
      toast.success('招聘已删除，已通知发布者');
      setGovernOpen(false);
      navigate('/admin', { replace: true });
    } catch (e) {
      toast.error(e instanceof Error ? e.message : '操作失败');
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="page-shell py-8 sm:py-10">
      <Link
        to="/jobs"
        className="mb-4 inline-flex items-center gap-1 rounded-full border border-line bg-surface/85 px-3.5 py-1.5 text-sm text-ink2 transition-colors hover:border-[#93C5FD] hover:text-primary"
      >
        <ArrowLeft size={15} /> 返回招聘列表
      </Link>

      <div className="grid grid-cols-1 gap-5 lg:grid-cols-[minmax(0,1fr)_320px]">
        {/* 主体 */}
        <article className="panel overflow-hidden">
          <div className="relative overflow-hidden border-b border-line bg-gradient-to-r from-[#EFF6FF] via-[#E5F0FF] to-[#F7FAFF] px-6 py-6 sm:px-8">
            <CardRibbonDecor />
            <div className="relative z-10">
              <div className="flex items-start justify-between gap-3">
                <h1 className="min-w-0 flex-1 text-2xl font-bold leading-snug tracking-tight text-primary">
                  {job.title}
                </h1>
                <span className="shrink-0 pt-1">
                  <JobStatusBadge status={job.status} />
                </span>
              </div>

              <div className="mt-3 flex flex-wrap items-center gap-2">
                <JobTypeTag type={job.type} />
                {job.tags.map((t) => (
                  <TagTag key={t.id} tag={t} />
                ))}
                {job.isDeleted && (
                  <span className="rounded-full bg-danger-soft px-2.5 py-0.5 text-xs text-danger">已删除</span>
                )}
              </div>
            </div>
          </div>

          <div className="px-6 py-6 sm:px-8">
            <div className="grid grid-cols-1 gap-4 rounded-lg border border-[#DBEAFE] bg-gradient-to-r from-[#F4F8FF] to-[#ECF4FF]/70 px-5 py-4 sm:grid-cols-3">
              <InfoItem
                icon={<CalendarClock size={15} className="text-primary" />}
                label="截止时间"
                value={formatDateTime(job.deadline)}
                hint={`剩余 ${remainingTime(job.deadline)}`}
              />
              <InfoItem
                icon={<Users size={15} className="text-primary" />}
                label="计划人数"
                value={job.minHeadcount ? `${job.minHeadcount}–${job.maxHeadcount} 人` : `${job.maxHeadcount} 人`}
                hint={`已接受 ${job.acceptedCount} 人`}
              />
              <InfoItem
                icon={<Clock3 size={15} className="text-primary" />}
                label="发布时间"
                value={formatDateTime(job.createdAt)}
                hint={`更新于 ${formatDateTime(job.updatedAt)}`}
              />
            </div>

            <section className="mt-7">
              <h2 className="flex items-center gap-2 text-base font-semibold text-primary">
                <span className="h-4 w-1 rounded-full bg-primary" /> 需求描述
              </h2>
              <p className="mt-3 whitespace-pre-wrap text-[15px] leading-8 text-ink2">{job.description}</p>
            </section>

            {job.note && (
              <section className="mt-6 rounded-lg border border-[#BFDBFE] border-l-4 border-l-primary bg-primary-soft/60 px-5 py-4">
                <h2 className="text-sm font-semibold text-primary">发布者补充说明</h2>
                <p className="mt-2 whitespace-pre-wrap text-sm leading-7 text-ink2">{job.note}</p>
              </section>
            )}

            {job.announcementId && (
              <section className="mt-6">
                <Link
                  to={`/announcements/${job.announcementId}`}
                  className="inline-flex items-center gap-1.5 rounded-full border border-[#BFDBFE] bg-surface px-4 py-2 text-sm font-medium text-primary transition-colors hover:bg-primary-soft"
                >
                  <Megaphone size={15} /> 查看关联公告
                </Link>
              </section>
            )}
          </div>
        </article>

        {/* 侧栏 */}
        <aside className="flex flex-col gap-4">
          <div className="panel-tint px-5 py-5">
            <div className="flex items-center gap-3">
              <Avatar uid={job.publisher.id || null} name={job.publisher.name} size="md" />
              <div className="min-w-0">
                {job.publisher.id ? (
                  <Link
                    to={`/users/${job.publisher.id}?recruitment_id=${job.id}`}
                    className="block truncate text-sm font-semibold text-ink hover:text-primary"
                  >
                    {job.publisher.name}
                  </Link>
                ) : (
                  <p className="truncate text-sm font-semibold text-ink">{job.publisher.name}</p>
                )}
                {!job.publisher.cancelled && (
                  <p className="mt-0.5 flex items-center gap-1 text-xs text-ink2">
                    <UserRound size={12} /> {ROLE_LABEL[job.publisher.role]}
                  </p>
                )}
              </div>
            </div>

            <div className="mt-5">
              <QuotaProgress accepted={job.acceptedCount} total={job.maxHeadcount} />
            </div>

            {canContact && (
              <div className="mt-4 grid grid-cols-2 gap-2">
                <Link to={`/users/${job.publisher.id}?recruitment_id=${job.id}`}>
                  <Button variant="secondary" className="w-full bg-white">
                    个人主页
                  </Button>
                </Link>
                <Button variant="secondary" className="w-full bg-white" loading={contacting} onClick={contactPublisher}>
                  <MessageSquare size={15} /> 发消息
                </Button>
              </div>
            )}

            <div className="mt-5 border-t border-line pt-5">
              {job.myApplicationStatus && job.myApplicationStatus !== 'withdrawn' ? (
                <div className="rounded-md border border-[#BFDBFE] bg-primary-soft px-4 py-3 text-sm text-primary">
                  你已申请该招聘 · 当前状态「{APPLICATION_STATUS_LABEL[job.myApplicationStatus]}」
                  <Link
                    to="/me?tab=applications"
                    className="mt-1 block text-xs font-medium underline-offset-2 hover:underline"
                  >
                    查看我的申请记录
                  </Link>
                </div>
              ) : applyOk ? (
                <Button size="lg" className="w-full rounded-full" onClick={() => setApplyOpen(true)}>
                  提交申请
                </Button>
              ) : (
                <>
                  <Button size="lg" className="w-full rounded-full" disabled>
                    提交申请
                  </Button>
                  {applyReason && <p className="mt-2 text-center text-xs text-ink2">{applyReason}</p>}
                </>
              )}
            </div>
          </div>

          {/* 发布者管理区 */}
          {(isPublisher || canViewApps) && (
            <div className="panel px-5 py-5">
              <p className="text-sm font-semibold text-primary">发布者管理</p>
              <div className="mt-3 flex flex-col gap-2">
                {canViewApps && (
                  <Link to={`/jobs/${job.id}/applications`}>
                    <Button variant="secondary" className="w-full">
                      <Users size={15} /> 申请管理（{job.applicationCount}）
                    </Button>
                  </Link>
                )}
                {canEdit && (
                  <Link to={`/jobs/${job.id}/edit`}>
                    <Button variant="secondary" className="w-full">
                      <Pencil size={15} /> 编辑
                    </Button>
                  </Link>
                )}
                {canClose && (
                  <Button variant="secondary" className="w-full" onClick={() => setCloseOpen(true)}>
                    关闭招聘
                  </Button>
                )}
                {canDeleteOwn && (
                  <Button variant="danger-outline" className="w-full" onClick={() => setDeleteOpen(true)}>
                    <Trash2 size={15} /> 删除招聘
                  </Button>
                )}
                {!canEdit && !canClose && !canDeleteOwn && (
                  <p className="text-xs leading-relaxed text-muted">招聘已结束，不可编辑或关闭。</p>
                )}
              </div>
            </div>
          )}
        </aside>
      </div>

      {/* 管理员治理区（独立、红色、底部；SRS 2.3 要求与基础身份入口分离） */}
      {canGovern && (
        <section className="mt-5 rounded-lg border border-danger/25 border-l-4 border-l-danger bg-danger-soft/45 px-6 py-5">
          <h2 className="flex items-center gap-2 text-sm font-semibold text-danger">
            <ShieldAlert size={16} /> 管理员操作
          </h2>
          <p className="mt-1 text-xs leading-relaxed text-ink2">
            删除招聘需填写原因，并通知发布者。
          </p>
          <Button variant="danger" size="sm" className="mt-3" onClick={() => setGovernOpen(true)}>
            <Trash2 size={14} /> 管理员删除
          </Button>
        </section>
      )}

      <ApplyDialog job={job} open={applyOpen} onClose={() => setApplyOpen(false)} onSubmitted={reload} />

      <ConfirmDialog
        open={closeOpen}
        title="关闭招聘"
        description={`关闭后「${job.title}」不再接受新申请，已有申请可在关闭后 7 天内继续处理。`}
        confirmText="确认关闭"
        danger={false}
        loading={busy}
        onConfirm={doClose}
        onCancel={() => setCloseOpen(false)}
      />

      <ConfirmDialog
        open={deleteOpen}
        title="删除招聘"
        description={
          affectedApplications > 0
            ? `删除「${job.title}」不可恢复：当前有 ${affectedApplications} 份处理中或已接受的申请将变为已失效，并通知申请人。`
            : `删除「${job.title}」不可恢复：招聘将从列表移除，不能继续申请或处理。`
        }
        confirmText="确认删除"
        loading={busy}
        onConfirm={doDelete}
        onCancel={() => setDeleteOpen(false)}
      />

      <Modal
        open={governOpen}
        title="删除招聘"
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
            删除「{job.title}」并通知发布者，原因将写入审计日志。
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

function InfoItem({
  icon,
  label,
  value,
  hint,
}: {
  icon: ReactNode;
  label: string;
  value: string;
  hint?: string;
}) {
  return (
    <div className="flex flex-col gap-1">
      <span className="flex items-center gap-1.5 text-xs text-ink2">
        {icon}
        {label}
      </span>
      <span className="text-sm font-semibold text-ink">{value}</span>
      {hint && <span className="text-[11px] text-primary/75">{hint}</span>}
    </div>
  );
}
