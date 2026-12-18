import {
  Briefcase,
  Camera,
  ClipboardList,
  Download,
  FileText,
  Inbox,
  Megaphone,
  Pencil,
  Plus,
  Send,
  ShieldCheck,
  Trash2,
  Users,
} from 'lucide-react';
import { useMemo, useState } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import { clsx } from 'clsx';
import type { AnnouncementSubmission, Application, Job } from '@/domain/models';
import { repo } from '@/data';
import { fetchAllPages } from '@/data/fetchAll';
import { useAsync } from '@/features/useAsync';
import { useAuth } from '@/features/useAuth';
import { formatDate, formatDateTime } from '@/domain/format';
import { APPLICATION_STATUS_LABEL, ROLE_LABEL, TIME_KIND_LABEL } from '@/domain/labels';
import { validateNickname } from '@/domain/validation';
import { ApplicationStatusBadge, JobStatusBadge, SubmissionStatusBadge } from '@/components/ui/StatusBadge';
import { QuotaProgress } from '@/components/job/QuotaProgress';
import { Button } from '@/components/ui/Button';
import { CardRibbonDecor } from '@/components/ui/PageBanner';
import { ConfirmDialog } from '@/components/ui/ConfirmDialog';
import { Field, Input } from '@/components/ui/Field';
import { Modal } from '@/components/ui/Modal';
import { Avatar } from '@/components/account/Avatar';
import { AvatarDialog } from '@/components/account/AvatarDialog';
import { PrivacyNoticeButton } from '@/components/account/PrivacyNotice';
import { EditApplicationDialog } from '@/components/application/EditApplicationDialog';
import { ResumePreview } from '@/components/application/ResumePreview';
import { EmptyState, ErrorState, PageLoader } from '@/components/ui/Feedback';
import { toast } from '@/stores/toast';

type Tab = 'mine' | 'received' | 'applications' | 'submissions';

const TABS: { key: Tab; label: string; icon: typeof Briefcase }[] = [
  { key: 'mine', label: '我发布的招聘', icon: Briefcase },
  { key: 'received', label: '待处理申请', icon: Inbox },
  { key: 'applications', label: '我提交的申请', icon: Send },
  { key: 'submissions', label: '我的投稿', icon: Megaphone },
];

export function ProfilePage() {
  const { user, consentPrivacy, updateNickname } = useAuth();
  const navigate = useNavigate();
  const [params, setParams] = useSearchParams();
  const tab = (params.get('tab') as Tab | null) ?? 'mine';
  const highlight = params.get('highlight');
  const setTab = (next: Tab) =>
    setParams(next === 'mine' ? {} : { tab: next }, { replace: true });

  const myJobs = useAsync(
    () => fetchAllPages((p, s) => repo.jobs.listMine({ type: 'all', page: p, pageSize: s })),
    [user?.id],
  );
  const myApps = useAsync(
    () => fetchAllPages((p, s) => repo.applications.listMine({ page: p, pageSize: s })),
    [user?.id],
  );
  const mySubmissions = useAsync(
    () =>
      tab === 'submissions'
        ? fetchAllPages((p, s) => repo.announcements.listMineSubmissions({ page: p, pageSize: s }))
        : Promise.resolve([] as AnnouncementSubmission[]),
    [tab, user?.id],
  );

  // 收到的待处理申请：聚合本人每条招聘下的 processing 申请（后端无跨招聘聚合接口）
  const received = useAsync(async () => {
    if (tab !== 'received' || !myJobs.data) return [];
    const pages = await Promise.all(
      myJobs.data.map((job) =>
        fetchAllPages((p, s) =>
          repo.applications.listForJob(job.id, { page: p, pageSize: s, status: 'processing' }),
        ),
      ),
    );
    return myJobs.data.flatMap((job, i) => pages[i].map((app) => ({ job, app })));
  }, [tab, myJobs.data]);

  const [withdrawTarget, setWithdrawTarget] = useState<Application | null>(null);
  const [editTarget, setEditTarget] = useState<Application | null>(null);
  const [previewTarget, setPreviewTarget] = useState<Application | null>(null);
  const [busy, setBusy] = useState(false);
  const [avatarOpen, setAvatarOpen] = useState(false);
  const [nickOpen, setNickOpen] = useState(false);
  const [nickname, setNickname] = useState(user?.name ?? '');
  const [nickErr, setNickErr] = useState<string | null>(null);

  const counts = useMemo(
    () => ({
      jobs: myJobs.data?.length ?? 0,
      apps: myApps.data?.length ?? 0,
    }),
    [myJobs.data, myApps.data],
  );

  if (!user) return null;

  const doWithdraw = async () => {
    if (!withdrawTarget) return;
    setBusy(true);
    try {
      await repo.applications.withdraw(withdrawTarget.id);
      toast.success('已撤回申请，发布者不再可查看你的简历');
      setWithdrawTarget(null);
      await myApps.reload();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : '撤回失败');
    } finally {
      setBusy(false);
    }
  };

  const openEdit = async (app: Application) => {
    try {
      // 列表接口不返回 note，修改前先取详情，避免把说明清空
      const detail = await repo.applications.detail(app.id);
      setEditTarget(detail);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : '加载申请详情失败');
    }
  };

  const saveNickname = async () => {
    const err = validateNickname(nickname);
    setNickErr(err);
    if (err) return;
    try {
      await updateNickname(nickname);
      setNickOpen(false);
    } catch (err2) {
      toast.error(err2 instanceof Error ? err2.message : '保存失败');
    }
  };

  return (
    <div className="page-shell py-8 sm:py-10">
      {/* 个人信息卡（右侧带蓝调丝带底纹） */}
      <section className="panel relative flex flex-col gap-5 overflow-hidden px-6 py-6 sm:flex-row sm:items-center">
        <CardRibbonDecor />

        <div className="relative z-10 mx-auto shrink-0 sm:mx-0">
          <Avatar uid={user.id} name={user.name} avatar={user.avatar} size="lg" />
          <button
            type="button"
            onClick={() => setAvatarOpen(true)}
            aria-label="更换头像"
            title="更换头像"
            className="absolute -bottom-1 -right-1 flex h-7 w-7 items-center justify-center rounded-full border border-[#BFDBFE] bg-surface text-primary shadow-card transition-colors hover:bg-primary-soft"
          >
            <Camera size={14} />
          </button>
        </div>

        <div className="relative z-10 min-w-0 flex-1">
          <div className="flex flex-wrap items-center gap-2">
            <span className="text-lg font-semibold text-ink">{user.name}</span>
            <span className="rounded-full bg-primary-soft px-2.5 py-0.5 text-xs font-medium text-primary">
              {ROLE_LABEL[user.role]}
            </span>
            {user.isAdmin && (
              <span className="flex items-center gap-1 rounded-full bg-danger-soft px-2.5 py-0.5 text-xs text-danger">
                <ShieldCheck size={13} /> 管理员
              </span>
            )}
            <button
              onClick={() => {
                setNickname(user.name);
                setNickErr(null);
                setNickOpen(true);
              }}
              className="inline-flex items-center gap-1 rounded-full border border-[#BFDBFE] bg-white/90 px-2.5 py-0.5 text-xs font-medium text-primary transition-colors hover:bg-primary-soft"
            >
              <Pencil size={12} /> 修改昵称
            </button>
          </div>
          <p className="mt-1 flex flex-wrap items-center gap-x-3 text-sm text-ink2">
            {user.realName && <span>姓名：{user.realName}</span>}
            <span className="truncate">{user.email}</span>
          </p>
        </div>

        <Button className="relative z-10 shrink-0" onClick={() => navigate('/jobs/new')}>
          <Plus size={15} /> 发布招聘
        </Button>
      </section>

      {/* 未确认个人信息处理告知提醒（蓝调渐变 + 左侧深蓝粗竖条） */}
      {!user.privacyConsented && (
        <div className="mt-4 flex flex-col gap-3 rounded-lg border border-[#BFDBFE] border-l-4 border-l-primary bg-gradient-to-r from-[#EFF6FF] to-[#DFECFF]/75 px-5 py-4 shadow-card sm:flex-row sm:items-center sm:justify-between">
          <p className="text-sm leading-relaxed text-ink">
            确认<PrivacyNoticeButton />后方可投递简历。
          </p>
          <Button
            size="sm"
            variant="secondary"
            className="shrink-0 bg-white"
            onClick={() => void consentPrivacy()}
          >
            我已阅读并确认
          </Button>
        </div>
      )}

      {/* 概览双卡（蓝调边框 + 右下角水印图标） */}
      <div className="mt-4 grid grid-cols-2 gap-3">
        <div className="panel-tint relative overflow-hidden px-5 py-4">
          <p className="text-xs text-ink2">我发布的招聘</p>
          <p className="mt-1 text-xl font-bold text-primary">{counts.jobs}</p>
          <Briefcase
            aria-hidden="true"
            className="pointer-events-none absolute -bottom-2 right-3 h-14 w-14 text-[#93C5FD]/40"
            strokeWidth={1.4}
          />
        </div>
        <div className="panel-tint relative overflow-hidden px-5 py-4">
          <p className="text-xs text-ink2">我提交的申请</p>
          <p className="mt-1 text-xl font-bold text-primary">{counts.apps}</p>
          <ClipboardList
            aria-hidden="true"
            className="pointer-events-none absolute -bottom-2 right-3 h-14 w-14 text-[#93C5FD]/40"
            strokeWidth={1.4}
          />
        </div>
      </div>

      {/* 管理员入口：与基础身份功能分开（SRS 2.3） */}
      {user.isAdmin && (
        <div className="mt-4 flex flex-col gap-3 rounded-lg border border-danger/25 border-l-4 border-l-danger bg-danger-soft/45 px-5 py-4 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <p className="text-sm font-semibold text-danger">管理员功能</p>
            <p className="mt-0.5 text-xs text-ink2">发布公告，或删除不合规内容。</p>
          </div>
          <div className="flex shrink-0 flex-wrap gap-2">
            <Link to="/announcements/new">
              <Button size="sm" variant="secondary">
                发布公告
              </Button>
            </Link>
            <Link to="/admin">
              <Button size="sm" variant="danger-outline">
                内容管理
              </Button>
            </Link>
          </div>
        </div>
      )}

      {/* Tabs 与内容区合并进同一张白色大卡片 */}
      <section className="panel mt-5 overflow-hidden">
        <div className="flex flex-wrap gap-1 border-b border-line px-4 pt-1">
          {TABS.map(({ key, label, icon: Icon }) => (
            <button
              key={key}
              onClick={() => setTab(key)}
              className={clsx(
                '-mb-px flex items-center gap-1.5 border-b-2 px-4 py-3 text-sm transition-colors',
                tab === key
                  ? 'border-primary font-semibold text-primary'
                  : 'border-transparent text-ink2 hover:text-primary',
              )}
            >
              <Icon size={15} /> {label}
            </button>
          ))}
        </div>

        <div className="p-5 sm:p-6">
          {tab === 'mine' && (
            <MineJobsTab
              loading={myJobs.loading}
              error={myJobs.error}
              jobs={myJobs.data ?? []}
              reload={myJobs.reload}
            />
          )}

          {tab === 'received' && (
            <ReceivedTab
              loading={myJobs.loading || received.loading}
              error={received.error}
              items={received.data ?? []}
              reload={received.reload}
            />
          )}

          {tab === 'applications' && (
            <MyApplicationsTab
              loading={myApps.loading}
              error={myApps.error}
              apps={myApps.data ?? []}
              onWithdraw={setWithdrawTarget}
              onEdit={(a) => void openEdit(a)}
              onPreview={setPreviewTarget}
              reload={myApps.reload}
            />
          )}

          {tab === 'submissions' && (
            <MySubmissionsTab
              loading={mySubmissions.loading}
              error={mySubmissions.error}
              items={mySubmissions.data ?? []}
              highlightId={highlight}
              reload={mySubmissions.reload}
            />
          )}
        </div>
      </section>

      <ConfirmDialog
        open={!!withdrawTarget}
        title="撤回申请"
        description={`撤回后「${withdrawTarget?.jobTitle}」的发布者将不再看到你的简历与补充说明，之后可重新申请。`}
        confirmText="确认撤回"
        danger={false}
        loading={busy}
        onConfirm={doWithdraw}
        onCancel={() => setWithdrawTarget(null)}
      />

      {editTarget && (
        <EditApplicationDialog
          app={editTarget}
          open={!!editTarget}
          onClose={() => setEditTarget(null)}
          onSubmitted={() => void myApps.reload()}
        />
      )}

      <Modal
        open={nickOpen}
        title="修改昵称"
        onClose={() => setNickOpen(false)}
        footer={
          <>
            <Button variant="secondary" onClick={() => setNickOpen(false)}>
              取消
            </Button>
            <Button onClick={saveNickname}>保存</Button>
          </>
        }
      >
        <Field label="昵称" required error={nickErr ?? undefined} hint="1～32 字，展示给其他用户">
          <Input
            value={nickname}
            onChange={(e) => {
              setNickname(e.target.value);
              setNickErr(null);
            }}
            maxLength={32}
            invalid={!!nickErr}
          />
        </Field>
      </Modal>

      <Modal
        open={!!previewTarget && !!previewTarget.resume}
        title="我的简历"
        description={previewTarget?.resume?.fileName}
        onClose={() => setPreviewTarget(null)}
        width="max-w-3xl"
        bodyClassName="max-h-[76vh] overflow-y-auto px-6 py-5"
        footer={
          <Button variant="secondary" onClick={() => setPreviewTarget(null)}>
            关闭
          </Button>
        }
      >
        {previewTarget?.resume && (
          <ResumePreview
            applicationId={previewTarget.id}
            file={previewTarget.resume}
            canDownload={previewTarget.canDownloadResume}
          />
        )}
      </Modal>

      <AvatarDialog open={avatarOpen} onClose={() => setAvatarOpen(false)} />
    </div>
  );
}

/* ------------------------------- 我发布的招聘 ------------------------------- */

function MineJobsTab({
  loading,
  error,
  jobs,
  reload,
}: {
  loading: boolean;
  error: string | null;
  jobs: Job[];
  reload: () => void;
}) {
  const navigate = useNavigate();
  const [deleteTarget, setDeleteTarget] = useState<{ job: Job; affected: number } | null>(null);
  const [busy, setBusy] = useState(false);

  if (loading) return <PageLoader />;
  if (error) return <ErrorState message={error} onRetry={reload} />;
  if (jobs.length === 0) {
    return (
      <EmptyState
        title="你还没有发布过招聘"
        action={
          <Link to="/jobs/new">
            <Button size="sm" variant="solid">
              去发布
            </Button>
          </Link>
        }
      />
    );
  }

  const askDelete = async (job: Job) => {
    // 列表摘要不含申请计数，删除前取详情以便提示受影响范围
    try {
      const detail = await repo.jobs.detail(job.id);
      const counts = detail.applicationCounts;
      setDeleteTarget({
        job,
        affected: (counts?.processing ?? 0) + (counts?.accepted ?? 0),
      });
    } catch {
      setDeleteTarget({ job, affected: 0 });
    }
  };

  const doDelete = async () => {
    if (!deleteTarget) return;
    setBusy(true);
    try {
      await repo.jobs.remove(deleteTarget.job.id);
      toast.success('招聘已删除，相关申请已失效');
      setDeleteTarget(null);
      reload();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : '删除失败');
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="flex flex-col gap-3">
      <p className="text-xs text-ink2">进行中的招聘可编辑或删除。</p>
      {jobs.map((job) => (
        <div
          key={job.id}
          className="list-row flex flex-col gap-3 border-l-[3px] border-l-primary px-5 py-4 sm:flex-row sm:items-center"
        >
          <div className="flex min-w-0 flex-1 flex-col gap-2">
            <div className="flex flex-wrap items-center gap-2">
              <Link to={`/jobs/${job.id}`} className="text-sm font-semibold text-ink hover:text-primary">
                {job.title}
              </Link>
              <JobStatusBadge status={job.status} />
            </div>
            <div className="max-w-[260px]">
              <QuotaProgress accepted={job.acceptedCount} total={job.maxHeadcount} showLabel={false} />
            </div>
            <p className="text-xs text-ink2">
              截止 {formatDate(job.deadline)} · 已接受 {job.acceptedCount} / {job.maxHeadcount} 人 · 发布{' '}
              {formatDate(job.createdAt)}
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <Link to={`/jobs/${job.id}/applications`}>
              <Button size="sm" variant="secondary">
                <Users size={14} /> 申请管理
              </Button>
            </Link>
            {job.status === 'open' && (
              <Button size="sm" variant="secondary" onClick={() => navigate(`/jobs/${job.id}/edit`)}>
                <Pencil size={14} /> 编辑
              </Button>
            )}
            {job.status === 'open' && (
              <Button
                size="sm"
                variant="secondary"
                onClick={async () => {
                  try {
                    await repo.jobs.close(job.id);
                    toast.success('招聘已关闭');
                    reload();
                  } catch (err) {
                    toast.error(err instanceof Error ? err.message : '关闭失败');
                  }
                }}
              >
                关闭
              </Button>
            )}
            {job.status === 'open' && (
              <Button size="sm" variant="danger-outline" onClick={() => void askDelete(job)}>
                <Trash2 size={14} /> 删除
              </Button>
            )}
          </div>
        </div>
      ))}

      <ConfirmDialog
        open={!!deleteTarget}
        title="删除招聘"
        description={
          (deleteTarget?.affected ?? 0) > 0
            ? `删除「${deleteTarget?.job.title}」不可恢复：当前有 ${deleteTarget?.affected} 份处理中或已接受的申请将变为已失效，并通知申请人。`
            : `删除「${deleteTarget?.job.title}」不可恢复：招聘将从列表移除，不能继续申请或处理。`
        }
        confirmText="确认删除"
        loading={busy}
        onConfirm={doDelete}
        onCancel={() => setDeleteTarget(null)}
      />
    </div>
  );
}

/* -------------------------------- 收到的申请 -------------------------------- */

function ReceivedTab({
  loading,
  error,
  items,
  reload,
}: {
  loading: boolean;
  error: string | null;
  items: { job: Job; app: Application }[];
  reload: () => void;
}) {
  if (loading) return <PageLoader />;
  if (error) return <ErrorState message={error} onRetry={reload} />;
  if (items.length === 0) {
    return <EmptyState title="暂无待处理的申请" />;
  }

  return (
    <div className="flex flex-col gap-3">
      {items.map(({ job, app }) => (
        <div
          key={app.id}
          className="list-row flex flex-col gap-3 border-l-[3px] border-l-primary px-5 py-4 sm:flex-row sm:items-center"
        >
          <div className="min-w-0 flex-1">
            <div className="flex flex-wrap items-center gap-2">
              <Avatar uid={app.applicant.id || null} name={app.applicant.name} size="xs" />
              <span className="text-sm font-semibold text-ink">{app.applicant.name}</span>
              {!app.applicant.cancelled && (
                <span className="rounded-full bg-primary-soft px-2 py-0.5 text-xs text-primary">
                  {ROLE_LABEL[app.applicant.role]}
                </span>
              )}
              {app.modified && (
                <span className="inline-flex items-center gap-1 rounded-full bg-warning-soft px-2 py-0.5 text-xs text-warning">
                  <span className="h-1.5 w-1.5 rounded-full bg-warning" /> 已修改
                </span>
              )}
            </div>
            <p className="mt-1 truncate text-xs text-ink2">
              申请「{job.title}」· {formatDateTime(app.createdAt)}
            </p>
          </div>
          <Link to={`/jobs/${job.id}/applications`}>
            <Button size="sm" variant="secondary">
              处理申请
            </Button>
          </Link>
        </div>
      ))}
    </div>
  );
}

/* ------------------------------- 我提交的申请 ------------------------------- */

function MyApplicationsTab({
  loading,
  error,
  apps,
  onWithdraw,
  onEdit,
  onPreview,
  reload,
}: {
  loading: boolean;
  error: string | null;
  apps: Application[];
  onWithdraw: (a: Application) => void;
  onEdit: (a: Application) => void;
  onPreview: (a: Application) => void;
  reload: () => void;
}) {
  if (loading) return <PageLoader />;
  if (error) return <ErrorState message={error} onRetry={reload} />;
  if (apps.length === 0) {
    return (
      <EmptyState
        title="你还没有提交过申请"
        action={
          <Link to="/jobs">
            <Button size="sm" variant="solid">
              浏览招聘
            </Button>
          </Link>
        }
      />
    );
  }

  return (
    <div className="flex flex-col gap-3">
      <p className="text-xs text-ink2">处理中的申请可修改或撤回。</p>
      {apps.map((app) => (
        <div
          key={app.id}
          className="list-row flex flex-col gap-3 border-l-[3px] border-l-primary px-5 py-4 sm:flex-row sm:items-center"
        >
          <div className="min-w-0 flex-1">
            <div className="flex flex-wrap items-center gap-2">
              {app.jobDeleted ? (
                <span className="text-sm font-semibold text-ink">{app.jobTitle}</span>
              ) : (
                <Link to={`/jobs/${app.jobId}`} className="text-sm font-semibold text-ink hover:text-primary">
                  {app.jobTitle}
                </Link>
              )}
              <ApplicationStatusBadge status={app.status} />
              {app.jobDeleted && (
                <span className="rounded-full bg-muted-soft px-2 py-0.5 text-xs text-muted">招聘已删除</span>
              )}
            </div>
            <p className="mt-1 text-xs text-ink2">
              提交于 {formatDateTime(app.createdAt)}
              {app.decidedAt && ` · 处理于 ${formatDateTime(app.decidedAt)}`}
            </p>
            {app.status === 'invalid' && (
              <p className="mt-1 text-xs text-muted">招聘已删除，申请已失效；仍可查看或下载本人简历。</p>
            )}
          </div>
          <div className="flex flex-wrap items-center gap-2">
            {app.resume && (
              <Button size="sm" variant="secondary" onClick={() => onPreview(app)}>
                <FileText size={14} /> 查看简历
              </Button>
            )}
            {app.canModify && (
              <Button size="sm" variant="secondary" onClick={() => onEdit(app)}>
                <Pencil size={14} /> 修改申请
              </Button>
            )}
            {app.canWithdraw && (
              <Button size="sm" variant="danger-outline" onClick={() => onWithdraw(app)}>
                撤回
              </Button>
            )}
            {app.canDownloadResume && app.resume && (
              <Button
                size="sm"
                variant="ghost"
                onClick={async () => {
                  try {
                    await repo.applications.downloadResume(app.id);
                  } catch (err) {
                    toast.error(err instanceof Error ? err.message : '下载失败');
                  }
                }}
              >
                <Download size={14} /> 下载
              </Button>
            )}
            {!app.canModify && !app.canWithdraw && (
              <span className="text-xs text-muted">{APPLICATION_STATUS_LABEL[app.status]}</span>
            )}
          </div>
        </div>
      ))}
    </div>
  );
}

/* -------------------------------- 我的投稿 -------------------------------- */

function MySubmissionsTab({
  loading,
  error,
  items,
  highlightId,
  reload,
}: {
  loading: boolean;
  error: string | null;
  items: AnnouncementSubmission[];
  highlightId: string | null;
  reload: () => void;
}) {
  if (loading) return <PageLoader />;
  if (error) return <ErrorState message={error} onRetry={reload} />;
  if (items.length === 0) {
    return (
      <EmptyState
        title="你还没有投稿过公告"
        description="投稿需管理员审核，通过后展示在首页。"
        action={
          <Link to="/announcements/new">
            <Button size="sm" variant="solid">
              去投稿
            </Button>
          </Link>
        }
      />
    );
  }

  return (
    <div className="flex flex-col gap-3">
      <p className="text-xs text-ink2">提交后不可改稿或撤回；驳回会附管理员填写的理由。</p>
      {items.map((s) => (
        <div
          key={s.id}
          className={clsx(
            'list-row flex flex-col gap-2 border-l-[3px] border-l-primary px-5 py-4',
            highlightId === s.id && 'ring-2 ring-primary/35',
          )}
        >
          <div className="flex flex-wrap items-center gap-2">
            <span className="text-sm font-semibold text-ink">{s.title}</span>
            <SubmissionStatusBadge status={s.status} />
            <span className="rounded-full bg-primary-soft px-2.5 py-0.5 text-xs font-medium text-primary">
              {TIME_KIND_LABEL[s.timeKind]} {formatDateTime(s.eventAt)}
            </span>
          </div>
          <p className="line-clamp-2 text-xs leading-relaxed text-muted">{s.content}</p>
          <p className="text-xs text-ink2">
            提交于 {formatDateTime(s.submittedAt)}
            {s.reviewedAt && ` · 审核于 ${formatDateTime(s.reviewedAt)}`}
          </p>
          {s.status === 'rejected' && s.rejectReason && (
            <p className="rounded-md bg-danger-soft px-3.5 py-2.5 text-xs leading-relaxed text-danger">
              驳回理由：{s.rejectReason}
            </p>
          )}
          {s.status === 'approved' && s.announcementId && (
            <Link
              to={`/announcements/${s.announcementId}`}
              className="text-xs font-medium text-primary hover:underline"
            >
              查看已发布的公告
            </Link>
          )}
        </div>
      ))}
    </div>
  );
}
