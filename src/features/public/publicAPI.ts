import axios from 'axios'

const baseURL = import.meta.env.VITE_API_BASE_URL

export const fetchPublicPage = async (slug: string) => {
  const response = await axios.get(`${baseURL}/public/${slug}`)
  return response.data.data
}