import "server-only";
import { cookies } from "next/headers";
import { ApiError } from "./api-client";

const BACKEND_URL = (process.env.BACKEND_INTERNAL_URL || "http://127.0.0.1:8080").replace(/\/+$/, "");

export async function serverApiFetch<T = unknown>(path: string, init: RequestInit = {}): Promise<T> {
  const store = await cookies();
  const cookieHeader = store.getAll().map(c => `${c.name}=${c.value}`).join("; ");
  const cleanPath = path.startsWith("/api/v1") ? path : `/api/v1${path.startsWith("/") ? path : "/" + path}`;
  const headers = new Headers(init.headers);
  if (cookieHeader) headers.set("cookie", cookieHeader);
  if (init.body && !(init.body instanceof FormData) && !headers.has("Content-Type")) {
    headers.set("Content-Type", "application/json");
  }
  const res = await fetch(`${BACKEND_URL}${cleanPath}`, {
    ...init,
    headers,
    cache: "no-store",
  });
  if (!res.ok) {
    let code = `http_${res.status}`;
    let message = `Upstream error ${res.status}`;
    try {
      const body = await res.json();
      if (body?.code) code = body.code;
      else if (body?.error) code = body.error;
      if (body?.message) message = body.message;
    } catch {
      // ignore parse failure
    }
    throw new ApiError(res.status, code, message);
  }
  const text = await res.text();
  return (text ? JSON.parse(text) : null) as T;
}
