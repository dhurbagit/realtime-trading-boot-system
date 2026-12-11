import api from "./axios";

export async function getBrokerAccounts() {
  const res = await api.get("/api/brokers/accounts");
  return res.data.data;
}

export async function linkBrokerAccount(payload) {
  const res = await api.post("/api/brokers/accounts", payload);
  return res.data.data;
}

export async function verifyBrokerAccount(id) {
  const res = await api.post(`/api/brokers/accounts/${id}/verify`, {}, { timeout: 20000 });
  return res.data.data;
}

export async function setBrokerKillSwitch(id, killSwitch) {
  const res = await api.patch(`/api/brokers/accounts/${id}/kill-switch`, { killSwitch });
  return res.data.data;
}

export async function disconnectBrokerAccount(id) {
  const res = await api.delete(`/api/brokers/accounts/${id}`);
  return res.data.data;
}

export async function submitBrokerOrder(payload) {
  const res = await api.post("/api/brokers/order", payload, { timeout: 20000 });
  return res.data.data;
}

export async function getBrokerOrderLogs() {
  const res = await api.get("/api/brokers/orders");
  return res.data.data;
}
