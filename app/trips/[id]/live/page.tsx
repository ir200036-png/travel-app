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

type BranchGroupMap = {
  [branchGroup: string]: EventItem[];
};

type VisibleEvent = {
  event: EventItem;
  depth: number;
  startDateTime: Date | null;
  endDateTime: Date | null;
};

export default function TripLivePage() {
  const params = useParams();
  const rawId = params?.id;
  const tripId = Array.isArray(rawId) ? rawId[0] : rawId ?? "";

  const [trip, setTrip] = useState<Trip | null>(null);
  const [events, setEvents] = useState<EventItem[]>([]);
  const [branchChoices, setBranchChoices] = useState<BranchChoicesMap>({});
  const [loading, setLoading] = useState(true);
  const [savingBranchGroup, setSavingBranchGroup] = useState<string | null>(null);
  const [errorMessage, setErrorMessage] = useState("");
  const [now, setNow] = useState(new Date());

  const fetchData = async () => {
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
    fetchData();
  }, [tripId]);

  useEffect(() => {
    const timer = window.setInterval(() => {
      setNow(new Date());
    }, 60 * 1000);

    return () => window.clearInterval(timer);
  }, []);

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
      alert("分岐の保存に失敗しました。");
      setSavingBranchGroup(null);
      return;
    }

    setBranchChoices((prev) => ({
      ...prev,
      [branchGroup]: branch,
    }));

    setSavingBranchGroup(null);
  };

  const branchLabelToText = (branch: string) => {
    if (branch === "A") return "Aルート";
    if (branch === "B") return "Bルート";
    if (branch === "C") return "Cルート";
    return branch;
  };

  const formatTimeRange = (start: string | null, end: string | null) => {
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

  const buildDateTime = (tripData: Trip, dayText: string | null, timeText: string | null) => {
    if (!tripData.start_date || !dayText || !timeText) return null;

    const dayNumber = Number(dayText);
    if (!Number.isFinite(dayNumber) || dayNumber <= 0) return null;

    const [hourText, minuteText] = timeText.split(":");
    const hour = Number(hourText);
    const minute = Number(minuteText);

    if (!Number.isFinite(hour) || !Number.isFinite(minute)) return null;

    const base = new Date(`${tripData.start_date}T00:00:00`);
    base.setDate(base.getDate() + (dayNumber - 1));
    base.setHours(hour, minute, 0, 0);

    return base;
  };

  const rootEvents = useMemo(() => {
    return childrenMap["root"] ?? [];
  }, [childrenMap]);

  const visibleEvents = useMemo(() => {
    if (!trip) return [];

    const result: VisibleEvent[] = [];

    const walk = (event: EventItem, depth: number) => {
      result.push({
        event,
        depth,
        startDateTime: buildDateTime(trip, event.day, event.start_time),
        endDateTime: buildDateTime(trip, event.day, event.end_time),
      });

      const allChildren = childrenMap[String(event.id)] ?? [];

      const mergedChildren = allChildren.filter((child) => child.branch === "main");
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
      const aStart = a.startDateTime?.getTime() ?? Number.MAX_SAFE_INTEGER;
      const bStart = b.startDateTime?.getTime() ?? Number.MAX_SAFE_INTEGER;
      if (aStart !== bStart) return aStart - bStart;

      const dayA = Number(a.event.day ?? "9999");
      const dayB = Number(b.event.day ?? "9999");
      if (dayA !== dayB) return dayA - dayB;

      return a.event.title.localeCompare(b.event.title);
    });

    return result;
  }, [trip, childrenMap, rootEvents, branchChoices]);

  const currentEvent = useMemo(() => {
    return (
      visibleEvents.find((item) => {
        if (!item.startDateTime || !item.endDateTime) return false;
        return item.startDateTime.getTime() <= now.getTime() && now.getTime() < item.endDateTime.getTime();
      }) ?? null
    );
  }, [visibleEvents, now]);

  const nextEvent = useMemo(() => {
    if (currentEvent) {
      return (
        visibleEvents.find((item) => {
          if (!item.startDateTime) return false;
          return item.startDateTime.getTime() > currentEvent.startDateTime!.getTime();
        }) ?? null
      );
    }

    return (
      visibleEvents.find((item) => {
        if (!item.startDateTime) return false;
        return item.startDateTime.getTime() > now.getTime();
      }) ?? null
    );
  }, [visibleEvents, currentEvent, now]);

  const currentTimeText = useMemo(() => {
    return now.toLocaleString("ja-JP", {
      year: "numeric",
      month: "2-digit",
      day: "2-digit",
      hour: "2-digit",
      minute: "2-digit",
    });
  }, [now]);

  const nextBranchTarget = useMemo(() => {
    if (visibleEvents.length === 0) return null;

    let startIndex = 0;

    if (currentEvent) {
      const currentIndex = visibleEvents.findIndex(
        (item) => item.event.id === currentEvent.event.id
      );
      startIndex = currentIndex >= 0 ? currentIndex : 0;
    } else if (nextEvent) {
      const nextIndex = visibleEvents.findIndex(
        (item) => item.event.id === nextEvent.event.id
      );
      startIndex = nextIndex >= 0 ? nextIndex : 0;
    }

    for (let i = startIndex; i < visibleEvents.length; i += 1) {
      const item = visibleEvents[i];
      const groupMap = branchGroupsByParent[String(item.event.id)];

      if (groupMap && Object.keys(groupMap).length > 0) {
        return item;
      }
    }

    return null;
  }, [visibleEvents, currentEvent, nextEvent, branchGroupsByParent]);

  const renderEventCard = (
    label: string,
    item: VisibleEvent | null,
    emptyText: string
  ) => {
    return (
      <section className="rounded-2xl border bg-white p-5 shadow-sm">
        <h2 className="text-xl font-bold text-gray-900">{label}</h2>

        {!item ? (
          <div className="mt-4 rounded-xl border bg-gray-50 p-4 text-gray-600">
            {emptyText}
          </div>
        ) : (
          <div className="mt-4 rounded-xl border p-4">
            <p className="text-xs text-gray-500">
              {formatDay(item.event.day)}
              {trip ? ` / ${getDateFromTripDay(trip, Number(item.event.day ?? "0"))}` : ""}
              {" / "}
              {formatTimeRange(item.event.start_time, item.event.end_time)}
            </p>

            <h3 className="mt-2 text-2xl font-bold text-gray-900">
              {item.event.title}
            </h3>

            <div className="mt-3 flex flex-wrap gap-2 text-xs">
              {item.event.branch === "main" && (
                <span className="rounded-full bg-green-100 px-2 py-1 text-green-700">
                  本予定に戻る
                </span>
              )}

              {(item.event.branch === "A" ||
                item.event.branch === "B" ||
                item.event.branch === "C") && (
                <span className="rounded-full bg-purple-100 px-2 py-1 text-purple-700">
                  {branchLabelToText(item.event.branch)}
                </span>
              )}

              {!item.event.parent_event_id && (
                <span className="rounded-full bg-gray-100 px-2 py-1 text-gray-700">
                  ルート予定
                </span>
              )}
            </div>

            {item.event.location_url && (
              <a
                href={item.event.location_url}
                target="_blank"
                rel="noreferrer"
                className="mt-4 inline-block break-all text-sm text-blue-600 underline"
              >
                場所URLを開く
              </a>
            )}

            <div className="mt-4">
              <Link
                href={`/trips/${tripId}/events/${item.event.id}`}
                className="inline-block rounded-lg bg-gray-800 px-4 py-2 text-sm font-medium text-white hover:bg-gray-700"
              >
                この予定を編集
              </Link>
            </div>
          </div>
        )}
      </section>
    );
  };

  if (loading) {
    return (
      <main className="mx-auto max-w-5xl p-6">
        <p className="text-gray-600">読み込み中...</p>
      </main>
    );
  }

  if (errorMessage) {
    return (
      <main className="mx-auto max-w-5xl p-6">
        <p className="text-red-600">{errorMessage}</p>
      </main>
    );
  }

  if (!trip) {
    return (
      <main className="mx-auto max-w-5xl p-6">
        <p className="text-gray-600">旅行が見つかりませんでした。</p>
      </main>
    );
  }

  return (
    <main className="mx-auto max-w-5xl p-6">
      <div className="mb-6 flex flex-col gap-4 md:flex-row md:items-start md:justify-between">
        <div>
          <Link href={`/trips/${tripId}`} className="text-sm text-blue-600 underline">
            ← 旅行詳細へ戻る
          </Link>

          <h1 className="mt-3 text-3xl font-bold text-gray-900">
            旅行中モード
          </h1>

          <p className="mt-2 text-sm text-gray-600">
            {trip.title} / {trip.start_date} 〜 {trip.end_date}
          </p>

          <p className="mt-2 text-sm text-gray-700">
            現在時刻: {currentTimeText}
          </p>
        </div>

      </div>

      <div className="mb-6 rounded-xl border bg-blue-50 p-4 text-sm text-blue-900">
        <p className="font-semibold">この画面の見方</p>
        <ul className="mt-2 list-disc space-y-1 pl-5">
          <li>表示対象は、本予定と現在選択中の分岐だけです</li>
          <li>「現在の予定」は、今この時刻に含まれている予定です</li>
          <li>「次の予定」は、現在の予定の次に来る予定です</li>
          <li>「次の分岐切替」では、直近で必要な分岐だけ変更できます</li>
          <li>時間未設定の予定は、現在/次の自動判定には入りません</li>
        </ul>
      </div>

      <div className="grid gap-6 md:grid-cols-2">
        {renderEventCard("現在の予定", currentEvent, "現在の予定はありません。")}
        {renderEventCard("次の予定", nextEvent, "次の予定はありません。")}
      </div>

      <section className="mt-6 rounded-2xl border bg-white p-5 shadow-sm">
        <h2 className="text-xl font-bold text-gray-900">次の分岐切替</h2>
        <p className="mt-2 text-sm text-gray-600">
          直近で必要な分岐だけ表示しています。
        </p>

        {!nextBranchTarget ? (
          <div className="mt-4 rounded-xl border bg-gray-50 p-4 text-gray-600">
            この先に分岐はありません。
          </div>
        ) : (
          <div className="mt-4 rounded-xl border p-4">
            <p className="text-sm font-semibold text-gray-900">
              親予定: {nextBranchTarget.event.title}
            </p>
            <p className="mt-1 text-xs text-gray-500">
              {formatDay(nextBranchTarget.event.day)}
              {trip
                ? ` / ${getDateFromTripDay(trip, Number(nextBranchTarget.event.day ?? "0"))}`
                : ""}
              {" / "}
              {formatTimeRange(
                nextBranchTarget.event.start_time,
                nextBranchTarget.event.end_time
              )}
            </p>

            <div className="mt-4 space-y-3">
              {Object.entries(
                branchGroupsByParent[String(nextBranchTarget.event.id)] ?? {}
              ).map(([branchGroup, candidates]) => {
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

                return (
                  <div
                    key={branchGroup}
                    className="rounded-lg border border-purple-200 bg-purple-50 p-3"
                  >
                    <p className="text-xs font-semibold text-purple-900">
                      この先の分岐
                    </p>
                    <p className="mt-1 text-xs text-purple-700">
                      現在選択中:{" "}
                      {selectedBranch ? branchLabelToText(selectedBranch) : "未選択"}
                    </p>

                    <div className="mt-2 flex flex-wrap gap-2">
                      {uniqueBranches.map((branch) => {
                        const isSelected = selectedBranch === branch;

                        return (
                          <button
                            key={branch}
                            onClick={() => handleBranchSelect(branchGroup, branch)}
                            disabled={savingBranchGroup === branchGroup}
                            className={`rounded-lg px-3 py-2 text-sm font-medium ${
                              isSelected
                                ? "bg-purple-600 text-white"
                                : "border border-purple-300 bg-white text-purple-700"
                            }`}
                          >
                            {savingBranchGroup === branchGroup && isSelected
                              ? "保存中..."
                              : branchLabelToText(branch)}
                          </button>
                        );
                      })}
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        )}
      </section>
    </main>
  );
}