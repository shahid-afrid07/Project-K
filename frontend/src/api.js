import axios from 'axios';

const client = axios.create({
  baseURL: '/api',
  headers: { 'Content-Type': 'application/json' },
});

export const health = () => client.get('/health');
export const listTickets = (params = {}) => {
  const activeFilters = Object.fromEntries(
    Object.entries(params).filter(([, value]) => value !== '' && value !== null && value !== undefined)
  );
  return client.get('/tickets', { params: activeFilters });
};
export const getTicket = (id) => client.get(`/tickets/${id}`);
export const updateTicket = (id, data) => client.patch(`/tickets/${id}`, data);
export const ingestEmail = (data) => client.post('/emails', data);
export const listEmails = (params) => client.get('/emails', { params });
export const uploadFile = (file) => {
  const form = new FormData();
  form.append('file', file);
  // Override the shared JSON content type so Axios sends the FormData body
  // with a multipart boundary that FastAPI's UploadFile endpoint can read.
  return client.post('/emails/upload', form, {
    headers: { 'Content-Type': 'multipart/form-data' },
  });
};
export const loadSample = () => client.post('/emails/load-sample');
export const uploadFileLive = (file) => {
  const form = new FormData();
  form.append('file', file);
  return client.post('/emails/upload/live', form, {
    headers: { 'Content-Type': 'multipart/form-data' },
  });
};
export const getUploadJobs = () => client.get('/emails/upload/jobs');
export const getUploadJob = (jobId) => client.get(`/emails/upload/jobs/${jobId}`);
export const cancelUploadJob = (jobId) => client.delete(`/emails/upload/jobs/${jobId}`);
export const generateReplyDraft = (id) => client.post(`/tickets/${id}/reply-draft`);
export const runSuggestion = (id, action) => client.post(`/tickets/${id}/suggestions/${action}`);
export const chat = (question, ticket_id) => client.post('/chat', { question, ticket_id });
export const getSla = () => client.get('/sla');
export const updateSla = (data) => client.put('/sla', data);
export const getSettings = () => client.get('/settings');
export const updateSettings = (data) => client.put('/settings', data);
export const resetInbox = () => client.post('/demo/reset-inbox');
export const exportTickets = (format) => client.get('/tickets/export', { params: { format }, responseType: 'blob' });
export const getMetrics = () => client.get('/metrics');
export const getRecurringIssues = () => client.get('/analytics/recurring-issues');

const api = {
  health, listTickets, getTicket, updateTicket, ingestEmail, listEmails, uploadFile, loadSample,
  uploadFileLive, getUploadJobs, getUploadJob, cancelUploadJob,
  generateReplyDraft, runSuggestion, chat, getSla, updateSla, getSettings, updateSettings,
  resetInbox, exportTickets, getMetrics, getRecurringIssues,
};

export { api };
export default api;
