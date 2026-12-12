const BASE_URL = (
  import.meta.env.VITE_API_URL ||
  (import.meta.env.PROD
    ? "/api/v1"
    : "http://localhost:5500/api/v1")
).replace(/\/$/, "");
const TOKEN_KEY = "resideease_token";

export const getToken = () => localStorage.getItem(TOKEN_KEY);
export const saveToken = (token) => localStorage.setItem(TOKEN_KEY, token);
export const clearToken = () => localStorage.removeItem(TOKEN_KEY);

let unauthorizedHandler = () => {};
export const setUnauthorizedHandler = (handler) => {
  unauthorizedHandler = typeof handler === "function" ? handler : () => {};
};

async function request(
  path,
  { method = "GET", body, headers = {}, auth = true, query, signal, rawBody = false } = {},
) {
  const url = new URL(`${BASE_URL}${path}`, window.location.origin);
  if (query) {
    Object.entries(query).forEach(([key, value]) => {
      if (
        value !== "" &&
        value !== null &&
        value !== undefined &&
        value !== false
      ) {
        url.searchParams.set(key, value);
      }
    });
  }

  const token = getToken();
  const response = await fetch(url, {
    method,
    signal,
    headers: {
      Accept: "application/json",
      ...(body !== undefined && !rawBody ? { "Content-Type": "application/json" } : {}),
      ...(auth && token ? { Authorization: `Bearer ${token}` } : {}),
      ...headers,
    },
    ...(body !== undefined ? { body: rawBody ? body : JSON.stringify(body) } : {}),
  });

  let payload;
  try {
    payload = await response.json();
  } catch {
    payload = {
      success: false,
      message: "The server returned an unreadable response.",
    };
  }

  // Every 401 ends the current session; 403 remains a normal permission error.
  if (response.status === 401) {
    clearToken();
    unauthorizedHandler();
  }

  if (!response.ok || payload?.success === false) {
    const error = new Error(
      payload?.message || `Request failed (${response.status}).`,
    );
    error.status = response.status;
    throw error;
  }
  return payload?.data;
}

export const api = {
  signUp: (body) =>
    request("/auth/sign-up", { method: "POST", body, auth: false }),
  signIn: (body) =>
    request("/auth/sign-in", { method: "POST", body, auth: false }),
  registrationOptions: () =>
    request("/auth/registration-options", { auth: false }),
  me: () => request("/auth/me"),
  updateAdminProfile: (body) =>
    request("/auth/profile", { method: "PATCH", body }),
  rooms: () => request("/rooms", { auth: false }),
  properties: () => request("/properties"),
  staff: (propertyId) => request("/staff", { query: { propertyId } }),
  students: () => request("/students"),
  deleteUser: (id) =>
    request("/users/" + encodeURIComponent(id), { method: "DELETE" }),
  assignStaffResidence: (id, propertyId) =>
    request("/staff/" + encodeURIComponent(id) + "/residence", {
      method: "PATCH",
      body: { propertyId },
    }),
  notifications: (options = {}) => request("/notifications", options),
  readNotification: (id) =>
    request("/notifications/" + encodeURIComponent(id) + "/read", {
      method: "PATCH",
    }),
  addProperty: (name, roomCount) =>
    request("/properties", { method: "POST", body: { name, roomCount } }),
  uploadStudentRoster: (file) =>
    request("/students/roster", {
      method: "POST",
      body: file,
      rawBody: true,
      headers: {
        "Content-Type": file.name.toLowerCase().endsWith(".xlsx")
          ? "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"
          : "text/csv",
      },
    }),
  addRoom: (propertyId, roomNumber) =>
    request("/rooms", { method: "POST", body: { propertyId, roomNumber } }),
  addStaff: (body) => request("/staff", { method: "POST", body }),
  tickets: (filters, options = {}) =>
    request("/tickets", { query: filters, ...options }),
  ticket: (id) => request(`/tickets/${encodeURIComponent(id)}`),
  createTicket: (body) => request("/tickets", { method: "POST", body }),
  updateTicket: (id, body) =>
    request(`/tickets/${encodeURIComponent(id)}`, { method: "PATCH", body }),
  addComment: (id, body) =>
    request(`/tickets/${encodeURIComponent(id)}/comments`, {
      method: "POST",
      body: { body },
    }),
};
