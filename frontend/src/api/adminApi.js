import api from "./axios";

export async function getAdminOverview() {
  const response = await api.get("/api/admin/overview");
  return response.data.data;
}

export async function getAdminUsers() {
  const response = await api.get("/api/admin/users");
  return response.data.data;
}

export async function updateAdminUserRole(userId, role) {
  const response = await api.patch(`/api/admin/users/${userId}/role`, { role });
  return response.data.data;
}

export async function getAdminPaperTrades() {
  const response = await api.get("/api/admin/paper-trades");
  return response.data.data;
}
