import { useState } from 'react';
import { createPortal } from 'react-dom';
import { clsx } from 'clsx';
import { PRIVACY_NOTICE } from '@/content/privacyNotice';
import { Button } from '@/components/ui/Button';
import { Modal } from '@/components/ui/Modal';

/** 个人信息处理告知正文：页面与弹窗共用，保证只有一份文本 */
export function PrivacyNoticeContent() {
  return (
    <div className="flex flex-col gap-5 text-sm leading-7 text-ink2">
      <p className="rounded-md bg-page px-4 py-3 text-[13px] leading-relaxed">
        {PRIVACY_NOTICE.summary}
      </p>
      {PRIVACY_NOTICE.sections.map((section) => (
        <section key={section.title}>
          <h2 className="text-sm font-semibold text-ink">{section.title}</h2>
          {section.paragraphs?.map((text) => (
            <p key={text} className="mt-2">
              {text}
            </p>
          ))}
          {section.bullets && (
            <ul className="mt-2 flex flex-col gap-1.5">
              {section.bullets.map((text) => (
                <li key={text} className="flex gap-2">
                  <span className="mt-2.5 h-1.5 w-1.5 shrink-0 rounded-full bg-primary/60" />
                  <span>{text}</span>
                </li>
              ))}
            </ul>
          )}
        </section>
      ))}
    </div>
  );
}

export function PrivacyNoticeDialog({ open, onClose }: { open: boolean; onClose: () => void }) {
  if (!open) return null;

  return createPortal(
    <Modal
      open={open}
      title={PRIVACY_NOTICE.title}
      description={`更新日期：${PRIVACY_NOTICE.updatedAt}`}
      onClose={onClose}
      width="max-w-3xl"
      bodyClassName="max-h-[70vh] overflow-y-auto px-6 py-5"
      footer={
        <Button onClick={onClose}>我知道了</Button>
      }
    >
      <PrivacyNoticeContent />
    </Modal>,
    document.body,
  );
}

/** 可点击的《个人信息处理告知》：自带弹窗，可放在任意提示文案中 */
export function PrivacyNoticeButton({ className }: { className?: string }) {
  const [open, setOpen] = useState(false);

  return (
    <>
      <button
        type="button"
        onClick={(e) => {
          e.preventDefault();
          e.stopPropagation();
          setOpen(true);
        }}
        className={clsx(
          'font-medium text-primary underline-offset-2 transition-colors hover:underline',
          className,
        )}
      >
        《个人信息处理告知》
      </button>
      <PrivacyNoticeDialog open={open} onClose={() => setOpen(false)} />
    </>
  );
}
