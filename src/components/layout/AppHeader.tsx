import { BookOpen, ChevronDown, LogOut, Plus, ShieldAlert, ShieldCheck, UserRound, UserX } from 'lucide-react';
import { useState } from 'react';
import { Link, NavLink, useNavigate } from 'react-router-dom';
import { clsx } from 'clsx';
import { ROLE_LABEL } from '@/domain/labels';
import { useAuth } from '@/features/useAuth';
import { useChatUnread } from '@/features/useChatUnread';
import { useUnreadCount } from '@/features/useNotifications';
import { usePendingSubmissionCount } from '@/features/useSubmissionReview';
import { CancelAccountDialog } from '@/components/account/CancelAccountDialog';
import { Avatar } from '@/components/account/Avatar';
import { Logo } from './Logo';
import { NotificationBell } from './NotificationBell';

/** 主导航：站内通知不再占用导航项，改为头像左侧的小喇叭（见 NotificationBell） */
const NAV = [
  { to: '/', label: '首页', end: true },
  { to: '/jobs', label: '招聘' },
  { to: '/me', label: '个人中心' },
  { to: '/messages', label: '消息' },
];

export function AppHeader() {
  const { user, logout } = useAuth();
  const { count: unread, refresh: refreshUnread } = useUnreadCount();
  const { count: chatUnread } = useChatUnread();
  const pending = usePendingSubmissionCount();
  const [menuOpen, setMenuOpen] = useState(false);
  const [cancelOpen, setCancelOpen] = useState(false);
  const navigate = useNavigate();

  const handleLogout = async () => {
    setMenuOpen(false);
    await logout();
    navigate('/login');
  };

  return (
    <header className="sticky top-0 z-40 border-b border-line/90 bg-surface/90 backdrop-blur-md">
      <div className="page-shell flex h-[72px] items-center gap-2 sm:gap-4 lg:gap-8">
        <Logo />

        <nav className="flex flex-1 items-center gap-1.5 overflow-x-auto sm:gap-3 lg:gap-5">
          {NAV.map((item) => (
            <NavLink
              key={item.to}
              to={item.to}
              end={item.end}
              className={({ isActive }) =>
                clsx(
                  'relative whitespace-nowrap rounded-md px-2.5 py-2 text-[13px] transition-colors sm:px-3 sm:text-[15px]',
                  isActive
                    ? 'bg-primary-soft/80 font-semibold text-primary'
                    : 'text-ink2 hover:bg-primary-soft/40 hover:text-primary',
                )
              }
            >
              {({ isActive }) => (
                <>
                  {item.label}
                  {item.to === '/messages' && chatUnread > 0 && (
                    <span
                      aria-label={`${chatUnread} 条未读消息`}
                      className="ml-1 inline-flex h-2 w-2 shrink-0 items-center justify-center rounded-full bg-danger align-text-top text-[10px] font-semibold leading-none text-white sm:h-4 sm:min-w-4 sm:px-1 sm:ring-2 sm:ring-white"
                    >
                      <span className="hidden sm:inline">{chatUnread > 99 ? '99+' : chatUnread}</span>
                    </span>
                  )}
                  {isActive && (
                    <span className="absolute inset-x-2 bottom-0 h-[3px] rounded-full bg-primary" />
                  )}
                </>
              )}
            </NavLink>
          ))}
        </nav>

        <div className="flex items-center gap-2 sm:gap-3">
          {user && (
            <Link
              to="/jobs/new"
              className="btn-gradient hidden h-9 items-center gap-1 rounded-full px-4 text-sm font-medium text-white transition-all sm:inline-flex"
            >
              <Plus size={16} /> 发布招聘
            </Link>
          )}

          {/* 小喇叭：站内通知（用户头像左侧） */}
          <NotificationBell unread={unread} onRead={() => void refreshUnread()} />

          {user ? (
            <div className="relative">
              <button
                type="button"
                onClick={() => setMenuOpen((v) => !v)}
                className="flex items-center gap-2 rounded-full border border-line bg-surface py-1 pl-1 pr-2 transition-colors hover:border-[#93C5FD] sm:pr-2.5"
                aria-expanded={menuOpen}
                aria-label="账号菜单"
              >
                <Avatar uid={user.id} name={user.name} avatar={user.avatar} size="sm" />
                <span className="hidden max-w-[7rem] truncate text-sm font-medium text-ink sm:block">
                  {user.name}
                </span>
                <ChevronDown
                  size={15}
                  className={clsx('hidden text-muted transition-transform sm:block', menuOpen && 'rotate-180')}
                />
              </button>

              {menuOpen && (
                <>
                  <div className="fixed inset-0 z-10" onClick={() => setMenuOpen(false)} />
                  <div className="absolute right-0 top-[calc(100%+10px)] z-20 w-60 animate-fade-in rounded-lg border border-line bg-surface py-2 shadow-pop">
                    <div className="border-b border-line px-4 pb-3 pt-1">
                      <div className="flex items-center gap-2">
                        <span className="text-sm font-semibold text-ink">{user.name}</span>
                        <span className="rounded-full bg-primary-soft px-2 py-0.5 text-[11px] font-medium text-primary">
                          {ROLE_LABEL[user.role]}
                        </span>
                        {user.isAdmin && (
                          <span className="rounded-full bg-danger-soft px-2 py-0.5 text-[11px] text-danger">
                            管理员
                          </span>
                        )}
                      </div>
                      <div className="mt-1 truncate text-xs text-ink2">{user.email ?? user.id}</div>
                    </div>

                    <Link
                      to="/me"
                      onClick={() => setMenuOpen(false)}
                      className="flex items-center gap-2 px-4 py-2.5 text-sm text-ink hover:bg-primary-soft/50"
                    >
                      <UserRound size={16} /> 个人中心
                    </Link>

                    <Link
                      to="/privacy"
                      onClick={() => setMenuOpen(false)}
                      className="flex items-center gap-2 px-4 py-2.5 text-sm text-ink hover:bg-primary-soft/50"
                    >
                      <BookOpen size={16} /> 个人信息处理告知
                    </Link>

                    {/* 管理员入口与基础身份入口视觉分离（SRS 2.3） */}
                    {user.isAdmin && (
                      <div className="mt-1 border-t border-line pt-1">
                        <Link
                          to="/admin?tab=review"
                          onClick={() => setMenuOpen(false)}
                          className="flex items-center gap-2 px-4 py-2.5 text-sm text-danger hover:bg-danger-soft"
                        >
                          <ShieldCheck size={16} /> 公告审核工作台
                          {pending.count > 0 && (
                            <span className="ml-auto inline-flex h-4 min-w-4 items-center justify-center rounded-full bg-danger px-1 text-[10px] font-semibold leading-none text-white">
                              {pending.count > 99 ? '99+' : pending.count}
                            </span>
                          )}
                        </Link>
                        <Link
                          to="/admin"
                          onClick={() => setMenuOpen(false)}
                          className="flex items-center gap-2 px-4 py-2.5 text-sm text-danger hover:bg-danger-soft"
                        >
                          <ShieldAlert size={16} /> 内容管理
                        </Link>
                      </div>
                    )}

                    <div className="mt-1 border-t border-line pt-1">
                      <button
                        onClick={handleLogout}
                        className="flex w-full items-center gap-2 px-4 py-2.5 text-left text-sm text-ink2 hover:bg-primary-soft/50 hover:text-ink"
                      >
                        <LogOut size={16} /> 退出登录
                      </button>
                      <button
                        onClick={() => {
                          setMenuOpen(false);
                          setCancelOpen(true);
                        }}
                        className="flex w-full items-center gap-2 px-4 py-2.5 text-left text-sm text-danger hover:bg-danger-soft"
                      >
                        <UserX size={16} /> 注销账号
                      </button>
                    </div>
                  </div>
                </>
              )}
            </div>
          ) : (
            <Link
              to="/login"
              className="inline-flex h-9 items-center rounded-full border border-[#BFDBFE] bg-surface px-5 text-sm font-medium text-primary transition-colors hover:bg-primary-soft/60"
            >
              登录
            </Link>
          )}
        </div>
      </div>

      <CancelAccountDialog open={cancelOpen} onClose={() => setCancelOpen(false)} />
    </header>
  );
}
