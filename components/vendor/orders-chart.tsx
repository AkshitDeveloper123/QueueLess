'use client';

import { Bar, BarChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';

export function OrdersChart({ data }: { data: Array<{ date: string; orders: number; revenue: number }> }) {
  return (
    <div className="h-64 w-full" aria-label="Orders and revenue over the last seven days">
      <ResponsiveContainer width="100%" height="100%">
        <BarChart data={data} margin={{ top: 8, right: 8, left: -18, bottom: 0 }}>
          <CartesianGrid strokeDasharray="3 5" vertical={false} stroke="#e6e1d7" />
          <XAxis dataKey="date" tick={{ fontSize: 11, fill: '#777c73' }} axisLine={false} tickLine={false} />
          <YAxis tick={{ fontSize: 11, fill: '#777c73' }} axisLine={false} tickLine={false} />
          <Tooltip
            cursor={{ fill: '#dde8dc55' }}
            contentStyle={{ borderRadius: 12, border: '1px solid #ded9ce', fontSize: 12 }}
            formatter={(value, name) => [name === 'revenue' ? `₹${String(value)}` : value, name === 'revenue' ? 'Revenue' : 'Orders']}
          />
          <Bar dataKey="orders" fill="#4f7358" radius={[5, 5, 0, 0]} />
          <Bar dataKey="revenue" fill="#e65b3d" radius={[5, 5, 0, 0]} />
        </BarChart>
      </ResponsiveContainer>
    </div>
  );
}
