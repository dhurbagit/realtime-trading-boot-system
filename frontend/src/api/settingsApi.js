import api from "./axios";

export async function getSettings() {
  const response = await api.get("/api/settings");
  return response.data.data;
}

export async function saveSettings(payload) {
  const response = await api.put("/api/settings", payload);
  return response.data.data;
}

export async function getBotRules() {
  const response = await api.get("/api/settings/bot-rules");
  return response.data.data;
}

export async function saveBotRules(payload) {
  const response = await api.put("/api/settings/bot-rules", payload);
  return response.data.data;
}

export async function triggerTestAlert(payload) {
  const response = await api.post("/api/settings/test-alert", payload);
  return response.data.data;
}
