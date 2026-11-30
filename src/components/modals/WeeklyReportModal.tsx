import { AlertTriangle, CheckCircle2, Sparkles, TrendingUp } from 'lucide-react';
import { COMPANY_TYPES } from '../../game/data/companyTypes';
import { getGameYear } from '../../game/engine';
import { GameState } from '../../game/types';
import { ModalFrame } from './ModalFrame';

interface WeeklyReportModalProps {
  state: GameState;
  onClose: () => void;
}

export function WeeklyReportModal({ state, onClose }: WeeklyReportModalProps) {
  const report = state.pendingWeeklyReport;
  if (!report) return null;

  const year = getGameYear(report.month);
  const monthInYear = ((report.month - 1) % 12) + 1;
  const weekRangeLabel =
    report.startWeek === report.endWeek
      ? `第${report.endWeek}週`
      : `第${report.startWeek}〜${report.endWeek}週（${report.weeksAdvanced}週間）`;

  const nextModal = state.eventQueue[0] ?? null;
  const ctaLabel =
    nextModal === 'release'
      ? 'リリース結果を確認する'
      : nextModal === 'event'
        ? '発生したイベントへ対応する'
        : nextModal === 'settlement'
          ? '月末決算（簡易PL）へ進む'
          : '次の判断フェーズへ';

  const hasStopBanner = Boolean(report.stopReason);

  return (
    <ModalFrame
      title={`${year}年${monthInYear}月 ${weekRangeLabel}の結果`}
      subtitle={
        report.isMonthEnd
          ? '4週目完了 · このあと月次決算（簡易PL）へ進みます'
          : '週次レポート · 確認後に次の経営判断へ進みます'
      }
      headerBg={hasStopBanner ? '#9a3412' : report.isMonthEnd ? '#1d4ed8' : '#1e1b18'}
      canClose={false}
      footer={
        <button
          type="button"
          data-testid="weekly-report-close-btn"
          onClick={onClose}
          className="pixel-btn w-full min-h-[48px] bg-amber-400 hover:bg-amber-300 text-[#1e1b18] rounded-lg text-[15px] font-extrabold"
        >
          {ctaLabel}
        </button>
      }
    >
      <div className="flex flex-col gap-3" data-testid="weekly-report-modal">
        {/* Halt Reason Banner when 4-week batch stopped early */}
        {report.stopReason && (
          <div
            data-testid="weekly-stop-reason"
            className="p-2.5 bg-amber-50 border-2 border-amber-700 rounded-lg flex items-start gap-2 text-[12px] font-extrabold text-amber-950 leading-snug"
          >
            <AlertTriangle className="w-4 h-4 text-amber-700 shrink-0 mt-0.5" />
            <span>{report.stopReason}</span>
          </div>
        )}

        {/* Top 2-Column Company-Wide Weekly KPIs */}
        <section className="grid grid-cols-2 gap-2" data-testid="weekly-kpi-summary">
          <div className="pixel-panel p-2.5 rounded-lg">
            <div className="text-[11px] font-bold text-stone-600">週次売上（全社）</div>
            <div className="font-num text-[18px] font-extrabold text-blue-800 leading-tight mt-0.5">
              +{report.totalRevenue.toLocaleString()}
              <span className="text-[11px] font-sans ml-0.5">万円</span>
            </div>
            <div className="text-[11px] font-num font-bold text-stone-600 mt-1 flex flex-wrap gap-x-2">
              <span>広告 -{report.totalAdCost.toLocaleString()}万</span>
              <span
                className={
                  report.netCashDelta >= 0 ? 'text-emerald-700' : 'text-red-700'
                }
              >
                現金 {report.netCashDelta >= 0 ? '+' : ''}
                {report.netCashDelta.toLocaleString()}万
              </span>
            </div>
          </div>

          <div className="pixel-panel p-2.5 rounded-lg">
            <div className="text-[11px] font-bold text-stone-600">顧客増減（全社）</div>
            <div
              className={`font-num text-[18px] font-extrabold leading-tight mt-0.5 ${
                report.totalCustomerDelta > 0
                  ? 'text-emerald-700'
                  : report.totalCustomerDelta < 0
                    ? 'text-red-700'
                    : 'text-[#1e1b18]'
              }`}
            >
              {report.totalCustomerDelta >= 0 ? '+' : ''}
              {report.totalCustomerDelta.toLocaleString()}
            </div>
            <div className="text-[11px] font-num font-bold text-stone-600 mt-1">
              現在合計 {state.customers.toLocaleString()}
            </div>
          </div>
        </section>

        {/* Development Progress Section */}
        <section
          className="bg-white border-2 border-[#1e1b18] rounded-lg p-3 flex flex-col gap-2"
          data-testid="weekly-progress-section"
        >
          <div className="flex items-center justify-between text-[12px] font-extrabold text-[#1e1b18]">
            <span className="flex items-center gap-1">
              <TrendingUp className="w-3.5 h-3.5 text-emerald-700" />
              開発進捗の変化
            </span>
            <span className="text-[11px] font-bold text-stone-500">100%でリリース</span>
          </div>

          {report.projectProgress.length === 0 ? (
            <p className="text-[12px] text-stone-600">
              今週進んだ開発案件はありません。メニューの「企画・開発」から新商品を起案できます。
            </p>
          ) : (
            <div className="flex flex-col gap-2">
              {report.projectProgress.map((p, idx) => (
                <div
                  key={`${p.businessId}-${p.projectName}-${idx}`}
                  className="flex flex-col gap-1 pb-2 last:pb-0 border-b last:border-b-0 border-stone-200"
                >
                  <div className="flex items-center justify-between gap-2 text-[12px]">
                    <span className="font-extrabold text-[#1e1b18] truncate">
                      {state.businesses.length > 1 ? `【${p.businessName}】` : ''}
                      {p.projectName}
                      {p.isRenewal ? '（刷新）' : ''}
                    </span>
                    <span
                      className={`font-num font-extrabold shrink-0 ${
                        p.completed ? 'text-emerald-700' : 'text-blue-800'
                      }`}
                    >
                      {p.prevProgress}% → {p.nextProgress}%（+{p.deltaProgress}%）
                    </span>
                  </div>
                  <div className="h-2 bg-stone-200 border border-[#1e1b18] rounded-xs overflow-hidden">
                    <div
                      className={`h-full ${p.completed ? 'bg-emerald-500' : 'bg-blue-600'}`}
                      style={{ width: `${Math.min(100, p.nextProgress)}%` }}
                    />
                  </div>
                  {p.completed && (
                    <div className="flex items-center gap-1 text-[11px] font-extrabold text-emerald-800">
                      <CheckCircle2 className="w-3.5 h-3.5 shrink-0" />
                      開発100%達成・リリース完了！
                    </div>
                  )}
                </div>
              ))}
            </div>
          )}
        </section>

        {/* Per-Business Breakdown (shown cleanly when 2+ businesses or always compact) */}
        {report.businessLines.length > 1 && (
          <section className="bg-stone-50 border border-stone-300 rounded-lg p-2.5 flex flex-col gap-1.5">
            <div className="text-[11px] font-extrabold text-stone-700">事業別の週次実績</div>
            <div className="flex flex-col gap-1">
              {report.businessLines.map((line) => {
                const cfg = COMPANY_TYPES[line.businessType];
                return (
                  <div
                    key={line.businessId}
                    className="flex items-center justify-between gap-2 text-[12px] py-0.5 border-b last:border-b-0 border-stone-200"
                  >
                    <span className="flex items-center gap-1.5 font-bold text-[#1e1b18] truncate">
                      <span
                        className="w-2 h-2 border border-[#1e1b18] shrink-0"
                        style={{ backgroundColor: cfg.accentColor }}
                      />
                      <span className="truncate">{line.businessName}</span>
                    </span>
                    <span className="font-num font-bold text-stone-700 shrink-0 whitespace-nowrap">
                      売上+{line.weeklyRevenue}万 · 顧客
                      {line.customerDelta >= 0 ? `+${line.customerDelta}` : line.customerDelta}
                    </span>
                  </div>
                );
              })}
            </div>
          </section>
        )}

        {/* Weekly Events & Notices */}
        <section
          className="bg-stone-50 border-2 border-[#1e1b18] rounded-lg p-3 flex flex-col gap-1.5"
          data-testid="weekly-events-section"
        >
          <div className="flex items-center gap-1 text-[12px] font-extrabold text-[#1e1b18]">
            <Sparkles className="w-3.5 h-3.5 text-amber-600" />
            今週の出来事・イベント
          </div>

          {report.events.length === 0 ? (
            <p className="text-[12px] text-stone-600">
              特別なトラブルはなく、計画通りに1週間が経過しました。
            </p>
          ) : (
            <ul className="flex flex-col gap-1 text-[12px] text-[#1e1b18] leading-snug">
              {report.events.map((ev, i) => (
                <li key={i} className="font-bold">
                  ・{ev}
                </li>
              ))}
            </ul>
          )}

          {report.pendingApprovalCount > 0 && (
            <div className="mt-1 pt-1.5 border-t border-stone-300 text-[11px] font-extrabold text-rose-800">
              未処理の決裁が {report.pendingApprovalCount}件 あります。メニューの「決裁」から確認しましょう。
            </div>
          )}
        </section>
      </div>
    </ModalFrame>
  );
}
