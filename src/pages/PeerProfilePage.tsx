import { ArrowLeft, MessageSquare, UserRound } from 'lucide-react';
import { useState } from 'react';
import { Link, useNavigate, useParams, useSearchParams } from 'react-router-dom';
import { repo } from '@/data';
import { useAsync } from '@/features/useAsync';
import { ROLE_LABEL } from '@/domain/labels';
import { Button } from '@/components/ui/Button';
import { CardRibbonDecor } from '@/components/ui/PageBanner';
import { Avatar } from '@/components/account/Avatar';
import { ErrorState, InfoBanner, PageLoader } from '@/components/ui/Feedback';
import { toast } from '@/stores/toast';

/**
 * 对方主页（GET /users/{uid}）：只展示公开编号、昵称、师生身份与聊天入口。
 * 首次联系须从招聘详情（recruitment_id）或申请列表（application_id）进入，
 * 打开主页不会创建会话。
 */
export function PeerProfilePage() {
  const { uid } = useParams<{ uid: string }>();
  const [params] = useSearchParams();
  const navigate = useNavigate();
  const recruitmentId = params.get('recruitment_id') ?? undefined;
  const applicationId = params.get('application_id') ?? undefined;

  const profile = useAsync(
    () => repo.users.getPeer(uid!, { recruitmentId, applicationId }),
    [uid, recruitmentId, applicationId],
  );

  const [opening, setOpening] = useState(false);

  if (profile.loading) return <PageLoader />;
  if (profile.error) {
    return (
      <div className="page-shell py-10">
        <ErrorState message={profile.error} onRetry={profile.reload} />
        <p className="mt-3 text-center text-xs text-muted">
          首次联系请从招聘详情或申请列表进入对方主页。
        </p>
      </div>
    );
  }
  if (!profile.data) return null;

  const peer = profile.data;

  const openChat = async () => {
    if (!uid) return;
    setOpening(true);
    try {
      const conversation = await repo.messages.openWith(uid, { recruitmentId, applicationId });
      navigate(`/messages/${conversation.id}`);
    } catch (e) {
      toast.error(e instanceof Error ? e.message : '无法发起聊天');
    } finally {
      setOpening(false);
    }
  };

  return (
    <div className="page-shell py-8 sm:py-10">
      <button
        onClick={() => navigate(-1)}
        className="mb-4 inline-flex items-center gap-1 rounded-full border border-line bg-surface/85 px-3.5 py-1.5 text-sm text-ink2 transition-colors hover:border-[#93C5FD] hover:text-primary"
      >
        <ArrowLeft size={15} /> 返回
      </button>

      <section className="panel relative flex flex-col gap-5 overflow-hidden px-6 py-7 sm:flex-row sm:items-center sm:px-8">
        <CardRibbonDecor />

        <Avatar
          uid={peer.uid}
          name={peer.nickname}
          size="xl"
          className="relative z-10 mx-auto sm:mx-0"
        />
        <div className="relative z-10 min-w-0 flex-1 text-center sm:text-left">
          <div className="flex flex-wrap items-center justify-center gap-2 sm:justify-start">
            <h1 className="truncate text-xl font-bold text-primary">{peer.nickname}</h1>
            <span className="inline-flex items-center gap-1 rounded-full bg-primary-soft px-2.5 py-0.5 text-xs font-medium text-primary">
              <UserRound size={12} /> {ROLE_LABEL[peer.role]}
            </span>
          </div>
          <p className="mt-2 break-all text-xs leading-relaxed text-ink2">
            公开编号 <span className="font-mono text-ink">{peer.uid}</span>
          </p>
        </div>
        <div className="relative z-10 flex w-full shrink-0 flex-col gap-2 sm:w-44">
          {peer.conversationId ? (
            <Link to={`/messages/${peer.conversationId}`} className="w-full">
              <Button size="lg" className="w-full rounded-full">
                <MessageSquare size={16} /> 继续聊天
              </Button>
            </Link>
          ) : peer.canChat ? (
            <Button size="lg" className="w-full rounded-full" loading={opening} onClick={openChat}>
              <MessageSquare size={16} /> 发消息
            </Button>
          ) : (
            <Button size="lg" className="w-full rounded-full" disabled>
              暂不可联系
            </Button>
          )}
        </div>
      </section>

      <div className="mt-4">
        <InfoBanner>聊天内容仅双方可见，请勿发送敏感信息。</InfoBanner>
      </div>
    </div>
  );
}
