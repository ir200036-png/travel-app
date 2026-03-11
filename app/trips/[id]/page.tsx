"use client";

import Link from "next/link";
import { useEffect, useMemo, useState } from "react";
import { useParams } from "next/navigation";
import { supabase } from "@/lib/supabase";

type Trip = {
  id: string;
  title: string;
  start_date: string;
  end_date: string;
};

type EventItem = {
  id: number;
  trip_id: string;
  title: string;
  day: string | null;
  start_time: string | null;
  end_time: string | null;
  location_url: string | null;
  parent_event_id: number | null;
  branch_group: string | null;
  branch: string | null;
  is_default: boolean | null;
};

type TripBranchChoice = {
  id: string;
  trip_id: string;
  branch_group: string;
  selected_branch: string;
};

type BranchChoicesMap = {
  [branchGroup: string]: string;
};

type VisibleEvent = {
  event: EventItem;
  depth: number;
};

type BranchGroupMap = {
  [branchGroup: string]: EventItem[];
};

export default function TripDetailPage() {
  const params = useParams();
  const rawId = params?.id;
  const tripId = Array.isArray(rawId) ? rawId[0] : rawId ?? "";

  const [trip, setTrip] = useState<Trip | null>(null);
  const [events, setEvents] = useState<EventItem[]>([]);
  const [branchChoices, setBranchChoices] = useState<BranchChoicesMap>({});
  const [loading, setLoading] = useState(true);
  const [savingBranchGroup, setSavingBranchGroup] = useState<string | null>(null);
  const [errorMessage, setErrorMessage] = useState("");

  const fetchTripDetail = async () => {
    if (!tripId) return;

    setLoading(true);
    setErrorMessage("");

    const { data: tripData, error: tripError } = await supabase
      .from("trips")
      .select("*")
      .eq("id", tripId)
      .single();

    if (tripError) {
      setErrorMessage("旅行データの取得に失敗しました。");
      setLoading(false);
      return;
    }

    const { data: eventsData, error: eventsError } = await supabase
      .from("events")
      .select("*")
      .eq("trip_id", tripId)
      .order("day", { ascending: true })
      .order("start_time", { ascending: true });

    if (eventsError) {
      setErrorMessage("予定データの取得に失敗しました。");
      setLoading(false);
      return;
    }

    const { data: branchChoiceData, error: branchChoiceError } = await supabase
      .from("trip_branch_choices")
      .select("*")
      .eq("trip_id", tripId);

    if (branchChoiceError) {
      setErrorMessage("分岐選択データの取得に失敗しました。");
      setLoading(false);
      return;
    }

    const choiceMap: BranchChoicesMap = {};
    ((branchChoiceData as TripBranchChoice[]) ?? []).forEach((item) => {
      choiceMap[item.branch_group] = item.selected_branch;
    });

    setTrip(tripData as Trip);
    setEvents((eventsData as EventItem[]) ?? []);
    setBranchChoices(choiceMap);
    setLoading(false);
  };

  useEffect(() => {
    fetchTripDetail();
  }, [tripId]);

  const childrenMap = useMemo(() => {
    const map: { [parentId: string]: EventItem[] } = {};

    events.forEach((event) => {
      const key = event.parent_event_id == null ? "root" : String(event.parent_event_id);
      if (!map[key]) {
        map[key] = [];
      }
      map[key].push(event);
    });

    Object.keys(map).forEach((key) => {
      map[key].sort((a, b) => {
        const dayA = Number(a.day ?? "9999");
        const dayB = Number(b.day ?? "9999");
        if (dayA !== dayB) return dayA - dayB;

        const startA = a.start_time ?? "";
        const startB = b.start_time ?? "";
        if (startA !== startB) return startA.localeCompare(startB);

        return a.title.localeCompare(b.title);
      });
    });

    return map;
  }, [events]);

  const rootEvents = useMemo(() => {
    return childrenMap["root"] ?? [];
  }, [childrenMap]);

  const getDefaultBranchForGroup = (
    branchGroup: string,
    candidates: EventItem[],
    currentChoices: BranchChoicesMap
  ) => {
    const savedChoice = currentChoices[branchGroup];
    if (savedChoice) return savedChoice;

    const defaultEvent = candidates.find((event) => event.is_default === true && event.branch);
    if (defaultEvent?.branch) return defaultEvent.branch;

    const firstBranchedEvent = candidates.find(
      (event) => event.branch && event.branch !== "main"
    );
    if (firstBranchedEvent?.branch) return firstBranchedEvent.branch;

    return "";
  };

  const handleBranchSelect = async (branchGroup: string, branch: string) => {
    if (!tripId || !branchGroup || !branch) return;

    setSavingBranchGroup(branchGroup);

    const { error } = await supabase
      .from("trip_branch_choices")
      .upsert(
        {
          trip_id: tripId,
          branch_group: branchGroup,
          selected_branch: branch,
        },
        {
          onConflict: "trip_id,branch_group",
        }
      );

    if (error) {
      alert(
        "分岐の保存に失敗しました。trip_branch_choices の一意制約が不足している可能性があります。"
      );
      setSavingBranchGroup(null);
      return;
    }

    setBranchChoices((prev) => ({
      ...prev,
      [branchGroup]: branch,
    }));

    setSavingBranchGroup(null);
  };

  const formatTime = (start: string | null, end: string | null) => {
    if (start && end) return `${start}〜${end}`;
    if (start) return `${start}〜`;
    if (end) return `〜${end}`;
    return "時間未設定";
  };

  const formatDay = (day: string | null) => {
    if (!day) return "DAY未設定";
    return `DAY ${day}`;
  };

  const getDateFromTripDay = (tripData: Trip, day: number | null) => {
    if (!day || !tripData.start_date) return "";

    const base = new Date(`${tripData.start_date}T00:00:00`);
    base.setDate(base.getDate() + (day - 1));

    const yyyy = base.getFullYear();
    const mm = String(base.getMonth() + 1).padStart(2, "0");
    const dd = String(base.getDate()).padStart(2, "0");

    return `${yyyy}-${mm}-${dd}`;
  };

  const getTripDays = (startDate: string, endDate: string) => {
    const days: { dayNumber: number; dateText: string }[] = [];

    const start = new Date(`${startDate}T00:00:00`);
    const end = new Date(`${endDate}T00:00:00`);

    let current = new Date(start);
    let count = 1;

    while (current <= end) {
      const yyyy = current.getFullYear();
      const mm = String(current.getMonth() + 1).padStart(2, "0");
      const dd = String(current.getDate()).padStart(2, "0");

      days.push({
        dayNumber: count,
        dateText: `${yyyy}-${mm}-${dd}`,
      });

      current.setDate(current.getDate() + 1);
      count += 1;
    }

    return days;
  };

  const tripDays = useMemo(() => {
    if (!trip?.start_date || !trip?.end_date) return [];
    return getTripDays(trip.start_date, trip.end_date);
  }, [trip]);

  const timelineHours = useMemo(() => {
    const slots: { dayNumber: number; dateText: string; hourText: string }[] = [];

    tripDays.forEach((tripDay) => {
      for (let hour = 0; hour < 24; hour += 1) {
        slots.push({
          dayNumber: tripDay.dayNumber,
          dateText: tripDay.dateText,
          hourText: `${String(hour).padStart(2, "0")}:00`,
        });
      }
    });

    return slots;
  }, [tripDays]);

  const visibleEvents = useMemo(() => {
    const result: VisibleEvent[] = [];

    const walk = (event: EventItem, depth: number) => {
      result.push({ event, depth });

      const allChildren = childrenMap[String(event.id)] ?? [];

      const mergedChildren = allChildren.filter((child) => {
        return child.branch === "main";
      });

      mergedChildren.forEach((child) => {
        walk(child, depth + 1);
      });

      const groupedBranches: BranchGroupMap = {};
      allChildren.forEach((child) => {
        if (child.branch_group && child.branch && child.branch !== "main") {
          if (!groupedBranches[child.branch_group]) {
            groupedBranches[child.branch_group] = [];
          }
          groupedBranches[child.branch_group].push(child);
        }
      });

      Object.entries(groupedBranches).forEach(([branchGroup, candidates]) => {
        const selectedBranch = getDefaultBranchForGroup(branchGroup, candidates, branchChoices);
        const selectedChildren = candidates.filter((child) => child.branch === selectedBranch);

        selectedChildren.forEach((child) => {
          walk(child, depth + 1);
        });
      });

      const plainChildren = allChildren.filter((child) => {
        return !child.branch_group && !child.branch;
      });

      plainChildren.forEach((child) => {
        walk(child, depth + 1);
      });
    };

    rootEvents.forEach((root) => {
      walk(root, 0);
    });

    result.sort((a, b) => {
      const dayA = Number(a.event.day ?? "9999");
      const dayB = Number(b.event.day ?? "9999");
      if (dayA !== dayB) return dayA - dayB;

      const startA = a.event.start_time ?? "";
      const startB = b.event.start_time ?? "";
      if (startA !== startB) return startA.localeCompare(startB);

      return a.event.title.localeCompare(b.event.title);
    });

    return result;
  }, [childrenMap, rootEvents, branchChoices]);

  const eventsBySlot = useMemo(() => {
    const map: { [key: string]: VisibleEvent[] } = {};

    visibleEvents.forEach((item) => {
      const dayNumber = Number(item.event.day ?? "0");
      const hour = item.event.start_time
        ? item.event.start_time.slice(0, 2)
        : "99";

      const key = `${dayNumber}-${hour}`;

      if (!map[key]) {
        map[key] = [];
      }

      map[key].push(item);
    });

    Object.keys(map).forEach((key) => {
      map[key].sort((a, b) => {
        const timeA = a.event.start_time ?? "";
        const timeB = b.event.start_time ?? "";
        if (timeA !== timeB) return timeA.localeCompare(timeB);

        return a.event.title.localeCompare(b.event.title);
      });
    });

    return map;
  }, [visibleEvents]);

  const branchGroupsByParent = useMemo(() => {
    const map: { [parentId: string]: BranchGroupMap } = {};

    events.forEach((event) => {
      if (event.parent_event_id == null) return;
      if (!event.branch_group) return;
      if (!event.branch) return;
      if (event.branch === "main") return;

      const parentId = String(event.parent_event_id);

      if (!map[parentId]) {
        map[parentId] = {};
      }

      if (!map[parentId][event.branch_group]) {
        map[parentId][event.branch_group] = [];
      }

      map[parentId][event.branch_group].push(event);
    });

    return map;
  }, [events]);

  const branchLabelToText = (branch: string) => {
    if (branch === "A") return "Aルート";
    if (branch === "B") return "Bルート";
    if (branch === "C") return "Cルート";
    return branch;
  };

  const renderBranchSelector = (parentEventId: number) => {
    const groupMap = branchGroupsByParent[String(parentEventId)];
    if (!groupMap) return null;

    const entries = Object.entries(groupMap);
    if (entries.length === 0) return null;

    return (
      <div className="mt-3 space-y-3">
        {entries.map(([branchGroup, candidates]) => {
          const uniqueBranches = Array.from(
            new Set(
              candidates
                .map((item) => item.branch)
                .filter((branch): branch is string => Boolean(branch))
            )
          ).sort((a, b) => a.localeCompare(b));

          const selectedBranch = getDefaultBranchForGroup(
            branchGroup,
            candidates,
            branchChoices
          );

          const gridClass =
            uniqueBranches.length <= 1
              ? "grid-cols-1"
              : uniqueBranches.length === 2
              ? "grid-cols-2"
              : uniqueBranches.length === 3
              ? "grid-cols-3"
              : "grid-cols-2 md:grid-cols-4";

          return (
            <div
              key={branchGroup}
              className="rounded-lg border border-purple-200 bg-purple-50 p-3"
            >
              <p className="text-xs font-semibold text-purple-900">
                この先の分岐
              </p>
              <p className="mt-1 text-xs text-purple-700">
                現在選択中: {selectedBranch ? branchLabelToText(selectedBranch) : "未選択"}
              </p>

              <div className={`mt-3 grid gap-3 ${gridClass}`}>
                {uniqueBranches.map((branch) => {
                  const isSelected = selectedBranch === branch;

                  const previewEvents = candidates
                    .filter((item) => item.branch === branch)
                    .sort((a, b) => {
                      const dayA = Number(a.day ?? "9999");
                      const dayB = Number(b.day ?? "9999");
                      if (dayA !== dayB) return dayA - dayB;

                      const startA = a.start_time ?? "";
                      const startB = b.start_time ?? "";
                      if (startA !== startB) return startA.localeCompare(startB);

                      return a.title.localeCompare(b.title);
                    });

                  return (
                    <div
                      key={branch}
                      className={`rounded-xl border p-3 ${
                        isSelected
                          ? "border-purple-600 bg-white ring-2 ring-purple-200"
                          : "border-purple-300 bg-white"
                      }`}
                    >
                      <button
                        onClick={() => handleBranchSelect(branchGroup, branch)}
                        disabled={savingBranchGroup === branchGroup}
                        className={`w-full rounded-xl px-3 py-3 text-sm font-semibold transition ${
                          isSelected
                            ? "bg-purple-600 text-white"
                            : "border border-purple-300 bg-white text-purple-700 hover:bg-purple-100"
                        }`}
                      >
                        {savingBranchGroup === branchGroup && isSelected
                          ? "保存中..."
                          : branchLabelToText(branch)}
                      </button>

                      <div className="mt-3 space-y-2">
                        {previewEvents.length > 0 ? (
                          previewEvents.map((previewEvent) => (
                            <div
                              key={previewEvent.id}
                              className="rounded-lg border border-gray-200 bg-gray-50 p-2"
                            >
                              <p className="text-[11px] text-gray-500">
                                {formatDay(previewEvent.day)} / {formatTime(previewEvent.start_time, previewEvent.end_time)}
                              </p>
                              <p className="mt-1 text-xs font-semibold text-gray-800">
                                {previewEvent.title}
                              </p>
                            </div>
                          ))
                        ) : (
                          <div className="rounded-lg border border-dashed border-gray-200 bg-gray-50 p-2 text-xs text-gray-400">
                            予定なし
                          </div>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          );
        })}
      </div>
    );
  };

  const renderTimelineEventCard = (item: VisibleEvent) => {
    const { event, depth } = item;
    const dateText = trip ? getDateFromTripDay(trip, Number(event.day ?? "0")) : "";
    const indentPx = Math.min(depth * 28, 140);

    const isMergedToMain = event.branch === "main";
    const isBranchEvent =
      event.branch === "A" || event.branch === "B" || event.branch === "C";

    return (
      <div
        key={event.id}
        className="relative"
        style={{ marginLeft: `${indentPx}px` }}
      >
        {depth > 0 && (
          <div
            className="absolute left-[-18px] top-6 h-[2px] bg-gray-300"
            style={{ width: "18px" }}
          />
        )}

        <div className="rounded-xl border bg-white p-4 shadow-sm">
          <div className="flex flex-col gap-3 md:flex-row md:items-start md:justify-between">
            <div className="min-w-0 flex-1">
              <p className="text-xs text-gray-500">
                {formatDay(event.day)} / {dateText} / {formatTime(event.start_time, event.end_time)}
              </p>

              <h3 className="mt-1 break-words text-base font-bold text-gray-900">
                {event.title}
              </h3>

              <div className="mt-2 flex flex-wrap gap-2 text-xs">
                {isMergedToMain && (
                  <span className="rounded-full bg-green-100 px-2 py-1 text-green-700">
                    本予定に戻る
                  </span>
                )}

                {isBranchEvent && event.branch && (
                  <span className="rounded-full bg-purple-100 px-2 py-1 text-purple-700">
                    {branchLabelToText(event.branch)}
                  </span>
                )}

                {event.is_default === true && isBranchEvent && (
                  <span className="rounded-full bg-blue-100 px-2 py-1 text-blue-700">
                    初期表示ルート
                  </span>
                )}

                {!event.parent_event_id && (
                  <span className="rounded-full bg-gray-100 px-2 py-1 text-gray-700">
                    ルート予定
                  </span>
                )}
              </div>

              {event.location_url && (
                <a
                  href={event.location_url}
                  target="_blank"
                  rel="noreferrer"
                  className="mt-3 inline-block break-all text-sm text-blue-600 underline"
                >
                  場所URLを開く
                </a>
              )}

              {renderBranchSelector(event.id)}
            </div>

            <div className="shrink-0">
              <Link
                href={`/trips/${tripId}/events/${event.id}`}
                className="inline-block rounded-lg bg-gray-800 px-4 py-2 text-sm font-medium text-white hover:bg-gray-700"
              >
                編集
              </Link>
            </div>
          </div>
        </div>
      </div>
    );
  };

  if (loading) {
    return (
      <main className="mx-auto max-w-6xl p-6">
        <p className="text-gray-600">読み込み中...</p>
      </main>
    );
  }

  if (errorMessage) {
    return (
      <main className="mx-auto max-w-6xl p-6">
        <p className="text-red-600">{errorMessage}</p>
      </main>
    );
  }

  if (!trip) {
    return (
      <main className="mx-auto max-w-6xl p-6">
        <p className="text-gray-600">旅行が見つかりませんでした。</p>
      </main>
    );
  }

  return (
    <main className="mx-auto max-w-6xl p-6">
      <div className="mb-6 flex flex-col gap-4 md:flex-row md:items-start md:justify-between">
        <div>
          <Link href="/trips" className="text-sm text-blue-600 underline">
            ← 旅行一覧へ戻る
          </Link>

          <h1 className="mt-3 text-3xl font-bold text-gray-900">
            {trip.title}
          </h1>

          <p className="mt-2 text-sm text-gray-600">
            {trip.start_date} 〜 {trip.end_date}
          </p>

          <p className="mt-3 text-sm text-gray-700">
            旅行全体を1本の縦タイムラインで表示しています。分岐がある予定では、A / B / C を切り替えられます。
          </p>
        </div>

        <div className="flex flex-wrap gap-2">
          <Link
            href={`/trips/${tripId}/events/new`}
            className="rounded-lg bg-blue-600 px-4 py-2 text-sm font-medium text-white hover:bg-blue-500"
          >
            ＋ 予定追加
          </Link>

          <Link
            href={`/trips/${tripId}/live`}
            className="rounded-lg bg-green-600 px-4 py-2 text-sm font-medium text-white hover:bg-green-500"
          >
            旅行中モード
          </Link>
        </div>
      </div>

      <div className="mb-6 rounded-xl border bg-blue-50 p-4 text-sm text-blue-900">
        <p className="font-semibold">この画面の見方</p>
        <ul className="mt-2 list-disc space-y-1 pl-5">
          <li>親予定がないものは、旅行全体のルート予定です</li>
          <li>A / B / C は分岐ルートです</li>
          <li>「本予定に戻る」は、分岐のあとにメインルートへ合流する予定です</li>
          <li>分岐ボタンを押すと、この旅行で使うルートを保存できます</li>
        </ul>
      </div>

      <section>
        <h2 className="mb-3 text-xl font-bold text-gray-900">
          旅行タイムライン
        </h2>

        <div className="rounded-2xl border bg-white p-4 shadow-sm">
          {timelineHours.length === 0 ? (
            <p className="text-sm text-gray-600">旅行期間がありません。</p>
          ) : (
            <div className="relative">
              <div className="absolute bottom-0 left-[92px] top-0 w-[2px] bg-gray-300" />

              <div className="space-y-0">
                {timelineHours.map((slot, index) => {
                  const slotKey = `${slot.dayNumber}-${slot.hourText.slice(0, 2)}`;
                  const slotEvents = eventsBySlot[slotKey] ?? [];

                  const prevSlot = timelineHours[index - 1];
                  const isFirstOfDay =
                    index === 0 || prevSlot?.dayNumber !== slot.dayNumber;

                  return (
                    <div
                      key={`${slot.dayNumber}-${slot.hourText}`}
                      className="relative"
                    >
                      {isFirstOfDay && (
                        <div className="mb-2 pt-2">
                          <div className="ml-[120px] rounded-lg bg-gray-100 px-3 py-2 text-sm font-semibold text-gray-800">
                            DAY {slot.dayNumber} / {slot.dateText}
                          </div>
                        </div>
                      )}

                      <div className="flex gap-4 py-3">
                        <div className="w-20 shrink-0 text-right text-sm text-gray-500">
                          {slot.hourText}
                        </div>

                        <div className="relative w-4 shrink-0">
                          <div className="absolute left-[6px] top-2 h-3 w-3 rounded-full border-2 border-white bg-gray-400" />
                        </div>

                        <div className="flex-1 space-y-3 pb-2">
                          {slotEvents.length > 0 ? (
                            slotEvents.map((item) => renderTimelineEventCard(item))
                          ) : (
                            <div className="min-h-[24px] text-sm text-gray-300">
                              &nbsp;
                            </div>
                          )}
                        </div>
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          )}
        </div>
      </section>
    </main>
  );
}