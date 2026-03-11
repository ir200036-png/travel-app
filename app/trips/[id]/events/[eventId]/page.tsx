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
  day: string | number | null;
  start_time: string | null;
  end_time: string | null;
  location_url: string | null;
  parent_event_id: number | null;
  branch_group: string | null;
  branch: string | null;
  is_default: boolean | null;
};

type RouteType = "none" | "main" | "A" | "B" | "C";

export default function EditEventPage() {
  const params = useParams();

  const rawTripId = params?.id;
  const rawEventId = params?.eventId;

  const tripId = Array.isArray(rawTripId) ? rawTripId[0] : rawTripId ?? "";
  const eventIdText = Array.isArray(rawEventId) ? rawEventId[0] : rawEventId ?? "";
  const eventId = Number(eventIdText);

  const [trip, setTrip] = useState<Trip | null>(null);
  const [eventData, setEventData] = useState<EventItem | null>(null);
  const [parentEvents, setParentEvents] = useState<EventItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const [message, setMessage] = useState("");

  const [title, setTitle] = useState("");
  const [day, setDay] = useState("1");
  const [startTime, setStartTime] = useState("");
  const [endTime, setEndTime] = useState("");
  const [locationUrl, setLocationUrl] = useState("");
  const [parentEventId, setParentEventId] = useState("");
  const [routeType, setRouteType] = useState<RouteType>("none");
  const [isDefault, setIsDefault] = useState(false);

  const fetchInitialData = async () => {
    if (!tripId || !eventId) return;

    setLoading(true);
    setMessage("");

    const { data: tripData, error: tripError } = await supabase
      .from("trips")
      .select("*")
      .eq("id", tripId)
      .single();

    if (tripError) {
      setMessage("旅行データの取得に失敗しました。");
      setLoading(false);
      return;
    }

    const { data: currentEvent, error: eventError } = await supabase
      .from("events")
      .select("*")
      .eq("id", eventId)
      .eq("trip_id", tripId)
      .single();

    if (eventError) {
      setMessage("予定データの取得に失敗しました。");
      setLoading(false);
      return;
    }

    const { data: eventsData, error: eventsError } = await supabase
      .from("events")
      .select("*")
      .eq("trip_id", tripId)
      .neq("id", eventId)
      .order("day", { ascending: true })
      .order("start_time", { ascending: true });

    if (eventsError) {
      setMessage("親予定一覧の取得に失敗しました。");
      setLoading(false);
      return;
    }

    const current = currentEvent as EventItem;

    setTrip(tripData as Trip);
    setEventData(current);
    setParentEvents((eventsData as EventItem[]) ?? []);

    setTitle(current.title ?? "");
    setDay(current.day == null ? "1" : String(current.day));
    setStartTime(current.start_time ?? "");
    setEndTime(current.end_time ?? "");
    setLocationUrl(current.location_url ?? "");
    setParentEventId(current.parent_event_id != null ? String(current.parent_event_id) : "");
    setIsDefault(current.is_default === true);

    if (!current.parent_event_id) {
      setRouteType("none");
    } else if (current.branch === "main") {
      setRouteType("main");
    } else if (current.branch === "A") {
      setRouteType("A");
    } else if (current.branch === "B") {
      setRouteType("B");
    } else if (current.branch === "C") {
      setRouteType("C");
    } else {
      setRouteType("none");
    }

    setLoading(false);
  };

  useEffect(() => {
    fetchInitialData();
  }, [tripId, eventId]);

  const tripDays = useMemo(() => {
    if (!trip?.start_date || !trip?.end_date) return 1;

    const start = new Date(`${trip.start_date}T00:00:00`);
    const end = new Date(`${trip.end_date}T00:00:00`);
    const diffMs = end.getTime() - start.getTime();
    const diffDays = Math.floor(diffMs / (1000 * 60 * 60 * 24)) + 1;

    return Math.max(diffDays, 1);
  }, [trip]);

  const dayOptions = useMemo(() => {
    return Array.from({ length: tripDays }, (_, i) => String(i + 1));
  }, [tripDays]);

  const sortedParentEvents = useMemo(() => {
    return [...parentEvents].sort((a, b) => {
      const dayA = Number(a.day ?? "9999");
      const dayB = Number(b.day ?? "9999");
      if (dayA !== dayB) return dayA - dayB;

      const startA = a.start_time ?? "";
      const startB = b.start_time ?? "";
      if (startA !== startB) return startA.localeCompare(startB);

      return a.title.localeCompare(b.title);
    });
  }, [parentEvents]);

  const selectedParent = useMemo(() => {
    if (!parentEventId) return null;
    return parentEvents.find((event) => String(event.id) === parentEventId) ?? null;
  }, [parentEventId, parentEvents]);

  const autoBranchGroup = useMemo(() => {
    if (!selectedParent) return "";
    return `parent_${selectedParent.id}_branch`;
  }, [selectedParent]);

  const hasParent = parentEventId !== "";

  const parentHintText = useMemo(() => {
    if (!selectedParent) return "未選択";
    return `${selectedParent.title} / DAY ${selectedParent.day ?? "-"} / ${
      selectedParent.start_time ?? "時間未設定"
    }`;
  }, [selectedParent]);

  useEffect(() => {
    if (!hasParent) {
      setRouteType("none");
      setIsDefault(false);
    }
  }, [hasParent]);

  const handleSelectRoute = (nextRoute: "main" | "A" | "B" | "C") => {
    setRouteType(nextRoute);

    if (nextRoute === "A") {
      setIsDefault(true);
    } else {
      setIsDefault(false);
    }
  };

  const goToTripDetailWithReload = () => {
    window.location.href = `/trips/${tripId}?updated=${Date.now()}`;
  };

  const handleSave = async () => {
    if (!tripId || !eventId) return;

    setMessage("");

    const normalizedDay = day == null ? "" : String(day).trim();

    if (!title.trim()) {
      setMessage("タイトルを入力してください。");
      return;
    }

    if (!normalizedDay) {
      setMessage("DAYを選択してください。");
      return;
    }

    if (startTime && endTime && startTime > endTime) {
      setMessage("終了時間は開始時間以降にしてください。");
      return;
    }

    if ((routeType === "main" || routeType === "A" || routeType === "B" || routeType === "C") && !hasParent) {
      setMessage("親予定を選んでから、進み方を選んでください。");
      return;
    }

    let computedBranch: string | null = null;
    let computedBranchGroup: string | null = null;
    let computedIsDefault = false;

    if (routeType === "main") {
      computedBranch = "main";
      computedBranchGroup = null;
      computedIsDefault = false;
    }

    if (routeType === "A" || routeType === "B" || routeType === "C") {
      computedBranch = routeType;
      computedBranchGroup = autoBranchGroup || null;
      computedIsDefault = isDefault;
    }

    const updatePayload = {
      title: title.trim(),
      day: normalizedDay,
      start_time: startTime || null,
      end_time: endTime || null,
      location_url: locationUrl.trim() || null,
      parent_event_id: hasParent ? Number(parentEventId) : null,
      branch_group: computedBranchGroup,
      branch: computedBranch,
      is_default: computedIsDefault,
    };

    setSaving(true);

    const { error } = await supabase
      .from("events")
      .update(updatePayload)
      .eq("id", eventId)
      .eq("trip_id", tripId);

    if (error) {
      setMessage(`保存に失敗しました: ${error.message}`);
      setSaving(false);
      return;
    }

    goToTripDetailWithReload();
  };

  const handleDelete = async () => {
    if (!tripId || !eventId || !eventData) return;

    const confirmed = window.confirm(
      `「${eventData.title}」を削除します。よければOKを押してください。`
    );

    if (!confirmed) return;

    setDeleting(true);
    setMessage("");

    const { error } = await supabase
      .from("events")
      .delete()
      .eq("id", eventId)
      .eq("trip_id", tripId);

    if (error) {
      setMessage(`削除に失敗しました: ${error.message}`);
      setDeleting(false);
      return;
    }

    goToTripDetailWithReload();
  };

  if (loading) {
    return (
      <main className="mx-auto max-w-3xl p-6">
        <p className="text-gray-600">読み込み中...</p>
      </main>
    );
  }

  if (!trip || !eventData) {
    return (
      <main className="mx-auto max-w-3xl p-6">
        <p className="text-gray-600">予定が見つかりませんでした。</p>
      </main>
    );
  }

  return (
    <main className="mx-auto max-w-3xl p-6">
      <div className="mb-6">
        <Link href={`/trips/${tripId}`} className="text-sm text-blue-600 underline">
          ← 旅行詳細へ戻る
        </Link>

        <h1 className="mt-3 text-3xl font-bold text-gray-900">予定編集</h1>

        <p className="mt-2 text-sm text-gray-600">
          {trip.title} / {trip.start_date} 〜 {trip.end_date}
        </p>
      </div>

      <div className="mb-6 rounded-xl border bg-blue-50 p-4 text-sm text-blue-900">
        <p className="font-semibold">使い方</p>
        <ul className="mt-2 list-disc space-y-1 pl-5">
          <li>親予定を選ばなければ、ルート予定として保存されます</li>
          <li>親予定を選んだら、その親のあとの予定として保存されます</li>
          <li>「本予定に戻る」は、分岐後にメインルートへ合流する予定です</li>
          <li>A / B / C は分岐ルートです</li>
          <li>分岐点IDは自動生成されるので、名前を考えなくて大丈夫です</li>
        </ul>
      </div>

      <div className="space-y-6 rounded-2xl border bg-white p-6 shadow-sm">
        <div>
          <label className="mb-2 block text-sm font-semibold text-gray-900">
            タイトル
          </label>
          <input
            type="text"
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            placeholder="例: 新幹線 / 観光 / カフェ / 図書館 / 夕食"
            className="w-full rounded-lg border px-3 py-2 outline-none focus:border-blue-500"
          />
        </div>

        <div className="grid gap-4 md:grid-cols-3">
          <div>
            <label className="mb-2 block text-sm font-semibold text-gray-900">
              DAY
            </label>
            <select
              value={day}
              onChange={(e) => setDay(e.target.value)}
              className="w-full rounded-lg border px-3 py-2 outline-none focus:border-blue-500"
            >
              {dayOptions.map((option) => (
                <option key={option} value={option}>
                  DAY {option}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label className="mb-2 block text-sm font-semibold text-gray-900">
              開始時間
            </label>
            <input
              type="time"
              value={startTime}
              onChange={(e) => setStartTime(e.target.value)}
              className="w-full rounded-lg border px-3 py-2 outline-none focus:border-blue-500"
            />
          </div>

          <div>
            <label className="mb-2 block text-sm font-semibold text-gray-900">
              終了時間
            </label>
            <input
              type="time"
              value={endTime}
              onChange={(e) => setEndTime(e.target.value)}
              className="w-full rounded-lg border px-3 py-2 outline-none focus:border-blue-500"
            />
          </div>
        </div>

        <div>
          <label className="mb-2 block text-sm font-semibold text-gray-900">
            場所URL（必要なら）
          </label>
          <input
            type="text"
            value={locationUrl}
            onChange={(e) => setLocationUrl(e.target.value)}
            placeholder="https://..."
            className="w-full rounded-lg border px-3 py-2 outline-none focus:border-blue-500"
          />
        </div>

        <div>
          <label className="mb-2 block text-sm font-semibold text-gray-900">
            親予定
          </label>
          <select
            value={parentEventId}
            onChange={(e) => setParentEventId(e.target.value)}
            className="w-full rounded-lg border px-3 py-2 outline-none focus:border-blue-500"
          >
            <option value="">なし（ルート予定として作成）</option>
            {sortedParentEvents.map((event) => (
              <option key={event.id} value={String(event.id)}>
                DAY {event.day ?? "-"} / {event.start_time ?? "--:--"} / {event.title}
              </option>
            ))}
          </select>

          <p className="mt-2 text-xs text-gray-500">
            現在選択中の親予定: {parentHintText}
          </p>
        </div>

        {hasParent && (
          <div className="rounded-xl border bg-purple-50 p-4">
            <div className="mb-3">
              <p className="text-sm font-semibold text-purple-900">この予定の進み方</p>
              <p className="mt-1 text-xs text-purple-700">
                親予定のあとで、この予定がどこにつながるかを選んでください。
              </p>
            </div>

            <div className="flex flex-wrap gap-2">
              <button
                type="button"
                onClick={() => handleSelectRoute("main")}
                className={`rounded-lg px-3 py-2 text-sm font-medium ${
                  routeType === "main"
                    ? "bg-purple-600 text-white"
                    : "border border-purple-300 bg-white text-purple-700"
                }`}
              >
                本予定に戻る
              </button>

              <button
                type="button"
                onClick={() => handleSelectRoute("A")}
                className={`rounded-lg px-3 py-2 text-sm font-medium ${
                  routeType === "A"
                    ? "bg-purple-600 text-white"
                    : "border border-purple-300 bg-white text-purple-700"
                }`}
              >
                Aルート
              </button>

              <button
                type="button"
                onClick={() => handleSelectRoute("B")}
                className={`rounded-lg px-3 py-2 text-sm font-medium ${
                  routeType === "B"
                    ? "bg-purple-600 text-white"
                    : "border border-purple-300 bg-white text-purple-700"
                }`}
              >
                Bルート
              </button>

              <button
                type="button"
                onClick={() => handleSelectRoute("C")}
                className={`rounded-lg px-3 py-2 text-sm font-medium ${
                  routeType === "C"
                    ? "bg-purple-600 text-white"
                    : "border border-purple-300 bg-white text-purple-700"
                }`}
              >
                Cルート
              </button>
            </div>

            {(routeType === "A" || routeType === "B" || routeType === "C") && (
              <>
                <label className="mt-4 flex items-center gap-2 text-sm text-purple-900">
                  <input
                    type="checkbox"
                    checked={isDefault}
                    onChange={(e) => setIsDefault(e.target.checked)}
                  />
                  基本ルートにする
                </label>

                <p className="mt-2 text-xs text-purple-700">
                  最初に表示したい枝だけONにしてください。
                </p>
              </>
            )}

            <div className="mt-4 rounded-lg border bg-white p-3 text-sm text-gray-700">
              <p className="font-semibold text-gray-900">自動で入る分岐点ID</p>
              <p className="mt-1 text-xs text-gray-600">
                {routeType === "A" || routeType === "B" || routeType === "C"
                  ? autoBranchGroup || "親予定を選ぶと自動作成されます"
                  : "本予定に戻る場合は使いません"}
              </p>
            </div>
          </div>
        )}

        <div className="rounded-xl border bg-gray-50 p-4 text-sm text-gray-800">
          <p className="font-semibold">今の入力の解釈</p>
          <ul className="mt-2 list-disc space-y-1 pl-5">
            <li>親予定: {selectedParent ? selectedParent.title : "なし（ルート予定）"}</li>
            <li>
              保存種別: {
                !hasParent
                  ? "ルート予定"
                  : routeType === "main"
                  ? "本予定に戻る予定"
                  : routeType === "A" || routeType === "B" || routeType === "C"
                  ? `${routeType}ルートの予定`
                  : "親の子予定（進み方未選択）"
              }
            </li>
            <li>保存される branch: {routeType === "none" ? "なし" : routeType}</li>
            <li>
              保存される branch_group: {
                routeType === "A" || routeType === "B" || routeType === "C"
                  ? autoBranchGroup || "未生成"
                  : "なし"
              }
            </li>
            <li>基本ルート: {isDefault ? "ON" : "OFF"}</li>
          </ul>
        </div>

        {message && (
          <div className="rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">
            {message}
          </div>
        )}

        <div className="flex flex-wrap gap-3">
          <button
            type="button"
            onClick={handleSave}
            disabled={saving || deleting}
            className="rounded-lg bg-blue-600 px-5 py-3 text-sm font-medium text-white hover:bg-blue-500 disabled:opacity-50"
          >
            {saving ? "保存中..." : "保存する"}
          </button>

          <button
            type="button"
            onClick={handleDelete}
            disabled={saving || deleting}
            className="rounded-lg bg-red-600 px-5 py-3 text-sm font-medium text-white hover:bg-red-500 disabled:opacity-50"
          >
            {deleting ? "削除中..." : "削除する"}
          </button>

          <Link
            href={`/trips/${tripId}`}
            className="rounded-lg border px-5 py-3 text-sm font-medium text-gray-700"
          >
            キャンセル
          </Link>
        </div>
      </div>
    </main>
  );
}