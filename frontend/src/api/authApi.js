import api from "./axios";

export async function login(payload) {
  const response = await api.post("/api/auth/login", payload);
  return response.data.data;
}

export async function register(payload) {
  const response = await api.post("/api/auth/register", payload);
  return response.data.data;
}

export async function me() {
  const response = await api.get("/api/auth/me");
  return response.data.data;
}
