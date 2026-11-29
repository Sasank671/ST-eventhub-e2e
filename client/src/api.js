export const TOKEN_KEY = 'eventhub.token';
export const USER_KEY = 'eventhub.user';

export class ApiError extends Error {
  constructor(message, status, fields) {
    super(message);
    this.status = status;
    this.fields = fields || {};
  }
}

let unauthorizedHandler = () => {};
export function onUnauthorized(handler) {
  unauthorizedHandler = handler;
}

export async function api(path, { method = 'GET', body } = {}) {
  const token = localStorage.getItem(TOKEN_KEY);
  const headers = {};
  if (body !== undefined) headers['Content-Type'] = 'application/json';
  if (token) headers.Authorization = `Bearer ${token}`;

  let res;
  try {
    res = await fetch(`/api${path}`, { method, headers, body: body === undefined ? undefined : JSON.stringify(body) });
  } catch {
    throw new ApiError('Could not reach the server. Check your connection and try again.', 0);
  }

  let data = null;
  try {
    data = await res.json();
  } catch {
    // 204 or a non-JSON error page
  }
  if (res.status === 401 && token) unauthorizedHandler();
  if (!res.ok) {
    const fallback = res.status >= 500 ? 'Something went wrong on the server. Please try again.' : `Request failed (${res.status})`;
    throw new ApiError(data?.error || fallback, res.status, data?.fields);
  }
  return data;
}
