import api from "./axios";

export async function getSettings() {
  const response = await api.get("/api/settings");
  return response.data.data;
}

export async function saveSettings(payload) {
  const response = await api.put("/api/settings", payload);
  return response.data.data;
}
