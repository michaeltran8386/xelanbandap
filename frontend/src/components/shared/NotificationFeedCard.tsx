import type { NotificationItem } from '@shared/contracts/ojt-contract';
import { Bell, Check } from 'lucide-react';
import { classifyNotificationSource, formatDateTimeVi } from './ojt-ui-helpers';

export interface NotificationFeedCardProps {
  title: string;
  subtitle?: string;
  notifications: ReadonlyArray<NotificationItem>;
  emptyText?: string;
  onMarkRead: (id: string) => Promise<void>;
}

export function NotificationFeedCard({
  title,
  subtitle,
  notifications,
  emptyText = 'Chưa có thông báo mới cho tài khoản này.',
  onMarkRead,
}: NotificationFeedCardProps) {
  const unreadCount = notifications.filter((n) => !n.isRead).length;
  const sorted = [...notifications].sort(
    (a, b) => Date.parse(b.createdAt) - Date.parse(a.createdAt),
  );

  return (
    <section
      aria-label={title}
      className="rounded-xl border border-[#DCE7EC] bg-white p-5 shadow-xs"
    >
      <div className="flex items-start justify-between gap-2">
        <div>
          <h2 className="flex items-center gap-2 text-base font-bold text-[#002941]">
            <Bell size={16} aria-hidden="true" className="text-[#5B8797]" />
            {title}
          </h2>
          {subtitle && <p className="mt-0.5 text-xs text-[#5B8797]">{subtitle}</p>}
        </div>
        <span
          className={`shrink-0 rounded-full px-2.5 py-0.5 text-xs font-bold tabular-nums ${
            unreadCount > 0
              ? 'bg-[#B6DFED] text-[#002941]'
              : 'bg-[#EEF5F7] text-[#5B8797]'
          }`}
        >
          {unreadCount} mới
        </span>
      </div>

      {sorted.length === 0 ? (
        <p className="mt-4 rounded-lg bg-[#F4F8FA] px-3 py-4 text-center text-xs text-[#5B8797]">
          {emptyText}
        </p>
      ) : (
        <ul className="mt-4 space-y-2.5">
          {sorted.slice(0, 6).map((notif) => {
            const source = classifyNotificationSource(notif);
            return (
              <li
                key={notif.id}
                className={`rounded-xl border p-3 text-xs transition-colors ${
                  notif.isRead
                    ? 'border-[#DCE7EC] bg-white'
                    : 'border-[#B6DFED] bg-[#EEF5F7]/75'
                }`}
              >
                <div className="flex items-start justify-between gap-2">
                  <div className="flex flex-wrap items-center gap-1.5">
                    <span
                      className={`inline-flex items-center rounded-md border px-2 py-0.5 text-[11px] font-bold ${source.badgeClass}`}
                    >
                      {source.tag}
                    </span>
                    <span className="text-[11px] text-[#5B8797] tabular-nums">
                      {formatDateTimeVi(notif.createdAt)}
                    </span>
                  </div>
                  {!notif.isRead && (
                    <button
                      type="button"
                      onClick={() => void onMarkRead(notif.id)}
                      title="Đánh dấu đã đọc"
                      aria-label={`Đánh dấu đã đọc: ${notif.title}`}
                      className="inline-flex shrink-0 items-center gap-1 rounded-md border border-[#DCE7EC] bg-white px-2 py-1 text-[11px] font-semibold text-[#002941] hover:bg-[#F4F8FA]"
                    >
                      <Check size={12} aria-hidden="true" />
                      Đã đọc
                    </button>
                  )}
                </div>
                <p className="mt-1.5 font-bold text-[#002941]">{notif.title}</p>
                <p className="mt-1 leading-relaxed text-[#334E5C]">{notif.message}</p>
              </li>
            );
          })}
        </ul>
      )}
    </section>
  );
}
