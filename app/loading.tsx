export default function Loading() {
  return (
    <main className="min-h-screen bg-slate-950 text-white flex items-center justify-center">
      <div className="flex flex-col items-center gap-4">
        <div className="w-20 h-20 rounded-3xl bg-blue-600 flex items-center justify-center text-4xl font-bold shadow-lg">
          旅
        </div>

        <div className="text-xl font-semibold">旅行計画アプリ</div>

        <div className="text-sm text-slate-300">
          分岐プランを読み込み中...
        </div>
      </div>
    </main>
  );
}