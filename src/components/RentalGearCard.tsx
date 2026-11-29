import React, { useState, useEffect, useMemo } from 'react';
import { Check, Copy, Lock, Users } from 'lucide-react';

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
  onSaveRental: (selection: MemberRentalSelection) => Promise<boolean>;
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
  onOpenClaimModal,
}: RentalGearCardProps) {
  const [selectedItems, setSelectedItems] = useState<Record<string, boolean>>(
    () => savedMine?.items || {}
  );
  const [days, setDays] = useState<1 | 2>(() => savedMine?.days || 2);
  const [sizeNote, setSizeNote] = useState<string>(() => savedMine?.sizeNote || '');
  const [isSaving, setIsSaving] = useState(false);
  const [savedNotice, setSavedNotice] = useState<string | null>(null);
  const [copiedSummary, setCopiedSummary] = useState(false);

  const syncKey = `${activeGroupId}_${myClaimedMember?.id || 'guest'}_${savedMine?.updatedAt || 0}`;

  useEffect(() => {
    setSelectedItems(savedMine?.items || {});
    setDays(savedMine?.days || 2);
    setSizeNote(savedMine?.sizeNote || '');
    setSavedNotice(null);
  }, [syncKey, savedMine]);

  const dailyTotal = useMemo(() => calcRentalDailyTotal(selectedItems), [selectedItems]);
  const grandTotalJpy = dailyTotal * days;
  const approxTwd = Math.round(grandTotalJpy / Math.max(fxJpyPerTwd, 0.1));

  const toggleGear = (id: string) => {
    setSelectedItems((prev) => ({ ...prev, [id]: !prev[id] }));
    setSavedNotice(null);
  };

  const handleSave = async () => {
    if (!myClaimedMember || isSaving) return;
    setIsSaving(true);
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
              disabled={isSaving}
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

          {/* 各成員明細 */}
          <div className="mt-2.5 space-y-1.5">
            {coachSummary.rows.map((row) => (
              <div
                key={row.member.id}
                className="rounded-xl border border-[#dbeafe] bg-white px-3 py-2 text-[12.5px]"
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="font-extrabold text-[#0f293a]">
                    {row.member.emoji} {row.displayName}
                  </span>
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
                </div>
                {row.picked.length > 0 && (
                  <p className="mt-0.5 text-[12px] font-semibold text-[#0369a1]">
                    {row.picked.map((p) => p.name).join(' · ')}
                  </p>
                )}
                {row.selection?.sizeNote && (
                  <p className="mt-0.5 text-[11.5px] font-medium text-[#57534e]">
                    尺寸備註：{row.selection.sizeNote}
                  </p>
                )}
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}
