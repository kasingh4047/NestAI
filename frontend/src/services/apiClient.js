import axios from "axios";
import { tokenStorage } from "./tokenStorage";

/** true = in-browser mock data (src/mocks); false = Spring Boot REST API. */
export const USE_MOCK = import.meta.env.VITE_USE_MOCK !== "false";

export const apiClient = axios.create({
  baseURL: import.meta.env.VITE_API_BASE_URL || "/api/v1",
  timeout: 30000,
});

apiClient.interceptors.request.use((config) => {
  const token = tokenStorage.token;
  if (token) config.headers.Authorization = `Bearer ${token}`;
  return config;
});

apiClient.interceptors.response.use(
  (response) => response.data,
  (error) => {
    const status = error.response?.status;
    if (status === 401) {
      tokenStorage.clear();
      window.dispatchEvent(new Event("nestai:unauthorized"));
    }
    const message =
      error.response?.data?.message ||
      (error.code === "ECONNABORTED" ? "The server took too long to respond." : null) ||
      (!error.response ? "Cannot reach the NestAI server. Check your connection." : "Something went wrong. Please try again.");
    return Promise.reject(Object.assign(new Error(message), { status, details: error.response?.data }));
  },
);
