interface Runtime {
  host: boolean;
  token?: string;
}
declare global {
  interface Window {
    __SUMMA_SERVER__?: Runtime;
  }
}
export const serverMode = () => !!window.__SUMMA_SERVER__;
export const serverHost = () => window.__SUMMA_SERVER__?.host === true;
export async function serverRequest<T>(
  path: string,
  method = "GET",
  body?: unknown,
): Promise<T> {
  const key = new URLSearchParams(location.hash.slice(1)).get("key");
  if (key) {
    sessionStorage.setItem("summa.server-key", key);
    history.replaceState(null, "", location.pathname);
  }
  const token =
    window.__SUMMA_SERVER__?.token ??
    sessionStorage.getItem("summa.server-key");
  const response = await fetch(`/api/${path}`, {
    method,
    headers: {
      Authorization: `Bearer ${token ?? ""}`,
      ...(body === undefined ? {} : { "Content-Type": "application/json" }),
    },
    body: body === undefined ? undefined : JSON.stringify(body),
    signal: AbortSignal.timeout(10000),
  });
  const result = await response.json();
  if (!response.ok) throw Error(result.error ?? "Laptop server unavailable");
  return result as T;
}
export interface ServerState {
  enabled: boolean;
  urls: string[];
}
