import axios from 'axios';

const rawBaseUrl = import.meta.env.VITE_API_BASE_URL || 'http://localhost:5000/api';

const configuredHosts = (
  import.meta.env.VITE_ALLOWED_API_HOSTS || 'localhost:5000,127.0.0.1:5000'
)
  .split(',')
  .map((h) => h.trim().toLowerCase())
  .filter(Boolean);

try {
  const baseHost = new URL(rawBaseUrl, window.location.origin).host.toLowerCase();
  if (baseHost) {
    configuredHosts.push(baseHost);
  }
} catch {
  // Ignore malformed base URL here; axios will reject invalid URLs on request
}

const allowedHosts = new Set(configuredHosts);

const axiosClient = axios.create({
  baseURL: rawBaseUrl,
  withCredentials: true,
  timeout: 20000,
  headers: {
    'Content-Type': 'application/json',
    'X-Requested-With': 'XMLHttpRequest',
  },
});

axiosClient.interceptors.request.use((config) => {
  const fullUrl = new URL(config.url || '', config.baseURL || window.location.origin);
  if (!allowedHosts.has(fullUrl.host.toLowerCase())) {
    return Promise.reject(new Error(`Blocked request to untrusted host: ${fullUrl.host}`));
  }

  if (config.data instanceof FormData && config.headers) {
    delete config.headers['Content-Type'];
  }

  return config;
});

export default axiosClient;