import { clsx } from 'clsx';
import type { ReactNode } from 'react';

type BannerVariant = 'waves' | 'arches' | 'ribbons' | 'mesh';

interface PageBannerProps {
  title: ReactNode;
  subtitle?: ReactNode;
  actions?: ReactNode;
  variant?: BannerVariant;
  className?: string;
}

/**
 * 统一的蓝调渐变 Banner 头图：
 * 通过 variant 为不同频道提供同风格但略有变化的白色流线/拱门线条纹理。
 */
export function PageBanner({
  title,
  subtitle,
  actions,
  variant = 'arches',
  className,
}: PageBannerProps) {
  return (
    <div
      className={clsx(
        'page-banner-bg relative overflow-hidden px-6 py-6 sm:px-9 sm:py-7',
        className,
      )}
    >
      <BannerLineArt variant={variant} />
      <div className="relative z-10 flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div className="min-w-0">
          <div className="text-[24px] font-bold leading-tight tracking-tight text-primary sm:text-[28px]">
            {title}
          </div>
          {subtitle && (
            <div className="mt-1.5 text-sm leading-relaxed text-primary/80">{subtitle}</div>
          )}
        </div>
        {actions && <div className="flex shrink-0 flex-wrap items-center gap-2.5">{actions}</div>}
      </div>
    </div>
  );
}

function BannerLineArt({ variant }: { variant: BannerVariant }) {
  if (variant === 'waves') {
    return (
      <svg
        aria-hidden="true"
        viewBox="0 0 900 180"
        preserveAspectRatio="none"
        className="pointer-events-none absolute inset-0 h-full w-full opacity-50"
        fill="none"
      >
        <path d="M180 180 C340 40, 560 35, 760 155" stroke="#FFFFFF" strokeWidth="1.6" />
        <path d="M220 180 C380 58, 590 52, 810 165" stroke="#FFFFFF" strokeWidth="1.3" opacity="0.8" />
        <path d="M260 180 C420 76, 620 68, 860 175" stroke="#FFFFFF" strokeWidth="1.1" opacity="0.6" />
        <path d="M300 180 C460 94, 650 86, 900 180" stroke="#FFFFFF" strokeWidth="1" opacity="0.45" />
        <circle cx="760" cy="48" r="56" stroke="#FFFFFF" strokeWidth="1.2" opacity="0.35" />
      </svg>
    );
  }

  if (variant === 'ribbons') {
    return (
      <svg
        aria-hidden="true"
        viewBox="0 0 900 180"
        preserveAspectRatio="none"
        className="pointer-events-none absolute inset-0 h-full w-full opacity-45"
        fill="none"
      >
        <path d="M-20 150 C200 110, 420 20, 680 65 C790 85, 860 50, 920 20" stroke="#FFFFFF" strokeWidth="1.6" />
        <path d="M-20 165 C220 125, 440 35, 700 80 C810 100, 870 65, 920 35" stroke="#FFFFFF" strokeWidth="1.3" opacity="0.75" />
        <path d="M-20 180 C240 140, 460 50, 720 95 C830 115, 880 80, 920 50" stroke="#FFFFFF" strokeWidth="1.1" opacity="0.55" />
        <path d="M620 -10 C690 70, 790 120, 910 150" stroke="#FFFFFF" strokeWidth="1.2" opacity="0.4" />
      </svg>
    );
  }

  if (variant === 'mesh') {
    return (
      <svg
        aria-hidden="true"
        viewBox="0 0 900 180"
        preserveAspectRatio="none"
        className="pointer-events-none absolute inset-0 h-full w-full opacity-45"
        fill="none"
      >
        <path d="M440 180 C520 55, 680 35, 890 120" stroke="#FFFFFF" strokeWidth="1.5" />
        <path d="M475 180 C555 70, 705 52, 900 135" stroke="#FFFFFF" strokeWidth="1.2" opacity="0.75" />
        <path d="M510 180 C590 85, 730 70, 910 150" stroke="#FFFFFF" strokeWidth="1" opacity="0.55" />
        <path d="M640 180 V68 A48 48 0 0 1 736 68 V180" stroke="#FFFFFF" strokeWidth="1.4" opacity="0.5" />
        <path d="M748 180 V88 A38 38 0 0 1 824 88 V180" stroke="#FFFFFF" strokeWidth="1.2" opacity="0.4" />
      </svg>
    );
  }

  /* arches（默认：对应图4首页公告样式） */
  return (
    <svg
      aria-hidden="true"
      viewBox="0 0 900 180"
      preserveAspectRatio="none"
      className="pointer-events-none absolute inset-0 h-full w-full opacity-50"
      fill="none"
    >
      <path d="M290 180 C410 35, 570 18, 760 180" stroke="#FFFFFF" strokeWidth="1.6" />
      <path d="M330 180 C445 50, 595 36, 795 180" stroke="#FFFFFF" strokeWidth="1.3" opacity="0.8" />
      <path d="M370 180 C480 65, 620 54, 830 180" stroke="#FFFFFF" strokeWidth="1.1" opacity="0.6" />
      <path d="M560 180 V82 A44 44 0 0 1 648 82 V180" stroke="#FFFFFF" strokeWidth="1.5" opacity="0.65" />
      <path d="M668 180 V102 A34 34 0 0 1 736 102 V180" stroke="#FFFFFF" strokeWidth="1.2" opacity="0.45" />
    </svg>
  );
}

/** 卡片右侧浅蓝丝带底纹（对应图3个人中心信息卡与对方主页卡） */
export function CardRibbonDecor() {
  return (
    <svg
      aria-hidden="true"
      viewBox="0 0 460 150"
      className="pointer-events-none absolute right-0 top-0 h-full w-[460px] max-w-[75%] opacity-75"
      fill="none"
    >
      <path
        d="M40 -15 C120 90, 235 102, 330 -18"
        stroke="url(#cardRibbonGradA)"
        strokeWidth="20"
        strokeLinecap="round"
      />
      <path
        d="M85 162 C180 65, 290 58, 435 135"
        stroke="url(#cardRibbonGradB)"
        strokeWidth="14"
        strokeLinecap="round"
        opacity="0.65"
      />
      <path
        d="M190 -10 C255 68, 355 92, 460 36"
        stroke="#BFDBFE"
        strokeWidth="2"
        opacity="0.7"
      />
      <defs>
        <linearGradient id="cardRibbonGradA" x1="40" y1="0" x2="340" y2="120" gradientUnits="userSpaceOnUse">
          <stop stopColor="#DBEAFE" stopOpacity="0.85" />
          <stop offset="1" stopColor="#93C5FD" stopOpacity="0.65" />
        </linearGradient>
        <linearGradient id="cardRibbonGradB" x1="85" y1="150" x2="435" y2="90" gradientUnits="userSpaceOnUse">
          <stop stopColor="#E0F2FE" stopOpacity="0.75" />
          <stop offset="1" stopColor="#93C5FD" stopOpacity="0.5" />
        </linearGradient>
      </defs>
    </svg>
  );
}
