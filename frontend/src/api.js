export const API_ORIGIN = import.meta.env.VITE_API_URL || "http://localhost:8001";

export async function api(path, { token, ...options } = {}) {
  const headers = new Headers(options.headers || {});
  if (token) headers.set("Authorization", `Bearer ${token}`);
  if (options.body && !(options.body instanceof FormData) && !headers.has("Content-Type")) {
    headers.set("Content-Type", "application/json");
    options.body = JSON.stringify(options.body);
  }
  const response = await fetch(`${API_ORIGIN}${path}`, { ...options, headers });
  if (response.status === 204) return null;
  const contentType = response.headers.get("content-type") || "";
  const payload = contentType.includes("application/json") ? await response.json() : await response.text();
  if (!response.ok) {
    const message = payload?.detail || payload?.message || `Request failed (${response.status}).`;
    throw new Error(message);
  }
  return payload;
}

export function assistantChat(payload, token) {
  return api("/api/assistant/chat", { method: "POST", token, body: payload });
}

export function searchInspiration(query, token) {
  const search = new URLSearchParams({ q: query });
  return api(`/api/inspiration/search?${search}`, { token });
}

export function imageAsDataUrl(file) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(reader.result);
    reader.onerror = () => reject(new Error("Unable to read this image."));
    reader.readAsDataURL(file);
  });
}

export async function mediaObjectUrl(mediaId, token) {
  if (!mediaId) return "";
  const response = await fetch(`${API_ORIGIN}/api/media/${mediaId}`, {
    headers: { Authorization: `Bearer ${token}` },
  });
  if (!response.ok) throw new Error("Unable to load this saved image.");
  return URL.createObjectURL(await response.blob());
}

export async function protectedAudioUrl(path, token) {
  const response = await fetch(`${API_ORIGIN}${path}`, {
    headers: { Authorization: `Bearer ${token}` },
  });
  if (!response.ok) throw new Error("Unable to load Jessica's audio response.");
  return URL.createObjectURL(await response.blob());
}
