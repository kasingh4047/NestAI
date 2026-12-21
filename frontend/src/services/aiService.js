/**
 * AI design generation always runs on the Spring Boot backend, which holds the OpenAI key.
 * This works in both mock and real mode: in mock mode the rest of the app uses sample data,
 * but images come from the real AI service whenever it is running and configured.
 */
import { apiClient as http } from "./apiClient";

export const aiService = {
  /** { available, provider, model, reason }. A server that can't be reached reports unavailable. */
  async status() {
    try {
      return await http.get("/ai/status", { timeout: 4000 });
    } catch {
      return { available: false, provider: "OpenAI", model: null, reason: "The NestAI AI server isn't running.", offline: true };
    }
  },

  /** Starts a job. `request` is the design brief; `photo` (optional) is a File/Blob. */
  generate(roomId, request, photo) {
    const form = new FormData();
    form.append("request", new Blob([JSON.stringify(request)], { type: "application/json" }));
    if (photo) form.append("photo", photo, photo.name || "room.jpg");
    return http.post(`/rooms/${encodeURIComponent(roomId)}/designs/generate`, form, { timeout: 60000 });
  },

  job: (jobId) => http.get(`/generation-jobs/${encodeURIComponent(jobId)}`),

  /**
   * Real-time job updates via Server-Sent Events (each partial preview arrives as soon as the AI draws it).
   * If the live connection drops, it falls back to polling so the page never gets stuck.
   * Returns an unsubscribe function.
   */
  subscribe(jobId, onUpdate, onError) {
    const base = (import.meta.env.VITE_API_BASE_URL || "/api/v1").replace(/\/$/, "");
    let closed = false;
    let source = null;
    let poller = null;
    const finished = (s) => s === "COMPLETED" || s === "FAILED";

    const stop = () => {
      closed = true;
      source?.close();
      clearInterval(poller);
    };
    const deliver = (state) => {
      if (closed) return;
      onUpdate(state);
      if (finished(state.status)) stop();
    };
    const startPolling = () => {
      if (closed || poller) return;
      let inFlight = false;
      poller = setInterval(async () => {
        if (inFlight || closed) return;
        inFlight = true;
        try {
          deliver(await aiService.job(jobId));
        } catch (err) {
          stop();
          onError?.(err);
        } finally {
          inFlight = false;
        }
      }, 1500);
    };

    if (typeof EventSource === "undefined") {
      startPolling();
    } else {
      source = new EventSource(`${base}/generation-jobs/${encodeURIComponent(jobId)}/events`);
      source.addEventListener("job", (e) => {
        try {
          deliver(JSON.parse(e.data));
        } catch {
          /* ignore a malformed event; the next one replaces it */
        }
      });
      source.onerror = () => {
        // The server closes the stream when the job ends; otherwise keep going by polling.
        source.close();
        startPolling();
      };
    }
    return stop;
  },
};
