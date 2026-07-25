import { useEffect, useState } from 'react'
import { useParams } from 'react-router-dom'
import { fetchPublicPage } from '@/features/public/publicAPI'
import { COMPONENT_STATUS_LABELS, INCIDENT_STATUS_LABELS } from '@/constants'
import type { ComponentStatus, IncidentStatus } from '@/constants'
import { Activity } from 'lucide-react'
import { io } from 'socket.io-client'

interface PublicComponent {
  id: number
  name: string
  status: ComponentStatus
}

interface PublicUpdate {
  id: number
  message: string
  created_at: string
}

interface PublicIncident {
  id: number
  title: string
  status: IncidentStatus
  created_at: string
  updates: PublicUpdate[]
}

interface PublicPageData {
  page: { id: number; name: string; slug: string }
  components: PublicComponent[]
  incidents: PublicIncident[]
}

const statusBanner: Record<string, { bg: string; text: string; label: string; sub: string }> = {
  operational:    { bg: 'bg-green-500',  text: 'text-white',     label: 'All Systems Operational', sub: 'All services are running normally' },
  degraded:       { bg: 'bg-yellow-400', text: 'text-gray-900',  label: 'Degraded Performance',    sub: 'Some services are experiencing issues' },
  partial_outage: { bg: 'bg-orange-500', text: 'text-white',     label: 'Partial System Outage',   sub: 'Some services are unavailable' },
  major_outage:   { bg: 'bg-red-600',    text: 'text-white',     label: 'Major Outage',             sub: 'Critical services are down' },
  no_components:  { bg: 'bg-gray-400',   text: 'text-white',     label: 'No Components',            sub: 'No services have been added yet' },
}

const componentDot: Record<string, string> = {
  operational: 'bg-green-500', degraded: 'bg-yellow-400', partial_outage: 'bg-orange-500', major_outage: 'bg-red-600',
}

const componentTextColor: Record<string, string> = {
  operational: 'text-green-600', degraded: 'text-yellow-600', partial_outage: 'text-orange-600', major_outage: 'text-red-600',
}

// overall status: most severe component wins
function computeOverallStatus(components: PublicComponent[]) {
  if (components.length === 0) return 'no_components'
  if (components.some(c => c.status === 'major_outage')) return 'major_outage'
  if (components.some(c => c.status === 'partial_outage')) return 'partial_outage'
  if (components.some(c => c.status === 'degraded')) return 'degraded'
  return 'operational'
}

const socket = io(import.meta.env.VITE_SOCKET_URL, { autoConnect: false })

export default function PublicStatusPage() {
  const { slug } = useParams()
  const [page, setPage] = useState<PublicPageData['page'] | null>(null)
  const [components, setComponents] = useState<PublicComponent[]>([])
  const [incidents, setIncidents] = useState<PublicIncident[]>([])
  const [isLive, setIsLive] = useState(false)
  const [isLoading, setIsLoading] = useState(true)
  const [notFound, setNotFound] = useState(false)

  useEffect(() => {
    let cancelled = false

    const load = async () => {
      try {
        const result = await fetchPublicPage(slug!)
        if (cancelled) return

        setPage(result.page)
        setComponents(result.components)
        setIncidents(result.incidents)

        socket.connect()
        socket.on('connect', () => {
          setIsLive(true)
          socket.emit('join', result.page.id)
        })
        socket.on('disconnect', () => setIsLive(false))

        socket.on('component:updated', (data) => {
          setComponents(prev =>
            prev.map(c => c.id === data.componentId ? { ...c, status: data.status } : c)
          )
        })

        socket.on('incident:created', (data) => {
          setIncidents(prev => [{ ...data.incident, updates: [] }, ...prev])
        })

        socket.on('incident:updated', (data) => {
          if (data.status === 'resolved') {
            setIncidents(prev => prev.filter(i => i.id !== data.incidentId))
          } else {
            setIncidents(prev =>
              prev.map(i => i.id === data.incidentId ? { ...i, status: data.status } : i)
            )
          }
        })

        socket.on('update:posted', (data) => {
          setIncidents(prev =>
            prev.map(i =>
              i.id === data.incidentId
                ? { ...i, updates: [...i.updates, data.update] }
                : i
            )
          )
        })
      } catch {
        if (!cancelled) setNotFound(true)
      } finally {
        if (!cancelled) setIsLoading(false)
      }
    }

    load()

    return () => {
      cancelled = true
      socket.off('connect')
      socket.off('disconnect')
      socket.off('component:updated')
      socket.off('incident:created')
      socket.off('incident:updated')
      socket.off('update:posted')
      socket.disconnect()
    }
  }, [slug])

  const overallStatus = computeOverallStatus(components)

  if (isLoading) return (
    <div className="flex h-screen items-center justify-center">
      <div className="w-6 h-6 border-2 border-indigo-600 border-t-transparent rounded-full animate-spin" />
    </div>
  )

  if (notFound) return (
    <div className="flex h-screen items-center justify-center flex-col gap-2">
      <p className="text-2xl font-bold text-gray-900">Page not found</p>
      <p className="text-sm text-gray-500">No status page exists at this URL.</p>
    </div>
  )

  const banner = statusBanner[overallStatus]

  return (
    <div className="min-h-screen bg-gray-50">
      <div className="max-w-2xl mx-auto px-4 py-10">

        {/* Header */}
        <div className="text-center mb-6">
          <div className="flex items-center justify-center gap-2 mb-3">
            <Activity className="h-5 w-5 text-indigo-600" />
            <span className="text-sm font-medium text-gray-500">StatusPage</span>
          </div>
          <h1 className="text-3xl font-bold text-gray-900">{page?.name} Status</h1>
        </div>

        {/* Overall status banner */}
        <div className={`${banner.bg} ${banner.text} rounded-lg px-5 py-4 flex items-center justify-between mb-6`}>
          <div>
            <p className="font-semibold text-lg">{banner.label}</p>
            <p className="text-sm opacity-90">{banner.sub}</p>
          </div>
          {isLive && (
            <span className="text-xs font-medium opacity-80 flex items-center gap-1">
              <span className="h-2 w-2 rounded-full bg-white opacity-80 inline-block" /> Live
            </span>
          )}
        </div>

        {/* Status legend */}
        <div className="flex gap-3 flex-wrap mb-6">
          {[['bg-green-500','Operational'],['bg-yellow-400','Degraded'],['bg-orange-500','Partial Outage'],['bg-red-600','Major Outage']].map(([color, label]) => (
            <span key={label} className="flex items-center gap-1.5 text-xs text-gray-600 border border-gray-200 rounded-full px-3 py-1 bg-white">
              <span className={`h-2 w-2 rounded-full ${color}`} />{label}
            </span>
          ))}
        </div>

        {/* Components */}
        <div className="bg-white rounded-lg border border-gray-200 mb-6">
          <div className="px-5 py-3 border-b border-gray-100">
            <p className="text-xs font-semibold uppercase tracking-wider text-gray-400">Components</p>
          </div>
          {components.length === 0 ? (
            <p className="text-sm text-gray-400 text-center py-8">No components added yet.</p>
          ) : (
            components.map((comp) => (
              <div key={comp.id} className="flex items-center justify-between px-5 py-3 border-b border-gray-50 last:border-0">
                <div className="flex items-center gap-3">
                  <span className={`h-2.5 w-2.5 rounded-full shrink-0 ${componentDot[comp.status]}`} />
                  <span className="text-sm font-medium text-gray-800">{comp.name}</span>
                </div>
                <span className={`text-sm font-medium ${componentTextColor[comp.status]}`}>
                  {COMPONENT_STATUS_LABELS[comp.status]}
                </span>
              </div>
            ))
          )}
        </div>

        {/* Active incidents */}
        <p className="text-xs font-semibold uppercase tracking-wider text-gray-400 mb-3">Active Incidents</p>
        {incidents.length === 0 ? (
          <div className="bg-white rounded-lg border border-gray-200 px-5 py-4 flex items-center gap-2">
            <span className="h-2.5 w-2.5 rounded-full bg-green-500" />
            <span className="text-sm text-gray-600">No active incidents</span>
          </div>
        ) : (
          <div className="space-y-4">
            {incidents.map((incident) => (
              <div key={incident.id} className="bg-white rounded-lg border border-gray-200 px-5 py-4">
                <div className="flex items-center justify-between mb-1">
                  <span className="font-semibold text-gray-900">{incident.title}</span>
                  <span className="text-xs px-2 py-0.5 rounded-full bg-blue-100 text-blue-700">
                    {INCIDENT_STATUS_LABELS[incident.status]}
                  </span>
                </div>
                <p className="text-xs text-gray-400 mb-4">
                  Started {new Date(incident.created_at).toLocaleDateString('en-US', { month: 'long', day: 'numeric', year: 'numeric' })} at {new
                  Date(incident.created_at).toLocaleTimeString('en-US', { hour: '2-digit', minute: '2-digit' })} UTC
                </p>
                {incident.updates.map((u, i) => (
                  <div key={u.id} className="flex gap-3 relative">
                    <div className="flex flex-col items-center">
                      <span className={`h-2.5 w-2.5 rounded-full shrink-0 mt-1 ${i === 0 ? 'bg-indigo-500' : 'bg-gray-300'}`} />
                      {i < incident.updates.length - 1 && <div className="w-px flex-1 bg-gray-200 my-1" />}
                    </div>
                    <div className="pb-3">
                      <p className="text-sm text-gray-700">{u.message}</p>
                      <p className="text-xs text-gray-400 mt-0.5">{new Date(u.created_at).toLocaleDateString('en-US', { month: 'long', day: 'numeric' })} at {new
                        Date(u.created_at).toLocaleTimeString('en-US', { hour: '2-digit', minute: '2-digit' })} UTC</p>
                    </div>
                  </div>
                ))}
              </div>
            ))}
          </div>
        )}

        {/* Footer */}
        <p className="text-center text-xs text-gray-400 mt-10">Powered by StatusPage</p>
      </div>
    </div>
  )
}