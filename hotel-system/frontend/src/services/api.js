import axios from 'axios';

// Tự động xác định Base URL của API Gateway dựa trên môi trường truy cập
const getBaseURL = () => {
  // Build Cloudflare (vite --mode cloudflare) đặt VITE_API_URL=/api: API cùng origin với trang web.
  if (import.meta.env.VITE_API_URL) {
    return import.meta.env.VITE_API_URL;
  }
  const { hostname, protocol } = window.location;
  if (hostname === 'localhost' || hostname === '127.0.0.1') {
    return 'http://localhost:8000/api';
  }
  // Nếu truy cập bằng tên miền (ví dụ: yourdomain.com hoặc api.yourdomain.com)
  if (hostname.includes('.') && !/^[0-9.]+$/.test(hostname)) {
    const mainDomain = hostname.startsWith('www.') ? hostname.substring(4) : hostname;
    const apiDomain = mainDomain.startsWith('api.') ? mainDomain : `api.${mainDomain}`;
    return `${protocol}//${apiDomain}/api`;
  }
  // Nếu truy cập trực tiếp bằng IP Public của EC2 (ví dụ: 18.143.133.132)
  return `${protocol}//${hostname}:8000/api`;
};

const api = axios.create({
  baseURL: getBaseURL(),
  timeout: 10000,
  headers: {
    'Content-Type': 'application/json',
  },
});

// Interceptor to attach the Bearer token to every request
api.interceptors.request.use(
  (config) => {
    const token = localStorage.getItem('accessToken');
    if (token) {
      config.headers['Authorization'] = `Bearer ${token}`;
    }
    return config;
  },
  (error) => {
    return Promise.reject(error);
  }
);

export default api;
