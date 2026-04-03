const BASE = '/api';

function getToken() {
  return localStorage.getItem('ocotillio_token');
}

export async function api(path, options = {}) {
  const token = getToken();
  const headers = { 'Content-Type': 'application/json', ...options.headers };
  if (token) headers['Authorization'] = `Bearer ${token}`;

  const res = await fetch(`${BASE}${path}`, { ...options, headers });

  if (res.status === 401) {
    localStorage.removeItem('ocotillio_token');
    localStorage.removeItem('ocotillio_user');
    window.location.href = '/login';
    throw new Error('Unauthorized');
  }

  const data = await res.json();
  if (!res.ok) throw new Error(data.error || 'Request failed');
  return data;
}

export function apiGet(path) {
  return api(path);
}

export function apiPatch(path, body) {
  return api(path, { method: 'PATCH', body: JSON.stringify(body) });
}

export function apiPost(path, body) {
  return api(path, { method: 'POST', body: JSON.stringify(body) });
}
