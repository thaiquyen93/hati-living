import { NextRequest } from "next/server";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const BACKEND_URL = (process.env.BACKEND_INTERNAL_URL || "http://127.0.0.1:8080").replace(/\/+$/, "");

async function proxy(request: NextRequest, { params }: { params: Promise<{ path: string[] }> }) {
  const { path } = await params;
  const target = `${BACKEND_URL}/api/v1/${path.map(encodeURIComponent).join("/")}${request.nextUrl.search}`;

  const headers = new Headers();
  for (const name of ["cookie", "authorization", "content-type", "accept", "x-telegram-bot-api-secret-token"]) {
    const val = request.headers.get(name);
    if (val) headers.set(name, val);
  }

  const hasBody = request.method !== "GET" && request.method !== "HEAD";
  const body = hasBody ? await request.arrayBuffer() : undefined;

  let upstream: Response;
  try {
    upstream = await fetch(target, {
      method: request.method,
      headers,
      body: hasBody && body && body.byteLength > 0 ? body : undefined,
      redirect: "manual",
      cache: "no-store",
    });
  } catch {
    return Response.json(
      { error: "backend_unavailable", code: "backend_unavailable", message: "Không kết nối được máy chủ backend Spring Boot." },
      { status: 502 }
    );
  }

  const outHeaders = new Headers();
  for (const name of ["content-type", "cache-control", "content-disposition"]) {
    const val = upstream.headers.get(name);
    if (val) outHeaders.set(name, val);
  }
  const ct = upstream.headers.get("content-type") || "";
  if (ct.includes("text/event-stream")) {
    outHeaders.set("cache-control", "no-cache, no-transform");
    outHeaders.set("x-accel-buffering", "no");
  }
  const setCookies = typeof upstream.headers.getSetCookie === "function" ? upstream.headers.getSetCookie() : [];
  if (setCookies.length > 0) {
    for (const c of setCookies) outHeaders.append("set-cookie", c);
  } else {
    const sc = upstream.headers.get("set-cookie");
    if (sc) outHeaders.append("set-cookie", sc);
  }

  return new Response(upstream.body, {
    status: upstream.status,
    headers: outHeaders,
  });
}

export { proxy as GET, proxy as POST, proxy as PUT, proxy as PATCH, proxy as DELETE, proxy as OPTIONS };
