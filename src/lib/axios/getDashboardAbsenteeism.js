import api from "./api-template";

export async function getDashboardAbsenteeism({ forceRefresh = false, signal } = {}) {
  const response = await api.get("/api/dashboard-absenteeism/summary", {
    params: forceRefresh ? { refresh: 1 } : undefined,
    withCredentials: true,
    signal,
  });
  return response.data;
}
