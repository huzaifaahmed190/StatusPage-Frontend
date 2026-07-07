
import api from '@/api/axios'
import type { Incident, IncidentUpdate } from '@/types'
import type { IncidentStatus } from '@/constants'

export const fetchIncidents = async (pageId: number): Promise<Incident[]> => {
  const response = await api.get(`/status-pages/${pageId}/incidents`)
  return response.data.data
}

export const createIncident = async (pageId: number, title: string): Promise<Incident> => {
  const response = await api.post(`/status-pages/${pageId}/incidents`, { title })
  return response.data.data
}

export const addIncidentUpdate = async (
  incidentId: number,
  message: string,
  status: IncidentStatus
): Promise<IncidentUpdate> => {
  const response = await api.post(
    `/incidents/${incidentId}/updates`,
    { message, status }
  )
  return response.data.data
}