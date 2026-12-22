
import { useEffect, useMemo, useState } from 'react'
import { Canvas } from '@react-three/fiber'
import {
  OrbitControls,
  Stars,
  Float,
  Html,
  Line,
} from '@react-three/drei'
import {
  Activity,
  AlertCircle,
  ArrowLeft,
  Boxes,
  Cable,
  Database,
  HardDrive,
  Layers3,
  LoaderCircle,
  RefreshCw,
  Search,
  Table2,
  X,
} from 'lucide-react'

import { get } from '../../lib/api'
import { useTitle } from '../../lib/hooks'

const MODULES = [
  {
    name: 'Users & Access',
    color: '#60a5fa',
    keywords: ['user', 'role', 'permission', 'auth', 'session'],
  },
  {
    name: 'Candidates',
    color: '#a78bfa',
    keywords: ['candidate', 'education', 'experience', 'skill', 'language', 'licence'],
  },
  {
    name: 'Recruitment',
    color: '#34d399',
    keywords: ['job', 'application', 'employer', 'recruiter', 'assignment'],
  },
  {
    name: 'Platform',
    color: '#fbbf24',
    keywords: ['audit', 'error', 'notification', 'analytics', 'activity', 'log'],
  },
  {
    name: 'Community & Services',
    color: '#f472b6',
    keywords: ['community', 'consultant', 'gig', 'faq', 'invoice'],
  },
]

function getModule(tableName) {
  const name = tableName.toLowerCase()

  return MODULES.find((module) =>
    module.keywords.some((keyword) => name.includes(keyword))
  ) || {
    name: 'Other',
    color: '#94a3b8',
    keywords: [],
  }
}

function createPositions(tables) {
  const groups = {}

  tables.forEach((table) => {
    const module = getModule(table.table_name).name

    if (!groups[module]) groups[module] = []
    groups[module].push(table)
  })

  const positions = {}
  const moduleNames = Object.keys(groups)

  moduleNames.forEach((moduleName, groupIndex) => {
    const group = groups[moduleName]
    const angle = (groupIndex / Math.max(moduleNames.length, 1)) * Math.PI * 2
    const centerX = Math.cos(angle) * 6
    const centerZ = Math.sin(angle) * 6

    group.forEach((table, index) => {
      const ring = Math.ceil(Math.sqrt(group.length))
      const localAngle = (index / Math.max(group.length, 1)) * Math.PI * 2
      const radius = 1.5 + (index % 3) * 0.65

      positions[table.table_name] = [
        centerX + Math.cos(localAngle) * radius,
        ((index % ring) - ring / 2) * 0.65,
        centerZ + Math.sin(localAngle) * radius,
      ]
    })
  })

  return positions
}

function DatabaseNode({ table, position, selected, onSelect }) {
  const module = getModule(table.table_name)

  return (
    <Float
      speed={selected ? 2 : 1}
      rotationIntensity={0.12}
      floatIntensity={selected ? 0.35 : 0.15}
    >
      <mesh
        position={position}
        onClick={(event) => {
          event.stopPropagation()
          onSelect(table.table_name)
        }}
        onPointerOver={(event) => {
          event.stopPropagation()
          document.body.style.cursor = 'pointer'
        }}
        onPointerOut={() => {
          document.body.style.cursor = 'auto'
        }}
      >
        <sphereGeometry args={[selected ? 0.32 : 0.19, 24, 24]} />
        <meshStandardMaterial
          color={module.color}
          emissive={module.color}
          emissiveIntensity={selected ? 2.2 : 0.8}
          roughness={0.25}
          metalness={0.5}
        />

        <Html
          position={[0, selected ? 0.55 : 0.38, 0]}
          center
          distanceFactor={13}
          style={{ pointerEvents: 'none' }}
        >
          <div
            className={`whitespace-nowrap rounded-md border px-2 py-1 text-[10px] font-medium ${
              selected
                ? 'border-cyan-300 bg-slate-900 text-cyan-200'
                : 'border-white/10 bg-slate-950/75 text-slate-300'
            }`}
          >
            {table.table_name}
          </div>
        </Html>
      </mesh>
    </Float>
  )
}

function GalaxyScene({
  tables,
  relationships,
  selectedTable,
  onSelect,
}) {
  const positions = useMemo(
    () => createPositions(tables),
    [tables]
  )

  const tableMap = useMemo(
    () => new Map(tables.map((table) => [table.table_name, table])),
    [tables]
  )

  return (
    <Canvas
      camera={{ position: [0, 12, 20], fov: 48 }}
      dpr={[1, 1.5]}
      gl={{ antialias: true, alpha: false }}
    >
      <color attach="background" args={['#050b18']} />

      <ambientLight intensity={0.7} />
      <pointLight position={[0, 8, 0]} intensity={2.5} color="#60a5fa" />
      <pointLight position={[-10, 0, 8]} intensity={1.5} color="#8b5cf6" />

      <Stars
        radius={100}
        depth={50}
        count={1800}
        factor={3}
        saturation={0.4}
        fade
        speed={0.5}
      />

      {/* Central Talentra database node */}
      <Float speed={1.2} floatIntensity={0.25}>
        <mesh position={[0, 0, 0]}>
          <icosahedronGeometry args={[1.05, 2]} />
          <meshStandardMaterial
            color="#2563eb"
            emissive="#2563eb"
            emissiveIntensity={1.8}
            metalness={0.7}
            roughness={0.2}
            wireframe={false}
          />
        </mesh>

        <mesh position={[0, 0, 0]} scale={1.25}>
          <icosahedronGeometry args={[1.05, 1]} />
          <meshBasicMaterial
            color="#60a5fa"
            wireframe
            transparent
            opacity={0.35}
          />
        </mesh>

        <Html position={[0, -1.65, 0]} center distanceFactor={12}>
          <div className="whitespace-nowrap rounded-lg border border-blue-400/40 bg-blue-950/90 px-3 py-2 text-center text-xs font-bold tracking-widest text-blue-100">
            TALENTRA DATABASE
          </div>
        </Html>
      </Float>

      {/* Connections between tables and the central node */}
      {tables.map((table) => {
        const position = positions[table.table_name]
        if (!position) return null

        return (
          <Line
            key={`center-${table.table_name}`}
            points={[[0, 0, 0], position]}
            color={getModule(table.table_name).color}
            transparent
            opacity={0.17}
            lineWidth={0.7}
          />
        )
      })}

      {/* Foreign-key connections */}
      {relationships.map((relationship, index) => {
        const source = positions[relationship.source_table]
        const target = positions[relationship.target_table]

        if (!source || !target) return null

        return (
          <Line
            key={`${relationship.constraint_name}-${index}`}
            points={[source, target]}
            color="#38bdf8"
            transparent
            opacity={0.65}
            lineWidth={1}
          />
        )
      })}

      {/* Individual table nodes */}
      {tables.map((table) => (
        <DatabaseNode
          key={table.table_name}
          table={table}
          position={positions[table.table_name]}
          selected={selectedTable === table.table_name}
          onSelect={onSelect}
        />
      ))}

      <OrbitControls
        enablePan
        enableZoom
        minDistance={7}
        maxDistance={45}
        autoRotate
        autoRotateSpeed={0.35}
      />
    </Canvas>
  )
}

function StatCard({ icon: Icon, label, value, subtitle }) {
  return (
    <div className="rounded-2xl border border-line bg-white p-4 shadow-sm">
      <div className="flex items-center justify-between">
        <p className="text-xs font-medium text-muted">{label}</p>
        <Icon size={18} className="text-brand-600" />
      </div>
      <p className="mt-2 text-2xl font-semibold text-text">{value ?? '—'}</p>
      <p className="mt-1 text-xs text-muted">{subtitle}</p>
    </div>
  )
}

function TableInspector({ tableName, onClose }) {
  const [details, setDetails] = useState(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')

  useEffect(() => {
    let active = true

    async function loadDetails() {
      setLoading(true)
      setError('')
      setDetails(null)

      try {
        const data = await get(
          `/admin/database/tables/${encodeURIComponent(tableName)}`
        )

        if (active) setDetails(data)
      } catch (err) {
        if (active) setError(err.message || 'Unable to load table details.')
      } finally {
        if (active) setLoading(false)
      }
    }

    loadDetails()

    return () => {
      active = false
    }
  }, [tableName])

  return (
    <div className="absolute inset-y-0 right-0 z-20 flex w-full max-w-xl flex-col border-l border-white/10 bg-slate-950/95 shadow-2xl backdrop-blur-xl">
      <div className="flex items-center justify-between border-b border-white/10 p-5">
        <div className="flex min-w-0 items-center gap-3">
          <div className="rounded-xl bg-blue-500/15 p-2 text-blue-300">
            <Table2 size={20} />
          </div>
          <div className="min-w-0">
            <p className="text-xs text-slate-400">TABLE INSPECTOR</p>
            <h3 className="truncate text-lg font-semibold text-white">
              {tableName}
            </h3>
          </div>
        </div>

        <button
          onClick={onClose}
          className="rounded-lg p-2 text-slate-400 hover:bg-white/10 hover:text-white"
          aria-label="Close table inspector"
        >
          <X size={20} />
        </button>
      </div>

      <div className="flex-1 overflow-y-auto p-5">
        {loading && (
          <div className="flex items-center gap-2 text-sm text-slate-300">
            <LoaderCircle className="animate-spin" size={18} />
            Loading table metadata...
          </div>
        )}

        {error && (
          <div className="rounded-xl border border-red-500/20 bg-red-500/10 p-4 text-sm text-red-300">
            {error}
          </div>
        )}

        {details && (
          <>
            <div className="mb-5 grid grid-cols-2 gap-3">
              <div className="rounded-xl bg-white/5 p-3">
                <p className="text-xs text-slate-400">Columns</p>
                <p className="mt-1 text-xl font-semibold text-white">
                  {details.columns.length}
                </p>
              </div>
              <div className="rounded-xl bg-white/5 p-3">
                <p className="text-xs text-slate-400">Constraints</p>
                <p className="mt-1 text-xl font-semibold text-white">
                  {details.constraints.length}
                </p>
              </div>
            </div>

            <h4 className="mb-3 text-sm font-semibold text-white">
              Column structure
            </h4>

            <div className="overflow-x-auto rounded-xl border border-white/10">
              <table className="w-full text-left text-xs">
                <thead className="bg-white/5 text-slate-400">
                  <tr>
                    <th className="px-3 py-3">Column</th>
                    <th className="px-3 py-3">Type</th>
                    <th className="px-3 py-3">Nullable</th>
                  </tr>
                </thead>
                <tbody>
                  {details.columns.map((column) => (
                    <tr
                      key={column.column_name}
                      className="border-t border-white/5"
                    >
                      <td className="px-3 py-3 font-medium text-white">
                        {column.column_name}
                      </td>
                      <td className="px-3 py-3 text-cyan-300">
                        {column.data_type}
                      </td>
                      <td className="px-3 py-3 text-slate-400">
                        {column.is_nullable === 'YES' ? 'YES' : 'NO'}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            <h4 className="mb-3 mt-6 text-sm font-semibold text-white">
              Constraints
            </h4>

            {details.constraints.length === 0 ? (
              <p className="text-sm text-slate-400">
                No constraints found.
              </p>
            ) : (
              <div className="space-y-2">
                {details.constraints.map((constraint) => (
                  <div
                    key={constraint.constraint_name}
                    className="rounded-xl border border-white/10 bg-white/5 p-3"
                  >
                    <p className="text-sm font-medium text-blue-200">
                      {constraint.constraint_name}
                    </p>
                    <p className="mt-1 text-xs text-slate-400">
                      {constraint.constraint_type === 'p' && 'PRIMARY KEY'}
                      {constraint.constraint_type === 'f' && 'FOREIGN KEY'}
                      {constraint.constraint_type === 'u' && 'UNIQUE'}
                      {constraint.constraint_type === 'c' && 'CHECK'}
                      {constraint.constraint_type === 'x' && 'EXCLUSION'}
                    </p>
                    <p className="mt-2 break-words text-xs text-slate-300">
                      {constraint.definition}
                    </p>
                  </div>
                ))}
              </div>
            )}
          </>
        )}
      </div>
    </div>
  )
}

export default function DatabaseExplorer() {
  useTitle('Database Explorer')

  const [overview, setOverview] = useState(null)
  const [tables, setTables] = useState([])
  const [relationships, setRelationships] = useState([])
  const [selectedTable, setSelectedTable] = useState(null)
  const [search, setSearch] = useState('')
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [showTableList, setShowTableList] = useState(true)

  async function loadDatabase() {
    setLoading(true)
    setError('')

    try {
      const [overviewData, tableData, relationshipData] = await Promise.all([
        get('/admin/database/overview'),
        get('/admin/database/tables'),
        get('/admin/database/relationships'),
      ])

      setOverview(overviewData.overview)
      setTables(tableData.tables)
      setRelationships(relationshipData.relationships)
    } catch (err) {
      setError(err.message || 'Unable to load database information.')
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => {
    loadDatabase()
  }, [])

  const filteredTables = useMemo(() => {
    const query = search.trim().toLowerCase()

    if (!query) return tables

    return tables.filter((table) =>
      table.table_name.toLowerCase().includes(query)
    )
  }, [tables, search])

  const moduleCounts = useMemo(() => {
    const counts = {}

    tables.forEach((table) => {
      const name = getModule(table.table_name).name
      counts[name] = (counts[name] || 0) + 1
    })

    return counts
  }, [tables])

  if (loading && !tables.length) {
    return (
      <div className="flex min-h-[65vh] items-center justify-center">
        <div className="text-center">
          <LoaderCircle
            className="mx-auto animate-spin text-brand-600"
            size={34}
          />
          <p className="mt-3 text-sm text-muted">
            Connecting to Talentra database...
          </p>
        </div>
      </div>
    )
  }

  if (error && !tables.length) {
    return (
      <div className="rounded-2xl border border-red-200 bg-red-50 p-6">
        <div className="flex items-center gap-2 font-semibold text-red-700">
          <AlertCircle size={20} />
          Database Explorer unavailable
        </div>
        <p className="mt-2 text-sm text-red-600">{error}</p>
        <button
          onClick={loadDatabase}
          className="mt-4 rounded-full bg-red-600 px-4 py-2 text-sm font-medium text-white"
        >
          Try again
        </button>
      </div>
    )
  }

  return (
    <div className="space-y-5">
      {/* Header */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <div className="flex items-center gap-2 text-xs font-semibold uppercase tracking-[0.2em] text-brand-600">
            <Database size={15} />
            Talentra infrastructure
          </div>
          <h1 className="mt-2 text-2xl font-semibold text-text sm:text-3xl">
            Database Explorer
          </h1>
          <p className="mt-1 text-sm text-muted">
            Explore your database architecture and table relationships in 3D.
          </p>
        </div>

        <button
          onClick={loadDatabase}
          disabled={loading}
          className="flex items-center gap-2 rounded-full border border-line bg-white px-4 py-2.5 text-sm font-medium text-text shadow-sm hover:bg-slate-50 disabled:opacity-50"
        >
          <RefreshCw size={15} className={loading ? 'animate-spin' : ''} />
          Refresh
        </button>
      </div>

      {error && (
        <div className="rounded-xl border border-amber-200 bg-amber-50 p-3 text-sm text-amber-800">
          {error}
        </div>
      )}

      {/* Statistics */}
      <div className="grid grid-cols-2 gap-3 xl:grid-cols-4">
        <StatCard
          icon={Table2}
          label="Public tables"
          value={overview?.table_count ?? tables.length}
          subtitle="Database tables"
        />
        <StatCard
          icon={Cable}
          label="Relationships"
          value={relationships.length}
          subtitle="Foreign-key links"
        />
        <StatCard
          icon={Activity}
          label="Estimated rows"
          value={Number(overview?.estimated_total_rows || 0).toLocaleString()}
          subtitle="PostgreSQL estimate"
        />
        <StatCard
          icon={HardDrive}
          label="Database size"
          value={overview?.database_size || '—'}
          subtitle={overview?.database_name || 'Database'}
        />
      </div>

      {/* Main explorer */}
      <div className="overflow-hidden rounded-2xl border border-slate-800 bg-slate-950 shadow-xl">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-white/10 px-4 py-3">
          <div className="flex items-center gap-2 text-sm font-semibold text-white">
            <Boxes size={17} className="text-blue-300" />
            3D Database Galaxy
            <span className="rounded-full bg-blue-500/15 px-2 py-0.5 text-xs text-blue-200">
              {tables.length} nodes
            </span>
          </div>

          <button
            onClick={() => setShowTableList((value) => !value)}
            className="rounded-lg border border-white/10 px-3 py-2 text-xs text-slate-300 hover:bg-white/10"
          >
            {showTableList ? 'Hide table list' : 'Show table list'}
          </button>
        </div>

        <div className="relative flex h-[620px]">
          {/* Table list */}
          {showTableList && (
            <aside className="z-10 hidden w-64 shrink-0 border-r border-white/10 bg-slate-950/90 md:flex md:flex-col">
              <div className="border-b border-white/10 p-3">
                <div className="flex items-center gap-2 rounded-lg border border-white/10 bg-white/5 px-3">
                  <Search size={14} className="text-slate-400" />
                  <input
                    value={search}
                    onChange={(event) => setSearch(event.target.value)}
                    placeholder="Search tables..."
                    className="w-full bg-transparent py-2.5 text-xs text-white outline-none placeholder:text-slate-500"
                  />
                </div>
              </div>

              <div className="flex-1 overflow-y-auto p-2">
                {filteredTables.map((table) => {
                  const module = getModule(table.table_name)
                  const active = selectedTable === table.table_name

                  return (
                    <button
                      key={table.table_name}
                      onClick={() => setSelectedTable(table.table_name)}
                      className={`mb-1 flex w-full items-center gap-2 rounded-lg px-3 py-2 text-left text-xs transition ${
                        active
                          ? 'bg-blue-500/20 text-white'
                          : 'text-slate-400 hover:bg-white/5 hover:text-white'
                      }`}
                    >
                      <span
                        className="h-2 w-2 shrink-0 rounded-full"
                        style={{ backgroundColor: module.color }}
                      />
                      <span className="truncate">{table.table_name}</span>
                    </button>
                  )
                })}
              </div>
            </aside>
          )}

          {/* 3D scene */}
          <div className="relative min-w-0 flex-1">
            <GalaxyScene
              tables={tables}
              relationships={relationships}
              selectedTable={selectedTable}
              onSelect={setSelectedTable}
            />

            <div className="pointer-events-none absolute bottom-4 left-4 rounded-xl border border-white/10 bg-slate-950/80 p-3 backdrop-blur">
              <p className="mb-2 text-[10px] font-semibold uppercase tracking-wider text-slate-400">
                Modules
              </p>
              <div className="space-y-1.5">
                {Object.entries(moduleCounts).map(([name, count]) => {
                  const module = MODULES.find((item) => item.name === name)
                  const color = module?.color || '#94a3b8'

                  return (
                    <div key={name} className="flex items-center gap-2 text-[10px] text-slate-300">
                      <span
                        className="h-2 w-2 rounded-full"
                        style={{ backgroundColor: color }}
                      />
                      {name}
                      <span className="text-slate-500">{count}</span>
                    </div>
                  )
                })}
              </div>
            </div>

            <div className="pointer-events-none absolute right-4 top-4 rounded-lg border border-white/10 bg-slate-950/75 px-3 py-2 text-[10px] text-slate-400">
              Drag to rotate · Scroll to zoom
            </div>
          </div>

          {/* Inspector */}
          {selectedTable && (
            <TableInspector
              tableName={selectedTable}
              onClose={() => setSelectedTable(null)}
            />
          )}
        </div>
      </div>

      {/* Database metadata */}
      <div className="grid gap-4 lg:grid-cols-2">
        <div className="rounded-2xl border border-line bg-white p-5">
          <div className="mb-4 flex items-center gap-2">
            <Layers3 size={18} className="text-brand-600" />
            <h2 className="font-semibold text-text">Database information</h2>
          </div>

          <div className="space-y-3 text-sm">
            <div className="flex justify-between gap-3">
              <span className="text-muted">Database name</span>
              <span className="font-medium text-text">
                {overview?.database_name || '—'}
              </span>
            </div>
            <div className="flex justify-between gap-3">
              <span className="text-muted">PostgreSQL version</span>
              <span className="font-medium text-text">
                {overview?.server_version || '—'}
              </span>
            </div>
            <div className="flex justify-between gap-3">
              <span className="text-muted">Total relationships</span>
              <span className="font-medium text-text">
                {relationships.length}
              </span>
            </div>
          </div>
        </div>

        <div className="rounded-2xl border border-line bg-white p-5">
          <div className="mb-4 flex items-center gap-2">
            <Cable size={18} className="text-brand-600" />
            <h2 className="font-semibold text-text">How to explore</h2>
          </div>

          <ul className="space-y-2 text-sm text-muted">
            <li>• Drag the galaxy to rotate the database view.</li>
            <li>• Scroll to zoom in and out.</li>
            <li>• Select a glowing node to inspect its table.</li>
            <li>• Use the table list to find a particular table.</li>
            <li>• Blue connections represent foreign-key relationships.</li>
          </ul>
        </div>
      </div>
    </div>
  )
}
