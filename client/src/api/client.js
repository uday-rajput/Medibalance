import axios from 'axios';

export const TOKEN_KEY = 'medibalance.token';

const client = axios.create({
  baseURL: '/api',
  timeout: 20000,
  headers: { 'Content-Type': 'application/json' },
});

let onUnauthorized = null;
let onError = null;

export function setAuthInterceptors({ unauthorized, error } = {}) {
  onUnauthorized = unauthorized;
  onError = error;
}

client.interceptors.request.use((config) => {
  const token = typeof localStorage !== 'undefined' ? localStorage.getItem(TOKEN_KEY) : null;
  if (token) config.headers.Authorization = `Bearer ${token}`;
  return config;
});

client.interceptors.response.use(
  (response) => response,
  (err) => {
    const status = err?.response?.status;
    const body = err?.response?.data;
    const message =
      body?.error?.message ||
      (status === 401 ? 'Your session has expired. Please sign in again.' : null) ||
      (err?.code === 'ECONNABORTED' ? 'The server took too long to respond. Please retry.' : null) ||
      'Unable to reach the MediBalance API. Please check the server and retry.';
    const normalized = {
      status,
      code: body?.error?.code || 'REQUEST_FAILED',
      message,
      details: body?.error?.details || [],
    };
    if (status === 401 && onUnauthorized) onUnauthorized(normalized);
    if (onError) onError(normalized);
    return Promise.reject(normalized);
  },
);

export const unwrap = (promise) => promise.then((res) => res.data.data);

export const api = {
  health: () => unwrap(client.get('/health')),
  login: (payload) => unwrap(client.post('/auth/login', payload)),
  me: () => unwrap(client.get('/auth/me')),
  register: (payload) => unwrap(client.post('/auth/register', payload)),
  changePassword: (payload) => unwrap(client.patch('/auth/password', payload)),

  dashboard: () => unwrap(client.get('/dashboard')),

  patients: (params = {}) => unwrap(client.get('/patients', { params })),
  createPatient: (payload) => unwrap(client.post('/patients', payload)),
  updatePatient: (id, payload) => unwrap(client.patch(`/patients/${id}`, payload)),
  deletePatient: (id) => unwrap(client.delete(`/patients/${id}`)),
  generatePatients: (payload) => unwrap(client.post('/patients/synthetic/generate', payload)),

  resources: (params = {}) => unwrap(client.get('/resources', { params })),
  resourceAvailability: () => unwrap(client.get('/resources/availability')),
  seedResources: () => unwrap(client.post('/resources/seed')),
  createResource: (payload) => unwrap(client.post('/resources', payload)),
  updateResource: (id, payload) => unwrap(client.patch(`/resources/${id}`, payload)),
  deleteResource: (id) => unwrap(client.delete(`/resources/${id}`)),

  priority: () => unwrap(client.get('/priority')),
  updatePriority: (id, categories) => unwrap(client.put(`/priority/${id}`, { categories })),
  activatePriority: (id) => unwrap(client.post(`/priority/${id}/activate`)),

  allocations: (params = {}) => unwrap(client.get('/allocations', { params })),
  allocate: (payload) => unwrap(client.post('/allocations', payload)),
  release: (id) => unwrap(client.post(`/allocations/${id}/release`)),
  waitlist: () => unwrap(client.get('/allocations/waitlist')),
  sweepWaitlist: () => unwrap(client.post('/allocations/sweep')),
  removeWaitlist: (id) => unwrap(client.post(`/allocations/waitlist/${id}/remove`)),

  scenarioPresets: () => unwrap(client.get('/simulations/scenarios')),
  simulations: (params = {}) => unwrap(client.get('/simulations', { params })),
  simulation: (id) => unwrap(client.get(`/simulations/${id}`)),
  runSimulation: (payload) => unwrap(client.post('/simulations', payload)),
  deleteSimulation: (id) => unwrap(client.delete(`/simulations/${id}`)),

  analytics: (endpoint, params = {}) => unwrap(client.get(`/analytics/${endpoint}`, { params })),

  aiStatus: () => unwrap(client.get('/ai/status')),
  explainSimulation: (simulationId) => unwrap(client.post('/ai/explain-simulation', { simulationId })),
  queryAi: (payload) => unwrap(client.post('/ai/query', payload)),

  notifications: (params = {}) => unwrap(client.get('/notifications', { params })),
  markNotificationRead: (id) => unwrap(client.patch(`/notifications/${id}/read`)),
  markAllNotificationsRead: () => unwrap(client.patch('/notifications/read-all')),

  reportableSimulations: () => unwrap(client.get('/reports')),
  downloadReport: async (path, filename) => {
    const response = await client.get(path, { responseType: 'blob' });
    const url = URL.createObjectURL(response.data);
    const link = document.createElement('a');
    link.href = url;
    link.download =
      response.headers['content-disposition']?.match(/filename="([^"]+)"/)?.[1] || filename;
    document.body.appendChild(link);
    link.click();
    link.remove();
    URL.revokeObjectURL(url);
    return { downloaded: true, filename: link.download };
  },

  settings: () => unwrap(client.get('/settings')),
  updateSettings: (payload) => unwrap(client.put('/settings/hospital', payload)),

  users: () => unwrap(client.get('/users')),
  createUser: (payload) => unwrap(client.post('/users', payload)),
  updateUser: (id, payload) => unwrap(client.patch(`/users/${id}`, payload)),
  deleteUser: (id) => unwrap(client.delete(`/users/${id}`)),
};

export default client;
