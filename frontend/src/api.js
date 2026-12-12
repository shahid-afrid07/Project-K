import axios from 'axios'

const api = axios.create({
  baseURL: '/api',
  timeout: 30000,
})

export function extractErrorMessage(err, fallback = 'Request failed') {
  const detail = err?.response?.data?.detail
  if (typeof detail === 'string') return detail
  if (Array.isArray(detail) && detail.length > 0) {
    return detail
      .map((d) => {
        const field = Array.isArray(d?.loc)
          ? d.loc.filter((part) => part !== 'body').join('.')
          : ''
        const msg = d?.msg || JSON.stringify(d)
        return field ? `${field}: ${msg}` : msg
      })
      .join('; ')
  }
  return err?.response?.data?.message || err?.message || fallback
}

// System
export const getHealth = () => api.get('/health').then((r) => r.data)

// Ingestion
export const ingestEmail = (payload) => api.post('/emails', payload).then((r) => r.data)

export const uploadEmailsFile = (file) => {
  const formData = new FormData()
  formData.append('file', file)
  return api.post('/emails/upload', formData).then((r) => r.data)
}

export const loadSampleInbox = () => api.post('/emails/load-sample').then((r) => r.data)

// Tickets
export const getTickets = (params = {}) => {
  const clean = {}
  if (params.status) clean.status = params.status
  if (params.category) clean.category = params.category
  if (params.urgency) clean.urgency = params.urgency
  if (typeof params.overdue === 'boolean') clean.overdue = params.overdue
  return api.get('/tickets', { params: clean }).then((r) => r.data)
}

export const getTicketDetail = (ticketId) =>
  api.get(`/tickets/${ticketId}`).then((r) => r.data)

export const updateTicket = (ticketId, payload) =>
  api.patch(`/tickets/${ticketId}`, payload).then((r) => r.data)

// AI
export const generateReplyDraft = (ticketId) =>
  api.post(`/tickets/${ticketId}/reply-draft`).then((r) => r.data)

export const runSuggestion = (ticketId, action) =>
  api.post(`/tickets/${ticketId}/suggestions/${action}`).then((r) => r.data)

export const sendChatQuestion = (question, ticketId = null) =>
  api.post('/chat', { question, ticket_id: ticketId }).then((r) => r.data)

// SLA
export const getSlaConfig = () => api.get('/sla').then((r) => r.data)

export const updateSlaConfig = (config) => api.put('/sla', config).then((r) => r.data)

// Analytics
export const getMetrics = () => api.get('/metrics').then((r) => r.data)

export const getRecurringIssues = () =>
  api.get('/analytics/recurring-issues').then((r) => r.data)

export default api
