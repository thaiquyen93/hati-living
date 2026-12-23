export class ApiError extends Error {
  status: number;
  code: string;

  constructor(status: number, code: string, message: string) {
    super(message || code);
    this.status = status;
    this.code = code;
  }
}

export type AuthActor = {
  id: string;
  userCode: string;
  email: string;
  fullName: string;
  phone: string | null;
  role: "admin" | "saler" | "ctv";
  active: boolean;
  mustChangePassword: boolean;
  hasAvatar?: boolean;
  telegramLinked?: boolean;
  telegramUsername?: string | null;
  permissions?: string[];
  level?: { id: string; code: string; name: string; role: string } | null;
};

let authMeCache: { data: AuthActor; expiresAt: number } | null = null;
let authMeInFlight: Promise<AuthActor> | null = null;
const AUTH_ME_TTL_MS = 8000;

export function clearAuthCache() {
  authMeCache = null;
  authMeInFlight = null;
}

async function parseErrorResponse(res: Response): Promise<never> {
  let code = `http_${res.status}`;
  let message = `Yêu cầu thất bại (${res.status}).`;
  try {
    const body = await res.json();
    if (body && typeof body === "object") {
      if (typeof body.code === "string" && body.code) code = body.code;
      else if (typeof body.error === "string" && body.error) code = body.error;
      if (typeof body.message === "string" && body.message) message = body.message;
    }
  } catch {
    // non-JSON response
  }
  throw new ApiError(res.status, code, message);
}

export async function apiFetch<T = unknown>(path: string, init: RequestInit = {}): Promise<T> {
  const url = path.startsWith("/api/v1") ? path : `/api/v1${path.startsWith("/") ? path : "/" + path}`;
  const method = (init.method || "GET").toUpperCase();

  // Deduplicate and short-cache GET /api/v1/auth/me to eliminate redundant auth round-trips
  if (method === "GET" && url === "/api/v1/auth/me") {
    const now = Date.now();
    if (authMeCache && now < authMeCache.expiresAt) {
      return authMeCache.data as T;
    }
    if (authMeInFlight) {
      return (await authMeInFlight) as T;
    }
    authMeInFlight = (async () => {
      try {
        const res = await fetch(url, {
          ...init,
          credentials: "include",
          cache: "no-store",
        });
        if (!res.ok) await parseErrorResponse(res);
        const data = (await res.json()) as AuthActor;
        authMeCache = { data, expiresAt: Date.now() + AUTH_ME_TTL_MS };
        return data;
      } finally {
        authMeInFlight = null;
      }
    })();
    return (await authMeInFlight) as T;
  }

  // Invalidate client auth cache on mutations to auth, profile, or telegram link
  if (method !== "GET" && (url.startsWith("/api/v1/auth/") || url.startsWith("/api/v1/profile/") || url.startsWith("/api/v1/telegram/"))) {
    clearAuthCache();
  }

  const headers = new Headers(init.headers);
  if (init.body && !(init.body instanceof FormData) && !headers.has("Content-Type")) {
    headers.set("Content-Type", "application/json");
  }
  const res = await fetch(url, {
    ...init,
    headers,
    credentials: "include",
    cache: "no-store",
  });
  if (!res.ok) await parseErrorResponse(res);
  if (res.status === 204) return undefined as T;
  const text = await res.text();
  return (text ? JSON.parse(text) : null) as T;
}

export async function apiUpload<T = unknown>(path: string, formData: FormData): Promise<T> {
  return apiFetch<T>(path, { method: "POST", body: formData });
}
