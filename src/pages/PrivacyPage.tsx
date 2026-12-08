import { ArrowLeft } from 'lucide-react';
import { Link } from 'react-router-dom';
import { PRIVACY_NOTICE } from '@/content/privacyNotice';
import { PrivacyNoticeContent } from '@/components/account/PrivacyNotice';

/** 个人信息处理告知独立页面：账号菜单、登录页与提示文案均可进入 */
export function PrivacyPage() {
  return (
    <div className="page-shell py-8 sm:py-10">
      <Link
        to="/"
        className="mb-4 inline-flex items-center gap-1 text-sm text-ink2 transition-colors hover:text-ink"
      >
        <ArrowLeft size={15} /> 返回首页
      </Link>

      <article className="panel px-6 py-7 sm:px-9 sm:py-9">
        <h1 className="text-xl font-bold text-ink">{PRIVACY_NOTICE.title}</h1>
        <p className="mt-1 text-xs text-muted">更新日期：{PRIVACY_NOTICE.updatedAt}</p>
        <div className="mt-6 border-t border-line pt-6">
          <PrivacyNoticeContent />
        </div>
      </article>
    </div>
  );
}
