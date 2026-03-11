"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { useParams, useRouter } from "next/navigation";
import { supabase } from "@/lib/supabase";

type Trip = {
  id: string;
  title: string;
  start_date: string | null;
  end_date: string | null;
};

export default function EditTripPage() {
  const params = useParams();
  const router = useRouter();

  const rawId = params?.id;
  const tripId = Array.isArray(rawId) ? rawId[0] : rawId ?? "";

  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [message, setMessage] = useState("");

  const [title, setTitle] = useState("");
  const [startDate, setStartDate] = useState("");
  const [endDate, setEndDate] = useState("");

  useEffect(() => {
    const fetchTrip = async () => {
      if (!tripId) return;

      setLoading(true);
      setMessage("");

      const { data, error } = await supabase
        .from("trips")
        .select("*")
        .eq("id", tripId)
        .single();

      if (error || !data) {
        setMessage("旅行データの取得に失敗しました。");
        setLoading(false);
        return;
      }

      const trip = data as Trip;

      setTitle(trip.title ?? "");
      setStartDate(trip.start_date ?? "");
      setEndDate(trip.end_date ?? "");
      setLoading(false);
    };

    fetchTrip();
  }, [tripId]);

  const handleSave = async () => {
    if (!tripId) return;

    setMessage("");

    if (!title.trim()) {
      setMessage("旅行タイトルを入力してください。");
      return;
    }

    if (!startDate) {
      setMessage("開始日を入力してください。");
      return;
    }

    if (!endDate) {
      setMessage("終了日を入力してください。");
      return;
    }

    if (startDate > endDate) {
      setMessage("終了日は開始日以降にしてください。");
      return;
    }

    setSaving(true);

    const { error } = await supabase
      .from("trips")
      .update({
        title: title.trim(),
        start_date: startDate,
        end_date: endDate,
      })
      .eq("id", tripId);

    if (error) {
      setMessage("旅行の更新に失敗しました。");
      setSaving(false);
      return;
    }

    router.push(`/trips/${tripId}`);
    router.refresh();
  };

  if (loading) {
    return (
      <main className="mx-auto max-w-xl p-6">
        <p className="text-gray-600">読み込み中...</p>
      </main>
    );
  }

  return (
    <main className="mx-auto max-w-xl p-6">
      <Link href="/trips" className="text-sm text-blue-600 underline">
         ← 旅行一覧へ戻る
        </Link>

      <h1 className="mt-3 text-3xl font-bold text-gray-900">旅行編集</h1>

      <p className="mt-2 text-sm text-gray-600">
        旅行タイトルと日付を編集できます。
      </p>

      {message && (
        <div className="mt-6 rounded-xl border bg-white p-4 text-sm text-red-600 shadow-sm">
          {message}
        </div>
      )}

      <div className="mt-6 rounded-2xl border bg-white p-5 shadow-sm">
        <div className="space-y-5">
          <div>
            <label className="mb-2 block text-sm font-medium text-gray-700">
              旅行タイトル
            </label>
            <input
              type="text"
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              className="w-full rounded-lg border px-3 py-2 outline-none focus:border-blue-500"
              placeholder="旅行タイトルを入力"
            />
          </div>

          <div>
            <label className="mb-2 block text-sm font-medium text-gray-700">
              開始日
            </label>
            <input
              type="date"
              value={startDate}
              onChange={(e) => setStartDate(e.target.value)}
              className="w-full rounded-lg border px-3 py-2 outline-none focus:border-blue-500"
            />
          </div>

          <div>
            <label className="mb-2 block text-sm font-medium text-gray-700">
              終了日
            </label>
            <input
              type="date"
              value={endDate}
              onChange={(e) => setEndDate(e.target.value)}
              className="w-full rounded-lg border px-3 py-2 outline-none focus:border-blue-500"
            />
          </div>

          <div className="flex flex-wrap gap-2 pt-2">
            <button
              onClick={handleSave}
              disabled={saving}
              className="rounded-lg bg-blue-600 px-4 py-2 text-sm font-medium text-white hover:bg-blue-500 disabled:cursor-not-allowed disabled:opacity-60"
            >
              {saving ? "保存中..." : "保存"}
            </button>

            <Link
              href={`/trips/${tripId}`}
              className="rounded-lg bg-gray-200 px-4 py-2 text-sm font-medium text-gray-800 hover:bg-gray-300"
            >
              キャンセル
            </Link>
          </div>
        </div>
      </div>
    </main>
  );
}