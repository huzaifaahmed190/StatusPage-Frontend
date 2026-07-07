import api from '@/api/axios'
import type { Component } from '@/types'
import type { ComponentStatus } from '@/constants'

export const fetchComponents = async (pageId: number): Promise<Component[]> => {
  const response = await api.get(`/status-pages/${pageId}/components`)
  return response.data.data
}

export const createComponent = async (pageId: number, name: string): Promise<Component> => {
  const response = await api.post(`/status-pages/${pageId}/components`, { name })
  return response.data.data
}

export const updateComponentStatus = async (
  pageId: number,
  componentId: number,
  status: ComponentStatus
): Promise<Component> => {
  const response = await api.put(`/status-pages/${pageId}/components/${componentId}`, { status })
  return response.data.data
}

export const deleteComponent = async (pageId: number, componentId: number): Promise<void> => {
  await api.delete(`/status-pages/${pageId}/components/${componentId}`)
}