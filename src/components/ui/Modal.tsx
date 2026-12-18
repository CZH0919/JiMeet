import { clsx } from 'clsx';
import { X } from 'lucide-react';
import type { ReactNode } from 'react';
import { useEffect, useRef } from 'react';

/**
 * 全局滚动锁：同一时刻可能有多个 Modal 叠加（例如审核详情上再打开驳回弹窗）。
 * 每层只记账，最后一个关闭时才恢复 body 原值，避免后关闭的弹窗把 `hidden` 写回。
 */
let lockCount = 0;
let originalOverflow = '';

function lockBodyScroll() {
  if (lockCount === 0) {
    originalOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
  }
  lockCount += 1;
}

function unlockBodyScroll() {
  if (lockCount === 0) return;
  lockCount -= 1;
  if (lockCount === 0) {
    document.body.style.overflow = originalOverflow;
  }
}

interface ModalProps {
  open: boolean;
  title?: ReactNode;
  description?: string;
  onClose: () => void;
  children: ReactNode;
  footer?: ReactNode;
  width?: string;
  /** 内容区样式：预览类弹窗可关掉内部滚动，让内容自己决定高度 */
  bodyClassName?: string;
}

export function Modal({
  open,
  title,
  description,
  onClose,
  children,
  footer,
  width = 'max-w-lg',
  bodyClassName = 'max-h-[70vh] overflow-y-auto px-6 py-5',
}: ModalProps) {
  // onClose 常以内联箭头函数传入：用 ref 保持最新值，避免它变化时反复加锁/解锁
  const onCloseRef = useRef(onClose);
  useEffect(() => {
    onCloseRef.current = onClose;
  }, [onClose]);

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && onCloseRef.current();
    window.addEventListener('keydown', onKey);
    lockBodyScroll();
    return () => {
      window.removeEventListener('keydown', onKey);
      unlockBodyScroll();
    };
  }, [open]);

  if (!open) return null;

  return (
    <div className="fixed inset-0 z-[60] flex items-center justify-center p-4">
      <div className="absolute inset-0 bg-ink/35 backdrop-blur-[2px]" onClick={onClose} />
      <div className={clsx('relative w-full animate-fade-in rounded-lg bg-surface shadow-pop', width)}>
        {title && (
          <div className="flex items-start justify-between gap-4 border-b border-line px-6 py-4">
            <div>
              <h3 className="text-base font-semibold text-ink">{title}</h3>
              {description && <p className="mt-1 text-xs leading-relaxed text-ink2">{description}</p>}
            </div>
            <button
              onClick={onClose}
              className="-mr-1 rounded-md p-1.5 text-muted transition-colors hover:bg-muted-soft hover:text-ink"
              aria-label="关闭"
            >
              <X size={18} />
            </button>
          </div>
        )}
        <div className={bodyClassName}>{children}</div>
        {footer && (
          <div className="flex flex-wrap justify-end gap-3 border-t border-line px-6 py-4">{footer}</div>
        )}
      </div>
    </div>
  );
}
