import axios from 'axios';

const api = axios.create({
  baseURL: process.env.NEXT_PUBLIC_API_URL || 'http://localhost:5000/api',
});
const loginurl = String(process.env.NEXT_PUBLIC_LOGIN_URL || 'https://crm.itsoftlab360.com/login')

api.interceptors.request.use((config) => {
  const token = localStorage.getItem('token');

  if (token) {
    config.headers.Authorization = `Bearer ${token}`;
  }

  return config;
});

api.interceptors.response.use(
  (response) => response,
  (error) => {
    if (error.response?.status === 401) {
      localStorage.removeItem('token');
      if (error.response?.status === 401) {
      localStorage.removeItem('token');
      window.location.href = loginurl;
    }
    }

    return Promise.reject(error);
  }
);

export default api;