import React, { useState, useEffect, useMemo } from 'react';
import { Check, Copy, Lock, Users, RotateCcw, Pencil, X } from 'lucide-react';

export interface RentalGearItem {
  id: 'wetsuit_5mm' | 'boat_coat' | 'hood_vest' | 'fins';
  name: string;
  unitPriceJpy: number;
  priceLabel: string;
  hint: string;
}

export const RENTAL_GEAR_CATALOG: RentalGearItem[] = [
  {
    id: 'wetsuit_5mm',
    name: '5mm 防寒衣',
    unitPriceJpy: 1000,
    priceLabel: '¥1,000 / 天',
    hint: '3 月水溫約 21–22°C 建議穿著',
  },
  {
    id: 'boat_coat',
    name: '船潛外套',
    unitPriceJpy: 500,
    priceLabel: '¥500 / 天',
    hint: '出海行船擋風保暖超實用',
  },
  {
    id: 'hood_vest',
    name: '頭套背心',
    unitPriceJpy: 500,
    priceLabel: '¥500 / 天',
    hint: '怕冷團員加強核心保暖',
  },
  {
    id: 'fins',
    name: '蛙鞋（套腳蛙）',
    unitPriceJpy: 500,
    priceLabel: '¥500 / 天',
    hint: '本行程僅限一般蛙鞋、禁長蛙',
  },
];

export interface MemberRentalSelection {
  items: Record<string, boolean>;
  days: 1 | 2;
  sizeNote: string;
  updatedAt: number;
}

export interface RentalMemberSummaryInput {
  id: string;
  name: string;
  emoji: string;
  hasCrown?: boolean;
}

interface RentalGearCardProps {
  activeGroupId: string;
  activeGroupLabel: string;
  activeGroupDateRange: string;
  members: RentalMemberSummaryInput[];
  myClaimedMember: RentalMemberSummaryInput | null;
  isCoachView: boolean;
  savedMine?: MemberRentalSelection;
  allGroupRentals: Record<string, MemberRentalSelection | undefined>;
  memberRealNames: Record<string, string | undefined>;
  fxJpyPerTwd?: number;
  onSaveRental: (
    selection: MemberRentalSelection,
    targetMemberId?: string
  ) => Promise<boolean>;
  onResetRental: (targetMemberId?: string) => Promise<boolean>;
  onOpenClaimModal: () => void;
}

function calcRentalDailyTotal(items: Record<string, boolean>): number {
  return RENTAL_GEAR_CATALOG.reduce(
    (sum, item) => sum + (items[item.id] ? item.unitPriceJpy : 0),
    0
  );
}

export function RentalGearCard({
  activeGroupId,
  activeGroupLabel,
  activeGroupDateRange,
  members,
  myClaimedMember,
  isCoachView,
  savedMine,
  allGroupRentals,
  memberRealNames,
  fxJpyPerTwd = 4.85,
  onSaveRental,
  onResetRental,
  onOpenClaimModal,
}: RentalGearCardProps) {
  const [selectedItems, setSelectedItems] = useState<Record<string, boolean>>(
    () => savedMine?.items || {}
  );
  const [days, setDays] = useState<1 | 2>(() => savedMine?.days || 2);
  const [sizeNote, setSizeNote] = useState<string>(() => savedMine?.sizeNote || '');
  const [isSaving, setIsSaving] = useState(false);
  const [isResetting, setIsResetting] = useState(false);
  const [confirmReset, setConfirmReset] = useState(false);
  const [savedNotice, setSavedNotice] = useState<string | null>(null);
  const [copiedSummary, setCopiedSummary] = useState(false);

  // 教練代填／代編輯團員租借裝備狀態
  const [coachEditMemberId, setCoachEditMemberId] = useState<string | null>(null);
  const [coachDraftItems, setCoachDraftItems] = useState<Record<string, boolean>>({});
  const [coachDraftDays, setCoachDraftDays] = useState<1 | 2>(2);
  const [coachDraftNote, setCoachDraftNote] = useState('');
  const [coachSaving, setCoachSaving] = useState(false);
  const [coachResetting, setCoachResetting] = useState(false);
  const [coachConfirmReset, setCoachConfirmReset] = useState(false);
  const [coachNotice, setCoachNotice] = useState<string | null>(null);

  const syncKey = `${activeGroupId}_${myClaimedMember?.id || 'guest'}_${savedMine?.updatedAt || 0}`;

  useEffect(() => {
    setSelectedItems(savedMine?.items || {});
    setDays(savedMine?.days || 2);
    setSizeNote(savedMine?.sizeNote || '');
    setConfirmReset(false);
    setSavedNotice(null);
  }, [syncKey, savedMine]);

  useEffect(() => {
    setCoachEditMemberId(null);
    setCoachConfirmReset(false);
    setCoachNotice(null);
  }, [activeGroupId]);

  const dailyTotal = useMemo(() => calcRentalDailyTotal(selectedItems), [selectedItems]);
  const grandTotalJpy = dailyTotal * days;
  const approxTwd = Math.round(grandTotalJpy / Math.max(fxJpyPerTwd, 0.1));

  const hasAnyInput =
    Object.values(selectedItems).some(Boolean) ||
    days !== 2 ||
    sizeNote.trim().length > 0;

  const toggleGear = (id: string) => {
    setSelectedItems((prev) => ({ ...prev, [id]: !prev[id] }));
    setConfirmReset(false);
    setSavedNotice(null);
  };

  const handleSave = async () => {
    if (!myClaimedMember || isSaving || isResetting) return;
    setIsSaving(true);
    setConfirmReset(false);
    setSavedNotice(null);
    const ok = await onSaveRental({
      items: selectedItems,
      days,
      sizeNote: sizeNote.trim(),
      updatedAt: Date.now(),
    });
    setIsSaving(false);
    if (ok) {
      setSavedNotice(
        grandTotalJpy > 0
          ? `已同步給教練！預計現場準備 ¥${grandTotalJpy.toLocaleString('zh-TW')} 日幣現金`
          : '已更新為「無需租借裝備」並同步給教練！'
      );
    }
  };

  const handleReset = async () => {
    if (isResetting || isSaving) return;
    if (myClaimedMember && savedMine) {
      setIsResetting(true);
      const ok = await onResetRental();
      setIsResetting(false);
      if (ok) {
        setSelectedItems({});
        setDays(2);
        setSizeNote('');
        setConfirmReset(false);
        setSavedNotice('已清空並重置你的租借登記狀態！');
      }
      return;
    }
    setSelectedItems({});
    setDays(2);
    setSizeNote('');
    setConfirmReset(false);
    setSavedNotice('已清空目前試算選項！');
  };

  // 教練專屬全團統整計算
  const coachSummary = useMemo(() => {
    if (!isCoachView) return null;

    const itemCounts: Record<string, number> = {};
    RENTAL_GEAR_CATALOG.forEach((it) => {
      itemCounts[it.id] = 0;
    });

    let groupGrandTotalJpy = 0;
    let submittedMembers = 0;
    let rentingMembers = 0;

    const rows = members.map((m) => {
      const sel = allGroupRentals[`${activeGroupId}_${m.id}`];
      const realName = memberRealNames[`${activeGroupId}_${m.id}`]?.trim();
      const picked = RENTAL_GEAR_CATALOG.filter((it) => sel?.items?.[it.id]);
      const memberDays = sel?.days || 2;
      const memberTotal = picked.reduce((s, it) => s + it.unitPriceJpy, 0) * memberDays;

      if (sel) {
        submittedMembers += 1;
        if (picked.length > 0) {
          rentingMembers += 1;
          picked.forEach((it) => {
            itemCounts[it.id] = (itemCounts[it.id] || 0) + 1;
          });
          groupGrandTotalJpy += memberTotal;
        }
      }

      return {
        member: m,
        displayName: realName ? `${realName}（${m.name}）` : m.name,
        selection: sel,
        picked,
        days: memberDays,
        totalJpy: memberTotal,
      };
    });

    return {
      itemCounts,
      groupGrandTotalJpy,
      submittedMembers,
      rentingMembers,
      rows,
    };
  }, [isCoachView, members, allGroupRentals, memberRealNames, activeGroupId]);

  const handleCopyCoachSummary = async () => {
    if (!coachSummary) return;
    const itemTotalsLine = RENTAL_GEAR_CATALOG.map(
      (it) => `${it.name}×${coachSummary.itemCounts[it.id] || 0}`
    ).join('、');

    const memberLines = coachSummary.rows
      .filter((r) => r.picked.length > 0)
      .map((r) => {
        const gearList = r.picked.map((p) => p.name).join('＋');
        const note = r.selection?.sizeNote ? `｜備註：${r.selection.sizeNote}` : '';
        return `• ${r.displayName}（${r.days}天）：${gearList}＝¥${r.totalJpy.toLocaleString('zh-TW')}${note}`;
      });

    const text = [
      `【${activeGroupLabel} ${activeGroupDateRange} 裝備租借統計】`,
      `總件數：${itemTotalsLine}`,
      `預計現場日幣總收：¥${coachSummary.groupGrandTotalJpy.toLocaleString('zh-TW')}`,
      '',
      ...(memberLines.length > 0 ? memberLines : ['目前尚無團員登記租借裝備']),
    ].join('\n');

    try {
      await navigator.clipboard.writeText(text);
      setCopiedSummary(true);
      window.setTimeout(() => setCopiedSummary(false), 2000);
    } catch {
      // 忽略剪貼簿權限限制
    }
  };

  const openCoachEdit = (memberId: string) => {
    if (coachEditMemberId === memberId) {
      setCoachEditMemberId(null);
      setCoachConfirmReset(false);
      return;
    }
    const sel = allGroupRentals[`${activeGroupId}_${memberId}`];
    setCoachEditMemberId(memberId);
    setCoachDraftItems(sel?.items ? { ...sel.items } : {});
    setCoachDraftDays(sel?.days || 2);
    setCoachDraftNote(sel?.sizeNote || '');
    setCoachConfirmReset(false);
    setCoachNotice(null);
  };

  const handleCoachSave = async (member: RentalMemberSummaryInput) => {
    if (!isCoachView || coachSaving || coachResetting) return;
    setCoachSaving(true);
    setCoachConfirmReset(false);
    const ok = await onSaveRental(
      {
        items: coachDraftItems,
        days: coachDraftDays,
        sizeNote: coachDraftNote.trim(),
        updatedAt: Date.now(),
      },
      member.id
    );
    setCoachSaving(false);
    if (ok) {
      setCoachEditMemberId(null);
      setCoachNotice(`已代為儲存「${member.name}」的租借裝備！`);
      window.setTimeout(() => setCoachNotice(null), 2600);
    }
  };

  const handleCoachReset = async (member: RentalMemberSummaryInput) => {
    if (!isCoachView || coachSaving || coachResetting) return;
    setCoachResetting(true);
    const ok = await onResetRental(member.id);
    setCoachResetting(false);
    if (ok) {
      setCoachDraftItems({});
      setCoachDraftDays(2);
      setCoachDraftNote('');
      setCoachConfirmReset(false);
      setCoachEditMemberId(null);
      setCoachNotice(`已清除「${member.name}」的租借裝備紀錄！`);
      window.setTimeout(() => setCoachNotice(null), 2600);
    }
  };

  return (
    <div className="space-y-3.5">
      {/* 個人勾選試算區 */}
      <div className="space-y-2.5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <span className="text-[13px] font-extrabold text-[#0f293a]">
            勾選需要租借的裝備（自動試算應備現金）
          </span>
          <div className="inline-flex rounded-xl bg-[#f4f0e8] p-0.5 text-[12px] font-extrabold">
            {([1, 2] as const).map((d) => (
              <button
                key={d}
                type="button"
                onClick={() => {
                  setDays(d);
                  setSavedNotice(null);
                }}
                className={`rounded-lg px-2.5 py-1 transition ${
                  days === d
                    ? 'bg-[#b45309] text-white shadow-2xs'
                    : 'text-[#57534e] hover:text-[#0f293a]'
                }`}
              >
                {d === 2 ? '2 天（兩日出海）' : '1 天'}
              </button>
            ))}
          </div>
        </div>

        <div className="space-y-2">
          {RENTAL_GEAR_CATALOG.map((item) => {
            const checked = Boolean(selectedItems[item.id]);
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => toggleGear(item.id)}
                className={`flex w-full items-center justify-between gap-3 rounded-2xl border px-3.5 py-2.5 text-left transition active:scale-[0.99] ${
                  checked
                    ? 'border-[#f59e0b] bg-[#fffbeb] shadow-2xs'
                    : 'border-[#f0ece3] bg-[#faf7f2]'
                }`}
              >
                <div className="flex min-w-0 items-center gap-2.5">
                  <span
                    className={`grid h-5 w-5 shrink-0 place-items-center rounded-md border transition ${
                      checked
                        ? 'border-[#b45309] bg-[#b45309] text-white'
                        : 'border-[#d6cfc2] bg-white text-transparent'
                    }`}
                  >
                    <Check className="h-3.5 w-3.5" />
                  </span>
                  <div className="min-w-0">
                    <div className="text-[14.5px] font-extrabold text-[#0f293a]">
                      {item.name}
                    </div>
                    <div className="truncate text-[11.5px] font-medium text-[#57534e]">
                      {item.hint}
                    </div>
                  </div>
                </div>
                <span className="shrink-0 rounded-full bg-white px-2.5 py-0.5 text-[12.5px] font-extrabold text-[#b45309] shadow-2xs tabular-nums">
                  {item.priceLabel}
                </span>
              </button>
            );
          })}
        </div>

        {/* 尺寸備註欄 */}
        <div>
          <label className="mb-1 block text-[12px] font-bold text-[#57534e]">
            尺寸／身高體重／腳長備註（選填，方便教練提前幫你預留）
          </label>
          <input
            type="text"
            value={sizeNote}
            onChange={(e) => {
              setSizeNote(e.target.value);
              setSavedNotice(null);
            }}
            placeholder="例：168cm / 60kg / 腳長 25cm（男 M）"
            className="w-full rounded-xl border border-[#e7e2d8] bg-[#faf7f2] px-3 py-2 text-[13.5px] font-medium text-[#0f293a] placeholder:text-[#a8a29e] focus:border-[#d97706] focus:bg-white focus:outline-none"
          />
        </div>

        {/* 即時總計卡 */}
        <div className="rounded-2xl border border-[#fde68a] bg-[#fffbeb] p-3.5">
          <div className="flex items-baseline justify-between gap-2">
            <span className="text-[13px] font-bold text-[#92400e]">
              預估應備日幣現金（{days} 天）
            </span>
            <div className="text-right tabular-nums">
              <span className="text-[21px] font-black text-[#b45309]">
                ¥{grandTotalJpy.toLocaleString('zh-TW')}
              </span>
              {grandTotalJpy > 0 && (
                <span className="ml-1.5 text-[12px] font-bold text-[#92400e]/80">
                  (約 NT${approxTwd.toLocaleString('zh-TW')})
                </span>
              )}
            </div>
          </div>
          <p className="mt-1 text-[12px] font-medium leading-relaxed text-[#92400e]">
            ⚠️ 租借費用請於現場繳交「日幣現金」給帶隊教練，建議出發前先備妥日幣零錢。
          </p>

          {myClaimedMember ? (
            <button
              type="button"
              onClick={handleSave}
              disabled={isSaving || isResetting}
              className="mt-2.5 flex min-h-10 w-full items-center justify-center gap-1.5 rounded-xl bg-[#b45309] px-4 text-[13.5px] font-extrabold text-white shadow-xs transition active:scale-[0.99] disabled:opacity-60"
            >
              <span>
                {isSaving
                  ? '同步儲存中...'
                  : `以 ${myClaimedMember.emoji} ${myClaimedMember.name} 身分儲存並同步給教練`}
              </span>
            </button>
          ) : (
            <button
              type="button"
              onClick={onOpenClaimModal}
              className="mt-2.5 flex min-h-10 w-full items-center justify-center gap-1.5 rounded-xl border border-[#f59e0b] bg-white px-4 text-[13px] font-extrabold text-[#b45309] transition active:scale-[0.99]"
            >
              <Lock className="h-3.5 w-3.5" />
              <span>認領並鎖定身分後，可一鍵回報給教練統整</span>
            </button>
          )}

          {(hasAnyInput || Boolean(savedMine)) && (
            <div className="mt-2">
              {confirmReset ? (
                <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-[#fecaca] bg-[#fef2f2] px-3 py-2 text-[12px] font-bold text-[#991b1b]">
                  <span>確定要清空並刪除已同步的租借登記嗎？</span>
                  <div className="flex items-center gap-1.5">
                    <button
                      type="button"
                      onClick={() => setConfirmReset(false)}
                      disabled={isResetting}
                      className="rounded-lg bg-white px-2.5 py-1 text-[12px] font-bold text-[#57534e] shadow-2xs"
                    >
                      取消
                    </button>
                    <button
                      type="button"
                      onClick={handleReset}
                      disabled={isResetting}
                      className="rounded-lg bg-[#dc2626] px-2.5 py-1 text-[12px] font-extrabold text-white shadow-2xs disabled:opacity-60"
                    >
                      {isResetting ? '重置中...' : '確認重置'}
                    </button>
                  </div>
                </div>
              ) : (
                <button
                  type="button"
                  onClick={() => {
                    if (myClaimedMember && savedMine) {
                      setConfirmReset(true);
                    } else {
                      handleReset();
                    }
                  }}
                  disabled={isSaving || isResetting}
                  className="flex min-h-9 w-full items-center justify-center gap-1.5 rounded-xl border border-[#e7e2d8] bg-white px-3 text-[12.5px] font-bold text-[#78716c] transition hover:border-[#fca5a5] hover:text-[#b91c1c] active:scale-[0.99] disabled:opacity-50"
                >
                  <RotateCcw className="h-3.5 w-3.5" />
                  <span>
                    {myClaimedMember && savedMine
                      ? '一鍵重置並刪除已登記資料'
                      : '一鍵清空試算選項'}
                  </span>
                </button>
              )}
            </div>
          )}

          {savedNotice && (
            <p className="mt-2 text-center text-[12.5px] font-extrabold text-[#15803d]">
              ✓ {savedNotice}
            </p>
          )}
        </div>
      </div>

      {/* 教練專屬全團租借統整表 */}
      {isCoachView && coachSummary && (
        <div className="rounded-2xl border border-[#bae6fd] bg-[#f0f9ff] p-3.5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-1.5 text-[14px] font-extrabold text-[#0c4a6e]">
              <Users className="h-4 w-4 text-[#0369a1]" />
              <span>👑 教練專屬・全團裝備租借統整</span>
            </div>
            <button
              type="button"
              onClick={handleCopyCoachSummary}
              className="inline-flex items-center gap-1 rounded-full bg-white px-2.5 py-1 text-[11.5px] font-extrabold text-[#0369a1] shadow-2xs transition active:scale-95"
            >
              <Copy className="h-3 w-3" />
              <span>{copiedSummary ? '已複製清單 ✓' : '複製統整表'}</span>
            </button>
          </div>

          {/* 全團品項件數統計 */}
          <div className="mt-2.5 grid grid-cols-2 gap-1.5">
            {RENTAL_GEAR_CATALOG.map((it) => {
              const qty = coachSummary.itemCounts[it.id] || 0;
              return (
                <div
                  key={it.id}
                  className="flex items-center justify-between rounded-xl bg-white px-2.5 py-1.5 text-[12.5px]"
                >
                  <span className="truncate font-bold text-[#0f293a]">{it.name}</span>
                  <span
                    className={`shrink-0 font-black tabular-nums ${
                      qty > 0 ? 'text-[#b45309]' : 'text-[#a8a29e]'
                    }`}
                  >
                    × {qty}
                  </span>
                </div>
              );
            })}
          </div>

          <div className="mt-2 flex items-center justify-between rounded-xl bg-[#0c4a6e] px-3 py-2 text-[12.5px] font-bold text-white tabular-nums">
            <span>
              已回報 {coachSummary.submittedMembers}/{members.length} 人（{coachSummary.rentingMembers} 人需租借）
            </span>
            <span className="text-[14px] font-black text-[#fde68a]">
              總計 ¥{coachSummary.groupGrandTotalJpy.toLocaleString('zh-TW')}
            </span>
          </div>

          {/* 各成員明細（教練可點擊代填／代編輯） */}
          {coachNotice && (
            <p className="mt-2 rounded-xl bg-[#dcfce7] px-3 py-1.5 text-center text-[12px] font-extrabold text-[#15803d]">
              ✓ {coachNotice}
            </p>
          )}
          <div className="mt-2.5 space-y-1.5">
            {coachSummary.rows.map((row) => {
              const isEditingRow = coachEditMemberId === row.member.id;
              const draftTotalJpy =
                calcRentalDailyTotal(coachDraftItems) * coachDraftDays;
              return (
                <div
                  key={row.member.id}
                  className={`rounded-xl border px-3 py-2 text-[12.5px] transition ${
                    isEditingRow
                      ? 'border-[#0369a1] bg-[#f8fafc] shadow-xs'
                      : 'border-[#dbeafe] bg-white'
                  }`}
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="min-w-0 truncate font-extrabold text-[#0f293a]">
                      {row.member.emoji} {row.displayName}
                    </span>
                    <div className="flex shrink-0 items-center gap-1.5">
                      {row.selection ? (
                        row.picked.length > 0 ? (
                          <span className="font-black text-[#b45309] tabular-nums">
                            ¥{row.totalJpy.toLocaleString('zh-TW')}（{row.days}天）
                          </span>
                        ) : (
                          <span className="font-bold text-[#15803d]">免租借</span>
                        )
                      ) : (
                        <span className="font-semibold text-[#a8a29e]">尚未填寫</span>
                      )}
                      <button
                        type="button"
                        onClick={() => openCoachEdit(row.member.id)}
                        className={`inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[11px] font-extrabold transition active:scale-95 ${
                          isEditingRow
                            ? 'bg-[#0c4a6e] text-white'
                            : 'bg-[#e0f2fe] text-[#0369a1]'
                        }`}
                      >
                        {isEditingRow ? (
                          <>
                            <X className="h-3 w-3" />
                            <span>收起</span>
                          </>
                        ) : (
                          <>
                            <Pencil className="h-3 w-3" />
                            <span>{row.selection ? '編輯' : '代填'}</span>
                          </>
                        )}
                      </button>
                    </div>
                  </div>
                  {!isEditingRow && row.picked.length > 0 && (
                    <p className="mt-0.5 text-[12px] font-semibold text-[#0369a1]">
                      {row.picked.map((p) => p.name).join(' · ')}
                    </p>
                  )}
                  {!isEditingRow && row.selection?.sizeNote && (
                    <p className="mt-0.5 text-[11.5px] font-medium text-[#57534e]">
                      尺寸備註：{row.selection.sizeNote}
                    </p>
                  )}

                  {/* 教練行內代填面板 */}
                  {isEditingRow && (
                    <div className="mt-2.5 space-y-2 border-t border-[#e2e8f0] pt-2.5">
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-[11.5px] font-extrabold text-[#0c4a6e]">
                          ✏️ 教練代填裝備與天數
                        </span>
                        <div className="inline-flex rounded-lg bg-[#e2e8f0]/70 p-0.5 text-[11px] font-extrabold">
                          {([1, 2] as const).map((d) => (
                            <button
                              key={d}
                              type="button"
                              onClick={() => setCoachDraftDays(d)}
                              className={`rounded-md px-2 py-0.5 transition ${
                                coachDraftDays === d
                                  ? 'bg-[#b45309] text-white'
                                  : 'text-[#57534e]'
                              }`}
                            >
                              {d} 天
                            </button>
                          ))}
                        </div>
                      </div>

                      <div className="grid grid-cols-2 gap-1.5">
                        {RENTAL_GEAR_CATALOG.map((item) => {
                          const checked = Boolean(coachDraftItems[item.id]);
                          return (
                            <button
                              key={item.id}
                              type="button"
                              onClick={() =>
                                setCoachDraftItems((prev) => ({
                                  ...prev,
                                  [item.id]: !prev[item.id],
                                }))
                              }
                              className={`flex items-center justify-between gap-1.5 rounded-xl border px-2.5 py-1.5 text-left text-[11.5px] font-bold transition active:scale-95 ${
                                checked
                                  ? 'border-[#f59e0b] bg-[#fffbeb] text-[#92400e]'
                                  : 'border-[#e7e2d8] bg-white text-[#57534e]'
                              }`}
                            >
                              <span className="flex min-w-0 items-center gap-1">
                                <span
                                  className={`grid h-4 w-4 shrink-0 place-items-center rounded border ${
                                    checked
                                      ? 'border-[#b45309] bg-[#b45309] text-white'
                                      : 'border-[#d6cfc2] bg-white text-transparent'
                                  }`}
                                >
                                  <Check className="h-3 w-3" />
                                </span>
                                <span className="truncate">{item.name}</span>
                              </span>
                            </button>
                          );
                        })}
                      </div>

                      <input
                        type="text"
                        value={coachDraftNote}
                        onChange={(e) => setCoachDraftNote(e.target.value)}
                        placeholder="尺寸／身高體重／腳長備註（選填）"
                        className="w-full rounded-xl border border-[#d6d3d1] bg-white px-2.5 py-1.5 text-[12px] font-medium text-[#0f293a] placeholder:text-[#a8a29e] focus:border-[#0369a1] focus:outline-none"
                      />

                      <div className="flex items-center justify-between gap-2 pt-0.5">
                        <span className="text-[11.5px] font-extrabold text-[#b45309] tabular-nums">
                          試算：¥{draftTotalJpy.toLocaleString('zh-TW')}（{coachDraftDays}天）
                        </span>
                        <div className="flex items-center gap-1.5">
                          {row.selection && !coachConfirmReset && (
                            <button
                              type="button"
                              disabled={coachSaving || coachResetting}
                              onClick={() => setCoachConfirmReset(true)}
                              className="inline-flex items-center gap-1 rounded-lg border border-[#fecaca] bg-white px-2.5 py-1 text-[11.5px] font-bold text-[#dc2626] transition active:scale-95 disabled:opacity-50"
                            >
                              <RotateCcw className="h-3 w-3" />
                              <span>清除</span>
                            </button>
                          )}
                          <button
                            type="button"
                            disabled={coachSaving || coachResetting}
                            onClick={() => handleCoachSave(row.member)}
                            className="inline-flex items-center gap-1 rounded-lg bg-[#0369a1] px-3 py-1 text-[11.5px] font-extrabold text-white shadow-2xs transition active:scale-95 disabled:opacity-50"
                          >
                            <Check className="h-3 w-3" />
                            <span>{coachSaving ? '儲存中...' : '儲存代填'}</span>
                          </button>
                        </div>
                      </div>

                      {coachConfirmReset && (
                        <div className="flex items-center justify-between gap-2 rounded-xl border border-[#fecaca] bg-[#fef2f2] px-2.5 py-1.5 text-[11.5px] font-bold text-[#991b1b]">
                          <span>確定清除「{row.member.name}」的租借紀錄？</span>
                          <div className="flex items-center gap-1">
                            <button
                              type="button"
                              onClick={() => setCoachConfirmReset(false)}
                              disabled={coachResetting}
                              className="rounded-md bg-white px-2 py-0.5 text-[11px] font-bold text-[#57534e]"
                            >
                              取消
                            </button>
                            <button
                              type="button"
                              onClick={() => handleCoachReset(row.member)}
                              disabled={coachResetting}
                              className="rounded-md bg-[#dc2626] px-2 py-0.5 text-[11px] font-extrabold text-white disabled:opacity-50"
                            >
                              {coachResetting ? '清除中...' : '確認清除'}
                            </button>
                          </div>
                        </div>
                      )}
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        </div>
      )}
    </div>
  );
}
