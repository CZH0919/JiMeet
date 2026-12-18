import { ArrowLeft } from 'lucide-react';
import { Link } from 'react-router-dom';
import { PRIVACY_NOTICE } from '@/content/privacyNotice';
import { PrivacyNoticeContent } from '@/components/account/PrivacyNotice';
import { PageBanner } from '@/components/ui/PageBanner';

/** 个人信息处理告知独立页面：账号菜单、登录页与提示文案均可进入 */
export function PrivacyPage() {
  return (
    <div className="page-shell py-8 sm:py-10">
      <Link
        to="/"
        className="mb-4 inline-flex items-center gap-1 rounded-full border border-line bg-surface/85 px-3.5 py-1.5 text-sm text-ink2 transition-colors hover:border-[#93C5FD] hover:text-primary"
      >
        <ArrowLeft size={15} /> 返回首页
      </Link>

      <article className="panel overflow-hidden">
        <PageBanner
          variant="ribbons"
          title={PRIVACY_NOTICE.title}
          subtitle={`更新日期：${PRIVACY_NOTICE.updatedAt}`}
        />
        <div className="px-6 py-7 sm:px-9 sm:py-9">
          <PrivacyNoticeContent />
        </div>
      </article>
    </div>
  );
}
