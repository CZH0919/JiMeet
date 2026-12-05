import { useCallback, useEffect, useState } from 'react';
import { repo } from '@/data';
import { useSession } from '@/stores/session';

const CHAT_UNREAD_EVENT = 'jiyu:chat-unread-changed';

/** 聊天已读回执后主动通知页头刷新，无需等待下一轮轮询 */
export function notifyChatUnreadChanged() {
  window.dispatchEvent(new Event(CHAT_UNREAD_EVENT));
}

/** 跨会话未读消息数：登录后轮询，并与站内通知未读数分别统计 */
export function useChatUnread() {
  const user = useSession((s) => s.user);
  const [count, setCount] = useState(0);

  const refresh = useCallback(async () => {
    if (!user) {
      setCount(0);
      return;
    }
    try {
      setCount(await repo.messages.unreadCount());
    } catch {
      /* 轮询失败不打扰用户，保留上次数值 */
    }
  }, [user]);

  useEffect(() => {
    if (!user) {
      setCount(0);
      return;
    }
    void refresh();
    const timer = window.setInterval(() => void refresh(), 30_000);
    const onChanged = () => void refresh();
    window.addEventListener(CHAT_UNREAD_EVENT, onChanged);
    return () => {
      window.clearInterval(timer);
      window.removeEventListener(CHAT_UNREAD_EVENT, onChanged);
    };
  }, [user, refresh]);

  return { count, refresh };
}
