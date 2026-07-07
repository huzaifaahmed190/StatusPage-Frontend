import { useEffect, useState } from 'react'
import { useParams, useNavigate } from 'react-router-dom'
import { useAppDispatch, useAppSelector } from '@/hooks/redux'
import { setComponents, addComponent, updateComponent, clearComponents } from '@/features/components/componentsSlice'
import { setIncidents, addIncident, addIncidentUpdate, clearIncidents } from '@/features/incidents/incidentsSlice'
import { fetchComponents, createComponent, updateComponentStatus, deleteComponent } from '@/features/statusPageDetail/componentsAPI'
import { fetchIncidents, createIncident, addIncidentUpdate as postIncidentUpdate } from '@/features/statusPageDetail/incidentsAPI'
import { COMPONENT_STATUSES, COMPONENT_STATUS_LABELS, INCIDENT_STATUSES, INCIDENT_STATUS_LABELS } from '@/constants'
import type { IncidentStatus, ComponentStatus } from '@/constants'
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter } from '@/components/ui/dialog'
import { toast } from 'sonner'
import { ArrowLeft } from 'lucide-react'


export default function StatusPageDetailPage() {
  const { id } = useParams()
  const pageId = Number(id)
  const navigate = useNavigate()
  const dispatch = useAppDispatch()
  const components = useAppSelector((state) => state.components.list)
  const incidents = useAppSelector((state) => state.incidents.list)

  const page = useAppSelector((state) =>
    state.statusPages.list.find((p) => p.id === pageId)
  )
  // modal states
  const [isAddComponentOpen, setIsAddComponentOpen] = useState(false)
  const [newComponentName, setNewComponentName] = useState('')
  const [deleteComponentTarget, setDeleteComponentTarget] = useState<number | null>(null)
  const [isCreateIncidentOpen, setIsCreateIncidentOpen] = useState(false)
  const [newIncidentTitle, setNewIncidentTitle] = useState('')
  // post update modal — needs to know WHICH incident to update
  const [updateTarget, setUpdateTarget] = useState<number | null>(null)
  const [updateMessage, setUpdateMessage] = useState('')
  const [updateStatus, setUpdateStatus] = useState<IncidentStatus>('investigating')

  useEffect(() => {
    const load = async () => {
      dispatch(setComponents([]))
      dispatch(setIncidents([]))
      try {
        const comps = await fetchComponents(pageId)
        dispatch(setComponents(comps))
      } catch {
        toast.error('Failed to load components.')
      }
      try {
        const incs = await fetchIncidents(pageId)
        dispatch(setIncidents(incs))
      } catch {
        // incidents endpoint not yet available — skip silently
      }
    }
    load()

    return () => {
      dispatch(clearComponents())
      dispatch(clearIncidents())
    }
  }, [pageId, dispatch])

  const handleAddComponent = async () => {
    if (!newComponentName.trim()) return
    try {
      const comp = await createComponent(pageId, newComponentName.trim())
      dispatch(addComponent(comp))
      toast.success('Component added!')
      setIsAddComponentOpen(false)
      setNewComponentName('')
    } catch {
      toast.error('Failed to add component.')
    }
  }

  const handleDeleteComponent = async (componentId: number) => {
    try {
      await deleteComponent(pageId, componentId)
      dispatch(clearComponents())
      const comps = await fetchComponents(pageId)
      dispatch(setComponents(comps))
      toast.success('Component deleted.')
    } catch {
      toast.error('Failed to delete component.')
    } finally {
      setDeleteComponentTarget(null)
    }
  }

  const handleStatusChange = async (componentId: number, status: ComponentStatus) => {
    try {
      const updated = await updateComponentStatus(pageId, componentId, status)
      dispatch(updateComponent(updated))
    } catch {
      toast.error('Failed to update status.')
    }
  }

  const handleCreateIncident = async () => {
    if (!newIncidentTitle.trim()) return
    try {
      const incident = await createIncident(pageId, newIncidentTitle.trim())
      dispatch(addIncident(incident))
      toast.success('Incident created!')
      setIsCreateIncidentOpen(false)
      setNewIncidentTitle('')
    } catch {
      toast.error('Failed to create incident.')
    }
  }

  const handlePostUpdate = async () => {
    if (!updateTarget || !updateMessage.trim()) return
    try {
      const update = await postIncidentUpdate(updateTarget, updateMessage.trim(), updateStatus)
      dispatch(addIncidentUpdate({ incidentId: updateTarget, update }))
      toast.success('Update posted!')
      setUpdateTarget(null)
      setUpdateMessage('') 
      setUpdateStatus('investigating')
    } catch {
      toast.error('Failed to post update.')
    }
  }

  return (
    <>
      {/* Page header */}
      <div className="mb-6">
        <button
          onClick={() => navigate('/dashboard')}
          className="flex items-center gap-1 text-sm text-gray-500 hover:text-gray-800 transition-colors mb-3"
        >
          <ArrowLeft className="h-4 w-4" /> Back to Dashboard
        </button>
        <h1 className="text-3xl font-bold text-gray-900">{page?.name ?? 'Status Page'}</h1>
        <p className="text-sm text-gray-500 mt-1">Manage components and incidents for your public status page.</p>
      </div>

      {/* Components section */}
      <div className="bg-white rounded-lg border border-gray-200 p-6 mb-6">
        <div className="flex items-center justify-between mb-4">
          <div>
            <h2 className="text-lg font-semibold text-gray-900">Components</h2>
            <p className="text-sm text-gray-500">Track the health of each service in your status page.</p>
          </div>
          <button
            onClick={() => setIsAddComponentOpen(true)}
            className="bg-indigo-600 hover:bg-indigo-700 text-white text-sm font-medium px-4 py-2 rounded-md transition-colors"
          >
            + Add Component
          </button>
        </div>

        {components.length === 0 ? (
          <p className="text-sm text-gray-400 text-center py-8">No components yet. Add your first one.</p>
        ) : (
          <div className="divide-y divide-gray-100">
            {components.map((comp) => (
              <div key={comp.id} className="py-4">
                <p className="font-medium text-gray-900 mb-2">{comp.name}</p>
                <div className="flex items-center gap-3">
                  <select
                    value={comp.status}
                    onChange={(e) => handleStatusChange(comp.id, e.target.value as ComponentStatus)}
                    className="text-sm border border-gray-200 rounded-md px-2 py-1 focus:outline-none focus:ring-2 focus:ring-indigo-500"
                  >
                    {COMPONENT_STATUSES.map((s) => (
                      <option key={s} value={s}>{COMPONENT_STATUS_LABELS[s]}</option>
                    ))}
                  </select>
                  <button
                    onClick={() => setDeleteComponentTarget(comp.id)}
                    className="text-sm text-red-500 hover:text-red-700 transition-colors"
                  >
                    Delete
                  </button>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>

      {/* Incidents section */}
      <div className="bg-white rounded-lg border border-gray-200 p-6">
        <div className="flex items-center justify-between mb-4">
          <div>
            <h2 className="text-lg font-semibold text-gray-900">Incidents</h2>
            <p className="text-sm text-gray-500">Publish updates and keep subscribers informed.</p>
          </div>
          <button
            onClick={() => setIsCreateIncidentOpen(true)}
            className="bg-indigo-600 hover:bg-indigo-700 text-white text-sm font-medium px-4 py-2 rounded-md transition-colors"
          >
            + Create Incident
          </button>
        </div>

        {incidents.length === 0 ? (
          <p className="text-sm text-gray-400 text-center py-8">No incidents yet.</p>
        ) : (
          <div className="space-y-4">
            {incidents.map((incident) => (
              <div key={incident.id} className="border border-gray-200 rounded-lg p-4">
                <div className="flex items-center gap-3 mb-1">
                  <span className="font-semibold text-gray-900">{incident.title}</span>
                  <span className="text-xs px-2 py-0.5 rounded-full bg-blue-100 text-blue-700">
                    {INCIDENT_STATUS_LABELS[incident.status]}
                  </span>
                </div>
                <p className="text-xs text-gray-400 mb-3">
                  Created {new Date(incident.created_at).toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' })}
                </p>
                <button
                  onClick={() => setUpdateTarget(incident.id)}
                  className="text-sm text-indigo-600 hover:text-indigo-800 transition-colors mb-3"
                >
                  + Post Update
                </button>
                {incident.updates && incident.updates.length > 0 && (
                  <div className="space-y-2 border-t border-gray-100 pt-3">
                    {incident.updates.map((u) => (
                      <div key={u.id} className="flex gap-2">
                        <span className="mt-1.5 h-2 w-2 rounded-full bg-indigo-400 shrink-0" />
                        <div>
                          <p className="text-sm text-gray-700">{u.message}</p>
                          <p className="text-xs text-gray-400">{new Date(u.created_at).toLocaleString()}</p>
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            ))}
          </div>
        )}
      </div>

      {/* Add Component Modal */}
      <Dialog open={isAddComponentOpen} onOpenChange={(open) => { setIsAddComponentOpen(open); if (!open) setNewComponentName('') }}>
        <DialogContent>
          <DialogHeader><DialogTitle>Add Component</DialogTitle></DialogHeader>
          <input
            value={newComponentName}
            onChange={(e) => setNewComponentName(e.target.value)}
            placeholder="e.g. API Server"
            className="w-full border border-gray-300 rounded-md px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-indigo-500"
          />
          <DialogFooter>
            <button onClick={() => setIsAddComponentOpen(false)} className="px-4 py-2 text-sm border border-gray-300 rounded-md hover:bg-gray-50">Cancel</button>
            <button onClick={handleAddComponent} className="px-4 py-2 text-sm bg-indigo-600 hover:bg-indigo-700 text-white rounded-md">Add</button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Delete Component Modal */}
      <Dialog open={deleteComponentTarget !== null} onOpenChange={(open) => { if (!open) setDeleteComponentTarget(null) }}>
        <DialogContent>
          <DialogHeader><DialogTitle>Delete Component</DialogTitle></DialogHeader>
          <p className="text-sm text-gray-600">Are you sure? This cannot be undone.</p>
          <DialogFooter>
            <button onClick={() => setDeleteComponentTarget(null)} className="px-4 py-2 text-sm border border-gray-300 rounded-md hover:bg-gray-50">Cancel</button>
            <button onClick={() => deleteComponentTarget && handleDeleteComponent(deleteComponentTarget)} className="px-4 py-2 text-sm bg-red-600 hover:bg-red-700
  text-white rounded-md">Delete</button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Create Incident Modal */}
      <Dialog open={isCreateIncidentOpen} onOpenChange={(open) => { setIsCreateIncidentOpen(open); if (!open) setNewIncidentTitle('') }}>
        <DialogContent>
          <DialogHeader><DialogTitle>Create Incident</DialogTitle></DialogHeader>
          <input
            value={newIncidentTitle}
            onChange={(e) => setNewIncidentTitle(e.target.value)}
            placeholder="e.g. API latency spike"
            className="w-full border border-gray-300 rounded-md px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-indigo-500"
          />
          <DialogFooter>
            <button onClick={() => setIsCreateIncidentOpen(false)} className="px-4 py-2 text-sm border border-gray-300 rounded-md hover:bg-gray-50">Cancel</button>
            <button onClick={handleCreateIncident} className="px-4 py-2 text-sm bg-indigo-600 hover:bg-indigo-700 text-white rounded-md">Create</button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Post Update Modal */}
      <Dialog open={updateTarget !== null} onOpenChange={(open) => { if (!open) { setUpdateTarget(null); setUpdateMessage(''); setUpdateStatus('investigating') } }}>
        <DialogContent>
          <DialogHeader><DialogTitle>Post Incident Update</DialogTitle></DialogHeader>
          <div className="space-y-3">
            <select
              value={updateStatus}
              onChange={(e) => setUpdateStatus(e.target.value as IncidentStatus)}
              className="w-full border border-gray-300 rounded-md px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-indigo-500"
            >
              {INCIDENT_STATUSES.map((s) => (
                <option key={s} value={s}>{INCIDENT_STATUS_LABELS[s]}</option>
              ))}
            </select>
            <textarea
              value={updateMessage}
              onChange={(e) => setUpdateMessage(e.target.value)}
              placeholder="Describe what's happening..."
              rows={3}
              className="w-full border border-gray-300 rounded-md px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-indigo-500 resize-none"
            />
          </div>
          <DialogFooter>
            <button onClick={() => setUpdateTarget(null)} className="px-4 py-2 text-sm border border-gray-300 rounded-md hover:bg-gray-50">Cancel</button>
            <button onClick={handlePostUpdate} className="px-4 py-2 text-sm bg-indigo-600 hover:bg-indigo-700 text-white rounded-md">Post Update</button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </>
  )
}