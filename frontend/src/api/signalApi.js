import api from "./axios";

export async function getSignals() {
  const response = await api.get("/api/signals");
  return response.data.data;
}

export async function analyzeSignal(signalId) {
  const response = await api.post(`/api/signals/${signalId}/analyze`, {}, { timeout: 45000 });
  return response.data.data;
}
