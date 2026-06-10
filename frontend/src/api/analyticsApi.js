import api from "./axios";

export async function getAnalyticsSummary() {
  const response = await api.get("/api/analytics/summary");
  return response.data.data;
}
