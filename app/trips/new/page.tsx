"use client"

import { supabase } from "@/lib/supabase"
import { useRouter } from "next/navigation"
import { useState } from "react"

export default function NewTripPage() {
  const router = useRouter()

  const [title, setTitle] = useState("")
  const [startDate, setStartDate] = useState("")
  const [endDate, setEndDate] = useState("")

  const createTrip = async () => {
    const { error } = await supabase
      .from("trips")
      .insert({
        title: title,
        start_date: startDate,
        end_date: endDate,
      })

    if (error) {
      console.error(error)
      alert(error.message)
      return
    }

    alert("旅行作成成功！")
    router.push("/trips")
  }

  return (
    <main className="p-10 max-w-xl">
      <h1 className="text-3xl font-bold">新しい旅行</h1>

      <div className="mt-8 space-y-4">
        <div>
          <label className="block mb-1">タイトル</label>
          <input
            className="border p-2 w-full"
            placeholder="例：名古屋旅行"
            value={title}
            onChange={(e) => setTitle(e.target.value)}
          />
        </div>

        <div>
          <label className="block mb-1">開始日</label>
          <input
            type="date"
            className="border p-2 w-full"
            value={startDate}
            onChange={(e) => setStartDate(e.target.value)}
          />
        </div>

        <div>
          <label className="block mb-1">終了日</label>
          <input
            type="date"
            className="border p-2 w-full"
            value={endDate}
            onChange={(e) => setEndDate(e.target.value)}
          />
        </div>

        <button
          onClick={createTrip}
          className="bg-blue-500 text-white px-4 py-2 rounded"
        >
          作成
        </button>
      </div>
    </main>
  )
}