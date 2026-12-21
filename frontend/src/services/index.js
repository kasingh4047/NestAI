/**
 * Service layer. Pages import from here only.
 * Each service has a REAL implementation (Spring Boot REST via Axios) and a MOCK implementation
 * (src/mocks/mockApi.js). VITE_USE_MOCK chooses which one is exported; no page code changes when
 * the backend is connected.
 */
import { mockApi } from "../mocks/mockApi";
import { USE_MOCK, apiClient as http } from "./apiClient";
import { aiService } from "./aiService";
import { liveShopService } from "./liveShopService";

const real = {
  auth: {
    login: (body) => http.post("/auth/login", body),
    register: (body) => http.post("/auth/register", body),
    me: () => http.get("/auth/me"),
    forgotPassword: (email) => http.post("/auth/forgot-password", { email }),
  },
  dashboard: {
    get: () => http.get("/dashboard"),
    notifications: () => http.get("/notifications"),
  },
  projects: {
    list: (params) => http.get("/projects", { params }),
    get: (id) => http.get(`/projects/${id}`),
    create: (body) => http.post("/projects", body),
    update: (id, body) => http.put(`/projects/${id}`, body),
    remove: (id) => http.delete(`/projects/${id}`),
    addRoom: (projectId, body) => http.post(`/projects/${projectId}/rooms`, body),
    updateRoom: (_projectId, roomId, body) => http.put(`/rooms/${roomId}`, body),
    deleteRoom: (_projectId, roomId) => http.delete(`/rooms/${roomId}`),
    setRoomPhoto: (_projectId, roomId, file) => {
      if (!file) return http.delete(`/rooms/${roomId}/photo`);
      const form = new FormData();
      form.append("photo", file);
      return http.put(`/rooms/${roomId}/photo`, form);
    },
  },
  designs: {
    list: ({ roomId, projectId } = {}) => (roomId ? http.get(`/rooms/${roomId}/designs`) : http.get("/designs", { params: { projectId } })),
    // Same multipart contract as the AI service: "request" JSON part + optional "photo".
    generate: ({ roomId, photo, ...request }) => aiService.generate(roomId, request, photo),
    job: (jobId) => http.get(`/generation-jobs/${jobId}`),
    subscribe: (jobId, onUpdate, onError) => aiService.subscribe(jobId, onUpdate, onError),
    select: (id) => http.post(`/designs/${id}/select`),
    materials: (id) => http.get(`/designs/${id}/materials`),
    applyMaterials: (id) => http.post(`/designs/${id}/materials/apply`),
    toggleFavourite: (id) => http.post(`/designs/${id}/favourite`),
    remove: ({ id, roomId } = {}) => (id ? http.delete(`/designs/${id}`) : http.delete(`/rooms/${roomId}/designs`)),
  },
  products: {
    categories: () => http.get("/categories"),
    list: (params) => http.get("/products", { params }),
    brands: () => http.get("/products/brands"),
    nearbySuppliers: (params) => http.get("/suppliers/nearby", { params }),
    get: async (id, quantity = 1) => {
      const [product, offers] = await Promise.all([http.get(`/products/${id}`), http.get(`/products/${id}/suppliers`, { params: { quantity } })]);
      return { ...product, offers };
    },
  },
  budget: {
    get: (projectId) => http.get(`/projects/${projectId}/budget`),
    addItem: (projectId, body) => http.post(`/projects/${projectId}/budget/items`, body),
    updateItem: (_projectId, itemId, body) => http.put(`/budget/items/${itemId}`, body),
    removeItem: (_projectId, itemId) => http.delete(`/budget/items/${itemId}`),
    updateSettings: (projectId, body) => http.put(`/projects/${projectId}/budget/settings`, body),
    addOnlineItem: (projectId, body) => http.post(`/projects/${projectId}/budget/online-items`, body),
  },
  ecommerce: {
    platforms: () => http.get("/ecommerce/platforms"),
    search: ({ platforms = [], ...params } = {}) => http.get("/ecommerce/search", { params: { ...params, platforms: platforms.join(",") } }),
  },
  admin: {
    dashboard: () => http.get("/admin/dashboard"),
    products: (params) => http.get("/admin/products", { params }),
    createProduct: (body) => http.post("/admin/products", body),
    setProductActive: (id, active) => http.patch(`/admin/products/${id}/status`, { active }),
    suppliers: () => http.get("/admin/suppliers"),
    categories: () => http.get("/admin/categories"),
    customers: (params) => http.get("/admin/customers", { params }),
    customer: (id) => http.get(`/admin/customers/${id}`),
    setCustomerActive: (id, active) => http.patch(`/admin/customers/${id}/status`, { active }),
    staleOffers: (params) => http.get("/admin/offers/stale", { params }),
    updateOfferPrices: (changes) => http.patch("/admin/offers/prices", changes),
    setCustomerPhoto: (id, file) => {
      if (!file) return http.delete(`/admin/customers/${id}/photo`);
      const form = new FormData();
      form.append("photo", file);
      return http.put(`/admin/customers/${id}/photo`, form);
    },
    resetDemoData: () => {
      throw new Error("Demo data reset is only available in mock mode.");
    },
  },
};

const api = USE_MOCK ? mockApi : real;

export const authService = api.auth;
export const dashboardService = api.dashboard;
export const projectService = api.projects;
export const designService = api.designs;
export const productService = api.products;
export const budgetService = api.budget;
export const ecommerceService = api.ecommerce;
export const adminService = api.admin;
export { USE_MOCK, aiService, liveShopService };
