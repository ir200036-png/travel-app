"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { supabase } from "@/lib/supabase";

type Trip = {
  id: string;
  title: string;
  start_date: string | null;
  end_date: string | null;
};

export default function TripsPage() {
  const [trips, setTrips] = useState<Trip[]>([]);
  const [loading, setLoading] = useState(true);
  const [message, setMessage] = useState("");
  const [deletingTripId, setDeletingTripId] = useState<string | null>(null);

  const fetchTrips = async () => {
    setLoading(true);
    setMessage("");

    const { data, error } = await supabase
      .from("trips")
      .select("*")
      .order("start_date", { ascending: true });

    if (error) {
      setMessage("旅行一覧の取得に失敗しました。");
      setTrips([]);
      setLoading(false);
      return;
    }

    setTrips((data as Trip[]) ?? []);
    setLoading(false);
  };

  useEffect(() => {
    fetchTrips();
  }, []);

  const handleDeleteTrip = async (trip: Trip) => {
    const ok = window.confirm(
      `「${trip.title}」を削除しますか？\n\n関連する予定と分岐選択も削除されます。`
    );
    if (!ok) return;

    setDeletingTripId(trip.id);
    setMessage("");

    const { error: branchChoicesError } = await supabase
      .from("trip_branch_choices")
      .delete()
      .eq("trip_id", trip.id);

    if (branchChoicesError) {
      setMessage("分岐選択の削除に失敗しました。");
      setDeletingTripId(null);
      return;
    }

    const { error: eventsError } = await supabase
      .from("events")
      .delete()
      .eq("trip_id", trip.id);

    if (eventsError) {
      setMessage("予定の削除に失敗しました。");
      setDeletingTripId(null);
      return;
    }

    const { error: tripError } = await supabase
      .from("trips")
      .delete()
      .eq("id", trip.id);

    if (tripError) {
      setMessage("旅行の削除に失敗しました。");
      setDeletingTripId(null);
      return;
    }

    setTrips((prev) => prev.filter((item) => item.id !== trip.id));
    setMessage("旅行を削除しました。");
    setDeletingTripId(null);
  };

  if (loading) {
    return (
      <main className="mx-auto max-w-3xl p-10">
        <h1 className="text-3xl font-bold">旅行一覧</h1>
        <p className="mt-6 text-gray-600">読み込み中...</p>
      </main>
    );
  }

  return (
    <main className="mx-auto max-w-3xl p-10">
      <h1 className="text-3xl font-bold">旅行一覧</h1>

      <Link
        href="/trips/new"
        className="mb-6 mt-4 inline-block rounded-lg bg-blue-600 px-4 py-2 font-medium text-white hover:bg-blue-500"
      >
        ＋ 新しい旅行
      </Link>

      {message && (
        <div className="mb-6 rounded-xl border bg-white p-4 text-sm text-gray-700 shadow-sm">
          {message}
        </div>
      )}

      {trips.length === 0 ? (
        <div className="rounded-xl border bg-white p-6 text-gray-600 shadow-sm">
          まだ旅行がありません。
        </div>
      ) : (
        <div className="space-y-4">
          {trips.map((trip) => {
            const isDeleting = deletingTripId === trip.id;

            return (
              <div
                key={trip.id}
                className="rounded-2xl border bg-white p-5 shadow-sm"
              >
                <div className="flex flex-col gap-4 md:flex-row md:items-start md:justify-between">
                  <div className="min-w-0 flex-1">
                    <h2 className="break-words text-xl font-bold text-gray-900">
                      {trip.title}
                    </h2>

                    <p className="mt-2 text-sm text-gray-600">
                      {trip.start_date ?? "未設定"} 〜 {trip.end_date ?? "未設定"}
                    </p>
                  </div>

                  <div className="flex flex-wrap gap-2">
                    <Link
                      href={`/trips/${trip.id}`}
                      className="rounded-lg bg-gray-800 px-4 py-2 text-sm font-medium text-white hover:bg-gray-700"
                    >
                      開く
                    </Link>

                    <Link
                      href={`/trips/${trip.id}/edit`}
className="rounded-lg bg-gray-800 px-4 py-2 text-sm font-medium text-white hover:bg-gray-700"
                    >
                      編集
                    </Link>

                    <button
                      onClick={() => handleDeleteTrip(trip)}
                      disabled={isDeleting}
                      className="rounded-lg bg-red-600 px-4 py-2 text-sm font-medium text-white hover:bg-red-500 disabled:cursor-not-allowed disabled:opacity-60"
                    >
                      {isDeleting ? "削除中..." : "削除"}
                    </button>
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      )}
    </main>
  );
}