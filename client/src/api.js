const TOKEN_KEY = 'medbiz_saas_token';
const WS_KEY = 'medbiz_saas_active_ws';

export function getToken() {
  return localStorage.getItem(TOKEN_KEY);
}

export function setToken(token) {
  if (token) localStorage.setItem(TOKEN_KEY, token);
  else localStorage.removeItem(TOKEN_KEY);
}

export function getActiveWorkspaceId() {
  return localStorage.getItem(WS_KEY);
}

export function setActiveWorkspaceId(id) {
  if (id) localStorage.setItem(WS_KEY, String(id));
  else localStorage.removeItem(WS_KEY);
}

export async function api(path, options = {}) {
  const token = getToken();
  const wsId = getActiveWorkspaceId();
  const headers = {
    'Content-Type': 'application/json',
    ...(token ? { Authorization: `Bearer ${token}` } : {}),
    ...(wsId ? { 'X-Workspace-Id': wsId } : {}),
    ...(options.headers || {}),
  };

  const res = await fetch(`/api${path}`, {
    ...options,
    headers,
    body: options.body !== undefined && typeof options.body !== 'string' ? JSON.stringify(options.body) : options.body,
  });

  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    throw new Error(data.error || `Request failed (${res.status})`);
  }
  return data;
}
