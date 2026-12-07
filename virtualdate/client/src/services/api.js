import axios from 'axios';

// Use VITE_API_URL if configured, otherwise relative /api
const api = axios.create({
  baseURL: import.meta.env.VITE_API_URL || '/api',
  withCredentials: true,
  timeout: 65000, // Accommodate free-tier backend cold starts without premature aborts
});

// Retry once on transient gateway / cold-start errors and clear expired sessions cleanly
api.interceptors.response.use(
  (response) => response,
  async (error) => {
    const config = error.config;
    const status = error.response?.status;

    if (
      config &&
      !config._retried &&
      (!error.response || status === 502 || status === 503 || status === 504)
    ) {
      config._retried = true;
      await new Promise((resolve) => setTimeout(resolve, 1500));
      return api(config);
    }

    if (status === 401 && config?.headers?.Authorization) {
      const msg = String(error.response?.data?.message || '').toLowerCase();
      if (msg.includes('session expired') || msg.includes('token failed') || msg.includes('no token')) {
        try {
          localStorage.removeItem('vd-auth');
        } catch (e) {}
        delete api.defaults.headers.common['Authorization'];
      }
    }

    return Promise.reject(error);
  }
);

export default api;
