const TOKEN_KEY = 'koperasi_token';

export function getToken() {
  return localStorage.getItem(TOKEN_KEY) || '';
}

export function setToken(token) {
  if (token) localStorage.setItem(TOKEN_KEY, token);
  else localStorage.removeItem(TOKEN_KEY);
}

let unauthorizedHandler = null;
export function onUnauthorized(cb) {
  unauthorizedHandler = cb;
}

export async function apiRequest(path, { method = 'GET', body, headers = {} } = {}) {
  const token = getToken();
  const opts = {
    method,
    headers: {
      ...(body !== undefined ? { 'Content-Type': 'application/json' } : {}),
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
      ...headers,
    },
    ...(body !== undefined ? { body: JSON.stringify(body) } : {}),
  };

  const res = await fetch(`/api${path}`, opts);
  const isJson = (res.headers.get('content-type') || '').includes('application/json');
  const data = isJson ? await res.json() : await res.text();

  if (!res.ok) {
    if (res.status === 401 && unauthorizedHandler && !path.startsWith('/auth/login')) {
      unauthorizedHandler(data?.code === 'SESSION_TIMEOUT' ? 'timeout' : 'expired');
    }
    const msg = (data && data.error) || `Permintaan gagal (${res.status})`;
    const err = new Error(msg);
    err.status = res.status;
    err.data = data;
    throw err;
  }
  return data;
}

/**
 * Authenticated file download using Authorization Bearer header (never puts JWT in URL).
 */
export async function downloadFile(path, params = {}, fallbackFilename = 'download') {
  const token = getToken();
  const cleanParams = {};
  for (const [k, v] of Object.entries(params || {})) {
    if (v !== undefined && v !== null && v !== '') cleanParams[k] = String(v);
  }
  const qs = new URLSearchParams(cleanParams).toString();
  const url = `/api${path}${qs ? `?${qs}` : ''}`;

  const res = await fetch(url, {
    method: 'GET',
    headers: token ? { Authorization: `Bearer ${token}` } : {},
  });

  if (!res.ok) {
    const isJson = (res.headers.get('content-type') || '').includes('application/json');
    const data = isJson ? await res.json().catch(() => null) : null;
    if (res.status === 401 && unauthorizedHandler) {
      unauthorizedHandler(data?.code === 'SESSION_TIMEOUT' ? 'timeout' : 'expired');
    }
    throw new Error((data && data.error) || `Gagal mengunduh file (${res.status}).`);
  }

  const blob = await res.blob();
  const disposition = res.headers.get('content-disposition') || '';
  const match = disposition.match(/filename\*?=(?:UTF-8''|")?([^";\n]+)/i);
  const filename = match ? decodeURIComponent(match[1].replace(/"/g, '').trim()) : fallbackFilename;

  const objectUrl = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = objectUrl;
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  link.remove();
  setTimeout(() => URL.revokeObjectURL(objectUrl), 1000);
}
