const TOKEN_KEY = 'medbiz_saas_token';
const WS_KEY = 'medbiz_saas_active_ws';

// In-memory Stale-While-Revalidate cache for instant 0ms tab switching
const responseCache = new Map();
const inflightRequests = new Map();

export function getToken() {
  return localStorage.getItem(TOKEN_KEY);
}

export function setToken(token) {
  responseCache.clear();
  if (token) localStorage.setItem(TOKEN_KEY, token);
  else localStorage.removeItem(TOKEN_KEY);
}

export function getActiveWorkspaceId() {
  return localStorage.getItem(WS_KEY);
}

export function setActiveWorkspaceId(id) {
  responseCache.clear();
  if (id) localStorage.setItem(WS_KEY, String(id));
  else localStorage.removeItem(WS_KEY);
}

export function clearApiCache() {
  responseCache.clear();
}

function cacheKey(path) {
  return `${getActiveWorkspaceId() || 'root'}::${path}`;
}

export function getCachedApi(path) {
  const entry = responseCache.get(cacheKey(path));
  return entry ? entry.data : null;
}

export async function api(path, options = {}) {
  const method = (options.method || 'GET').toUpperCase();
  const token = getToken();
  const wsId = getActiveWorkspaceId();
  const key = cacheKey(path);

  // Deduplicate concurrent identical GET requests
  if (method === 'GET' && !options.noCache && inflightRequests.has(key)) {
    return inflightRequests.get(key);
  }

  const doFetch = async () => {
    const headers = {
      'Content-Type': 'application/json',
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
      ...(wsId ? { 'X-Workspace-Id': wsId } : {}),
      ...(options.headers || {}),
    };

    const res = await fetch(`/api${path}`, {
      ...options,
      method,
      headers,
      body: options.body !== undefined && typeof options.body !== 'string' ? JSON.stringify(options.body) : options.body,
    });

    const data = await res.json().catch(() => ({}));
    if (!res.ok) {
      throw new Error(data.error || `Request failed (${res.status})`);
    }

    if (method === 'GET') {
      responseCache.set(key, { data, ts: Date.now() });
    } else {
      // Any write invalidates cached GETs for this workspace so fresh data loads cleanly
      responseCache.clear();
    }
    return data;
  };

  if (method === 'GET' && !options.noCache) {
    const promise = doFetch().finally(() => inflightRequests.delete(key));
    inflightRequests.set(key, promise);
    return promise;
  }

  return doFetch();
}

// Background-warm endpoints so clicking any tab opens instantaneously
export function prefetchEndpoints(paths = []) {
  for (const p of paths) {
    const entry = responseCache.get(cacheKey(p));
    if (!entry || Date.now() - entry.ts > 15000) {
      api(p).catch(() => {});
    }
  }
}
