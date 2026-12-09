import { useEffect, useState } from 'react';
import { clsx } from 'clsx';
import type { AvatarInfo } from '@/domain/models';
import { repo } from '@/data';
import { useSession } from '@/stores/session';

export type AvatarSize = 'xs' | 'sm' | 'md' | 'lg' | 'xl';

const SIZE_CLASS: Record<AvatarSize, string> = {
  xs: 'h-6 w-6 text-[10px]',
  sm: 'h-8 w-8 text-sm',
  md: 'h-10 w-10 text-sm',
  lg: 'h-16 w-16 text-2xl',
  xl: 'h-20 w-20 text-2xl',
};

interface AvatarProps {
  uid?: string | null;
  name: string;
  /** 本人资料有元数据；其他用户未知时传 undefined，组件尝试读取后回退 */
  avatar?: AvatarInfo | null;
  size?: AvatarSize;
  className?: string;
  fallbackClassName?: string;
}

function initialOf(name: string): string {
  return Array.from(name.trim())[0] ?? '?';
}

/**
 * 用户头像：优先请求 GET /avatars/{uid}，未上传、无权限或加载失败时回退昵称首字。
 * 头像接口需要登录；未登录页面只显示默认头像，不发起 401 请求。
 */
export function Avatar({
  uid,
  name,
  avatar,
  size = 'sm',
  className,
  fallbackClassName,
}: AvatarProps) {
  const signedIn = useSession((s) => !!s.user);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    setFailed(false);
  }, [uid, avatar?.updatedAt]);

  const box = clsx(
    'flex shrink-0 items-center justify-center overflow-hidden rounded-full',
    SIZE_CLASS[size],
    className,
  );

  if (!uid || !signedIn || avatar === null || failed) {
    return (
      <span className={clsx(box, 'bg-primary-soft font-semibold text-primary', fallbackClassName)}>
        {initialOf(name)}
      </span>
    );
  }

  return (
    <img
      key={avatar?.updatedAt ?? uid}
      src={repo.users.avatarUrl(uid)}
      alt=""
      loading="lazy"
      draggable={false}
      onError={() => setFailed(true)}
      className={clsx(box, 'bg-muted-soft object-cover')}
    />
  );
}
