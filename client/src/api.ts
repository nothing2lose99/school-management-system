import type { FieldErrors } from '@sm/shared';

const TOKEN_KEY = 'sm_token';

/** URL gốc của API server. Local dev để trống (dùng Vite proxy); production đặt VITE_API_URL, vd. https://my-api.onrender.com */
const API_BASE = `${(import.meta.env.VITE_API_URL ?? '').replace(/\/$/, '')}/api`;

export const tokenStore = {
  get: () => localStorage.getItem(TOKEN_KEY),
  set: (t: string) => localStorage.setItem(TOKEN_KEY, t),
  clear: () => localStorage.removeItem(TOKEN_KEY),
};

export class ApiError extends Error {
  constructor(
    public status: number,
    message: string,
    public fieldErrors?: FieldErrors,
    public code?: string,
  ) {
    super(message);
  }
}

const authHeader = (): Record<string, string> => {
  const token = tokenStore.get();
  return token ? { Authorization: `Bearer ${token}` } : {};
};

async function handleError(res: Response): Promise<never> {
  if (res.status === 401 && tokenStore.get()) {
    tokenStore.clear();
    window.location.href = `${import.meta.env.BASE_URL}login`;
  }
  const data = await res.json().catch(() => ({}));
  if (data.code === 'PASSWORD_CHANGE_REQUIRED') {
    window.dispatchEvent(new Event('sm:password-change-required'));
  }
  throw new ApiError(res.status, data.message ?? 'Đã có lỗi xảy ra', data.fieldErrors, data.code);
}

async function request<T>(method: string, url: string, body?: unknown): Promise<T> {
  const res = await fetch(`${API_BASE}${url}`, {
    method,
    headers: { 'Content-Type': 'application/json', ...authHeader() },
    body: body !== undefined ? JSON.stringify(body) : undefined,
  });
  if (!res.ok) return handleError(res);
  if (res.status === 204) return undefined as T;
  return res.json() as Promise<T>;
}

/** Tải file nhị phân và kích hoạt lưu file trên trình duyệt */
async function download(url: string, fallbackName: string) {
  const res = await fetch(`${API_BASE}${url}`, { headers: authHeader() });
  if (!res.ok) return handleError(res);
  const blob = await res.blob();
  const disposition = res.headers.get('Content-Disposition') ?? '';
  const name = disposition.match(/filename="?([^"]+)"?/)?.[1] ?? fallbackName;
  const href = URL.createObjectURL(blob);
  const a = Object.assign(document.createElement('a'), { href, download: name });
  document.body.appendChild(a);
  a.click();
  a.remove();
  URL.revokeObjectURL(href);
}

/** Gửi file thô (application/octet-stream) */
async function upload<T>(url: string, file: File): Promise<T> {
  const res = await fetch(`${API_BASE}${url}`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/octet-stream', ...authHeader() },
    body: file,
  });
  if (!res.ok) return handleError(res);
  return res.json() as Promise<T>;
}

export const api = {
  get: <T>(url: string) => request<T>('GET', url),
  post: <T>(url: string, body?: unknown) => request<T>('POST', url, body),
  put: <T>(url: string, body?: unknown) => request<T>('PUT', url, body),
  delete: <T = void>(url: string) => request<T>('DELETE', url),
  download,
  upload,
};

/** Tạo query string, bỏ qua giá trị rỗng */
export function toQuery(params: Record<string, string | number | undefined | null>) {
  const q = new URLSearchParams();
  Object.entries(params).forEach(([k, v]) => {
    if (v !== undefined && v !== null && v !== '') q.set(k, String(v));
  });
  const s = q.toString();
  return s ? `?${s}` : '';
}
