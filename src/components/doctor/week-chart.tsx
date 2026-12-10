"use client";
import { Bar, BarChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";

export function WeekChart({ data }: { data: { day: string; count: number }[] }) {
  const rows = data.map((d) => ({ label: new Date(d.day + "T00:00:00Z").toLocaleDateString("en-GB", { weekday: "short", timeZone: "UTC" }), count: d.count }));
  return (
    <div className="h-44 w-full" role="img" aria-label="Appointments per day over the last seven days">
      <ResponsiveContainer>
        <BarChart data={rows} margin={{ top: 8, right: 4, bottom: 0, left: -24 }}>
          <CartesianGrid vertical={false} stroke="#E4E1D8" />
          <XAxis dataKey="label" tickLine={false} axisLine={false} tick={{ fontSize: 12, fill: "#6B7684" }} />
          <YAxis allowDecimals={false} tickLine={false} axisLine={false} tick={{ fontSize: 12, fill: "#6B7684" }} />
          <Tooltip cursor={{ fill: "#F2F5F8" }} contentStyle={{ borderRadius: 8, border: "1px solid #E4E1D8", fontSize: 12 }} />
          <Bar dataKey="count" name="Appointments" fill="#173B61" radius={[3, 3, 0, 0]} maxBarSize={32} />
        </BarChart>
      </ResponsiveContainer>
    </div>
  );
}
