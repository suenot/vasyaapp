import { useTranslation } from '../../i18n';
import './Skeleton.css';

/** One grey shimmering block; size it with width / height / radius. */
export const Skeleton = ({ width, height = 12, radius = 6, className = '' }: { width?: number | string; height?: number | string; radius?: number | string; className?: string }) => (
  <span className={'skeleton ' + className} style={{ width, height, borderRadius: radius }} aria-hidden="true" />
);

const Busy = ({ children, className }: { children: React.ReactNode; className: string }) => {
  const { t } = useTranslation();
  return (
    <div className={className} role="status" aria-busy="true" aria-label={t('loading')}>
      {children}
    </div>
  );
};

const NAME_WIDTHS = [62, 48, 70, 55, 66, 44, 58];
const TEXT_WIDTHS = [84, 72, 90, 65, 78, 70, 88];

/** Placeholder rows shaped like the chat list while a (new) account loads. */
export const ChatListSkeleton = ({ rows = 9 }: { rows?: number }) => (
  <Busy className="sk-chat-list">
    {Array.from({ length: rows }, (_, i) => (
      <div className="sk-chat" key={i}>
        <Skeleton width={50} height={50} radius="50%" />
        <div className="sk-chat-lines">
          <div className="sk-chat-top">
            <Skeleton width={NAME_WIDTHS[i % NAME_WIDTHS.length] + '%'} height={14} />
            <Skeleton width={34} height={10} />
          </div>
          <Skeleton width={TEXT_WIDTHS[i % TEXT_WIDTHS.length] + '%'} height={12} />
        </div>
      </div>
    ))}
  </Busy>
);

const BUBBLES: Array<[boolean, number, number]> = [
  [false, 46, 1], [false, 62, 2], [true, 38, 1], [false, 54, 1], [true, 58, 2], [true, 30, 1], [false, 66, 2], [true, 44, 1],
];

/** Placeholder bubbles while the messages of a chat load. */
export const MessageListSkeleton = ({ count = BUBBLES.length }: { count?: number }) => (
  <Busy className="sk-messages">
    {BUBBLES.slice(0, count).map(([mine, width, lines], i) => (
      <div className={'sk-bubble-row' + (mine ? ' mine' : '')} key={i}>
        <div className="sk-bubble" style={{ width: width + '%' }}>
          {Array.from({ length: lines }, (_, l) => <Skeleton key={l} width={l === lines - 1 && lines > 1 ? '60%' : '100%'} height={12} />)}
        </div>
      </div>
    ))}
  </Busy>
);

/** Simple list rows (contacts, accounts, chats in a dialog). */
export const RowsSkeleton = ({ rows = 5, avatar = true }: { rows?: number; avatar?: boolean }) => (
  <Busy className="sk-rows">
    {Array.from({ length: rows }, (_, i) => (
      <div className="sk-row" key={i}>
        {avatar && <Skeleton width={36} height={36} radius="50%" />}
        <div className="sk-row-lines">
          <Skeleton width={NAME_WIDTHS[i % NAME_WIDTHS.length] + '%'} height={13} />
          <Skeleton width={TEXT_WIDTHS[i % TEXT_WIDTHS.length] / 1.6 + '%'} height={10} />
        </div>
      </div>
    ))}
  </Busy>
);
