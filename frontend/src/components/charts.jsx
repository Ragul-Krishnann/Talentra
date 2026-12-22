import { Bar, BarChart, CartesianGrid, Cell, Legend, Pie, PieChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts'
import { STATUS_COLOR } from './ui'
import { titleCase } from '../lib/format'

const PALETTE = ['#2b7fff', '#8b5cf6', '#f59e0b', '#14b8a6', '#22c55e', '#ef4444', '#64748b', '#ec4899']
const tip = { borderRadius: 12, border: '1px solid #e1e8f0', boxShadow: '0 8px 24px -8px rgba(16,17,20,.2)', fontSize: 12 }

export function Donut({ data, nameKey = 'status', height = 240 }) {
  const rows = (data || []).filter((d) => d.count > 0).map((d, i) => ({ ...d, name: titleCase(d[nameKey]), fill: STATUS_COLOR[d[nameKey]] || PALETTE[i % PALETTE.length] }))
  const total = rows.reduce((a, r) => a + r.count, 0)
  if (!total) return <p className="py-16 text-center text-sm text-muted">No data yet.</p>
  return (
    <div className="relative" style={{ height }}>
      <ResponsiveContainer width="100%" height="100%">
        <PieChart>
          <Pie data={rows} dataKey="count" nameKey="name" innerRadius="58%" outerRadius="82%" paddingAngle={2} stroke="none" isAnimationActive={false}>
            {rows.map((r) => <Cell key={r.name} fill={r.fill} />)}
          </Pie>
          <Tooltip contentStyle={tip} />
          <Legend iconType="circle" iconSize={8} wrapperStyle={{ fontSize: 12 }} />
        </PieChart>
      </ResponsiveContainer>
      <div className="pointer-events-none absolute inset-x-0 top-[38%] text-center">
        <p className="text-2xl font-semibold">{total.toLocaleString()}</p>
        <p className="text-xs text-muted">total</p>
      </div>
    </div>
  )
}

export function Bars({ data, x = 'label', y = 'count', height = 240, color = '#2b7fff', horizontal = false, format = (v) => v }) {
  if (!data?.length) return <p className="py-16 text-center text-sm text-muted">No data yet.</p>
  return (
    <div style={{ height }}>
      <ResponsiveContainer width="100%" height="100%">
        <BarChart data={data} layout={horizontal ? 'vertical' : 'horizontal'} margin={{ left: horizontal ? 8 : -12, right: 8, top: 8 }}>
          <CartesianGrid strokeDasharray="3 3" stroke="#e8edf3" vertical={horizontal} horizontal={!horizontal} />
          {horizontal
            ? (<><XAxis type="number" tick={{ fontSize: 11, fill: '#6c7788' }} axisLine={false} tickLine={false} allowDecimals={false} />
              <YAxis type="category" dataKey={x} width={110} tick={{ fontSize: 11, fill: '#6c7788' }} axisLine={false} tickLine={false} tickFormatter={(v) => String(v).length > 16 ? String(v).slice(0, 15) + '…' : titleCase(v)} /></>)
            : (<><XAxis dataKey={x} tick={{ fontSize: 11, fill: '#6c7788' }} axisLine={false} tickLine={false} />
              <YAxis tick={{ fontSize: 11, fill: '#6c7788' }} axisLine={false} tickLine={false} allowDecimals={false} /></>)}
          <Tooltip contentStyle={tip} cursor={{ fill: '#f1f5f9' }} formatter={(v) => [format(v), 'Count']} />
          <Bar dataKey={y} fill={color} isAnimationActive={false} radius={horizontal ? [0, 6, 6, 0] : [6, 6, 0, 0]} maxBarSize={36} />
        </BarChart>
      </ResponsiveContainer>
    </div>
  )
}
