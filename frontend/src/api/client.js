import axios from 'axios';
 
const api = axios.create({
  baseURL: process.env.NEXT_PUBLIC_API_URL || 'http://localhost:5000/api',
});
 
api.interceptors.request.use((config) => {
  const token = localStorage.getItem('crm_accessToken') || localStorage.getItem('token');

  if (token) {
    config.headers.Authorization = `Bearer ${token}`;
  }
 
  return config;
});
 
api.interceptors.response.use(
  (response) => response,
  (error) => {
    if (error.response?.status === 401) {
      localStorage.removeItem('crm_accessToken');
      localStorage.removeItem('crm_accessToken');
      localStorage.removeItem('token');
      localStorage.removeItem('crm_refreshToken');
      localStorage.removeItem('refreshToken');
      // window.location.href = 'https://www.itsoftlab360.com/login';
      localStorage.removeItem('crm_refreshToken');
      localStorage.removeItem('refreshToken');
      // window.location.href = 'https://www.itsoftlab360.com/login';
    }
 
    return Promise.reject(error);
  }

);
 
export default api;