import { X } from 'lucide-react';

interface ModalFrameProps {
  title: string;
  subtitle?: string;
  onClose?: () => void;
  canClose?: boolean;
  headerBg?: string;
  children: React.ReactNode;
  footer?: React.ReactNode;
}

export function ModalFrame({
  title,
  subtitle,
  onClose,
  canClose = true,
  headerBg = '#1e1b18',
  children,
  footer,
}: ModalFrameProps) {
  return (
    <div
      className="absolute inset-0 z-40 bg-black/65 flex items-center justify-center p-2.5"
      role="dialog"
      aria-modal="true"
      aria-label={title}
    >
      <div className="w-full max-h-[92%] bg-[#fdfbf7] border-2 border-[#1e1b18] shadow-[0_6px_0_#1e1b18] rounded-xl flex flex-col overflow-hidden">
        {/* Header */}
        <div
          className="px-3.5 py-2.5 text-white flex items-center justify-between gap-2 shrink-0 border-b-2 border-[#1e1b18]"
          style={{ backgroundColor: headerBg }}
        >
          <div className="min-w-0">
            <h2 className="font-pixel text-[16px] font-bold leading-tight truncate">{title}</h2>
            {subtitle && (
              <div className="text-[12px] text-white/85 truncate mt-0.5">{subtitle}</div>
            )}
          </div>
          {canClose && onClose && (
            <button
              type="button"
              onClick={onClose}
              aria-label="閉じる"
              className="min-w-[36px] min-h-[36px] rounded bg-white/15 hover:bg-white/25 text-white flex items-center justify-center shrink-0"
            >
              <X className="w-5 h-5" />
            </button>
          )}
        </div>

        {/* Scrollable Content */}
        <div className="flex-1 min-h-0 overflow-y-auto modal-scroll p-3.5 text-[#1e1b18]">
          {children}
        </div>

        {/* Optional Fixed Footer */}
        {footer && (
          <div className="p-3 bg-[#f4efe6] border-t-2 border-[#1e1b18] shrink-0">
            {footer}
          </div>
        )}
      </div>
    </div>
  );
}
