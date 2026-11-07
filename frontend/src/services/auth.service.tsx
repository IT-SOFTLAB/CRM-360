import api from './api';

export const authService = {

 login: async (credentials: any) => {
    try {
      const res = await api.post('/auth/login', credentials);
      if (res.data?.user) {
        localStorage.setItem('crm_user', JSON.stringify(res.data.user));
      }
      // Check for crm_accessToken or fallback to accessToken/token
      const token = res.data?.crm_accessToken || res.data?.accessToken || res.data?.token;
      if (token) {
        localStorage.setItem('crm_accessToken', token);
        localStorage.setItem('token', token); // Optional fallback
      }
      // Check for crm_refreshToken or fallback to refreshToken
      const refreshToken = res.data?.crm_refreshToken || res.data?.refreshToken;
      if (refreshToken) {
        localStorage.setItem('crm_refreshToken', refreshToken);
        localStorage.setItem('refreshToken', refreshToken); // Optional fallback
      }
      return res.data;
    } catch (err) {
      console.warn('API error during login', err);
      throw err;
    }
  },
  logout: async () => {
    try {
      const res = await api.post('/auth/logout', {
        refreshToken: localStorage.getItem('crm_refreshToken') || localStorage.getItem('refreshToken')
      });
      localStorage.removeItem('crm_user');
      localStorage.removeItem('crm_accessToken');
      localStorage.removeItem('token');
      localStorage.removeItem('crm_refreshToken');
      localStorage.removeItem('refreshToken');
      return res.data;
    } catch (err) {
      console.error('API error during logout', err);
      return null;
    }
  },

  register: async (userData: any) => {
    try {
      const res = await api.post('/auth/register', userData);
      return res.data;
    } catch (err) {
      console.warn('API error during registration', err);
      return null;
    }
  },

  

  changePassword: async (passwordData: any) => {
    try {
      const res = await api.post('/auth/change-password', passwordData);
      return res.data;
    } catch (err) {
      console.error('API error changing password', err);
      throw err;
    }
  },

  inviteUser: async (invitationData: any) => {
    try {
      const res = await api.post('/auth/invite', invitationData);
      return res.data;
    } catch (err) {
      console.error('API error inviting user', err);
      throw err;
    }
  },

  acceptInvitation: async (acceptData: any) => {
    try {
      const res = await api.post('/auth/accept-invitation', acceptData);
      return res.data;
    } catch (err) {
      console.error('API error accepting invitation', err);
      throw err;
    }
  },

forgotPassword: async (email: string) => {
  try {
    const res = await api.post("/auth/forgot-password", {
      email: email.trim().toLowerCase(),
    });

    return res.data;
  } catch (err: any) {
    const message =
      err.response?.data?.message ||
      "Unable to send OTP. Please try again.";

    throw new Error(message);
  }
},
  verifyOtp: async (email: string, otp: string) => {
    try {
      const res = await api.post("/auth/verify-otp", {
        email,
        otp,
      });
      return res.data;
    } catch (err) {
      console.error("API error verifying OTP", err);
      throw err;
    }
  },

  resetPassword: async (
    email: string,
    otp: string,
    newPassword: string
  ) => {
    try {
      const res = await api.post("/auth/reset-password", {
        email,
        otp,
        newPassword,
      });
      return res.data;
    } catch (err) {
      console.error("API error resetting password", err);
      throw err;
    }
  }
};
