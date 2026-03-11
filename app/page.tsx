export default function Home() {
  return (
    <main className="p-10">
      <h1 className="text-4xl font-bold">Travel Planner</h1>
      <p className="mt-4">旅行計画アプリ</p>
      <a
        href="/trips"
        className="inline-block mt-6 bg-blue-500 text-white px-4 py-2 rounded"
      >
        旅行一覧へ
      </a>
    </main>
  )
}