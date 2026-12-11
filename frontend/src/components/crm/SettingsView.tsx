"use client";

import DeleteConfirmModal from './DeleteConfirmModal';
import CustomDropdown from './CustomDropdown';
import CurrencyDropdown from './CurrencyDropdown';
import { getCurrencySymbol } from '@/utils/currency';
import React, { useState, useEffect } from 'react';
import { Check, X, Trash2, Plus, Pencil, Eye, EyeOff, Loader2 } from 'lucide-react';
import { authService } from '@/services/auth.service';
import ThemeToggle from '@/components/crm/ThemeToggle';
import { outlookIntegrationService } from '@/services/outlookIntegration.service';
import { productService } from '@/services/product.service';
import { validatePassword, extractPasswordErrorMessage } from '@/utils/passwordValidator';
import { whatsappService } from '@/services/whatsapp.service';
interface SettingsViewProps {
  companyBranding: any;
  setCompanyBranding: (branding: any) => void;
  categories: string[];
  leadSources?: string[];
  settingsUsers: any[];
  user: any;
  onSaveBranding: (e: React.FormEvent) => void;
  onAddCategory: (name: string) => void;
  onDeleteCategory: (name: string) => void;
  onAddLeadSource?: (name: string) => Promise<void> | void;
  onDeleteLeadSource?: (name: string) => Promise<void> | void;
  onDeleteUser: (id: string) => void;
  onUpdateUser?: (id: string, name: string, email: string, role: string, status: string, adminId?: string, phone?: string) => Promise<void>;
  addToast: (type: 'success' | 'error' | 'info', msg: string) => void;
  onRefreshUsersList?: () => void;
  onLogout?: () => Promise<void> | void;
}

export default function SettingsView({
  companyBranding,
  setCompanyBranding,
  categories,
  leadSources = [],
  settingsUsers,
  user,
  onSaveBranding,
  onAddCategory,
  onDeleteCategory,
  onAddLeadSource,
  onDeleteLeadSource,
  onDeleteUser,
  onUpdateUser,
  addToast,
  onRefreshUsersList,
  onLogout
}: SettingsViewProps) {
  const [changePasswordForm, setChangePasswordForm] = useState({
    currentPassword: '',
    newPassword: '',
    confirmPassword: ''
  });
  const [changePasswordLoading, setChangePasswordLoading] = useState(false);
  const [showCurrentPassword, setShowCurrentPassword] = useState(false);
  const [showNewPassword, setShowNewPassword] = useState(false);
  const [showConfirmPassword, setShowConfirmPassword] = useState(false);
  const [showInvitePassword, setShowInvitePassword] = useState(false);
  const [showClientId, setShowClientId] = useState(false);
  const [showClientSecret, setShowClientSecret] = useState(false);
  const [showTenantId, setShowTenantId] = useState(false);
  const [showRedirectUri, setShowRedirectUri] = useState(false);
  const [productToDelete, setProductToDelete] = useState<any | null>(null);
const [products, setProducts] = useState<any[]>([]);
const [productName, setProductName] = useState('');
const [productPrice, setProductPrice] = useState('');
const [productCurrency, setProductCurrency] = useState('INR');
const [productLoading, setProductLoading] = useState(false);

const [editingProduct, setEditingProduct] = useState<any | null>(null);
const [brandingLoading, setBrandingLoading] = useState(false);
const [categoryLoading, setCategoryLoading] = useState(false);
  const [newLeadSourceName, setNewLeadSourceName] = useState('');
  const [leadSourceLoading, setLeadSourceLoading] = useState(false);
const [deleteUserLoading, setDeleteUserLoading] = useState(false);
const [deleteProductLoading, setDeleteProductLoading] = useState(false);

    const handleChangePasswordSubmit = async (e: React.FormEvent) => {
    e.preventDefault();

    // 1. Validate password rules (min 8 chars, uppercase, lowercase, number, special char, no spaces)
    const validation = validatePassword(changePasswordForm.newPassword);
    if (!validation.isValid) {
      addToast('error', validation.errors[0]); // or validation.errors.join(' • ')
      return;
    }

    // 2. Validate password match
    if (changePasswordForm.newPassword !== changePasswordForm.confirmPassword) {
      addToast('error', 'New passwords do not match');
      return;
    }

    setChangePasswordLoading(true);
    try {
      await authService.changePassword({
        currentPassword: changePasswordForm.currentPassword,
        newPassword: changePasswordForm.newPassword
      });
      addToast('success', 'Password updated successfully! Logging out...');
      setTimeout(async () => {
        if (onLogout) await onLogout();
      }, 1500);
    } catch (err: any) {
      const errorMsg = extractPasswordErrorMessage(err, 'Failed to change password');
      addToast('error', errorMsg);
    } finally {
      setChangePasswordLoading(false);
    }
  };
  const [newCategoryName, setNewCategoryName] = useState('');
 


  const [showInviteModal, setShowInviteModal] = useState(false);
    const [inviteForm, setInviteForm] = useState({
    name: '',
    email: '',
    phone: '',
    role: 'USER',
    password: '',
    adminId: ''
  });
  const [inviteLoading, setInviteLoading] = useState(false);
  const [inviteError, setInviteError] = useState('');
  const [editError, setEditError] = useState('');
  const [showEditModal, setShowEditModal] = useState(false);
   const [editForm, setEditForm] = useState({
    id: '',
    name: '',
    email: '',
    phone: '',
    role: 'USER',
    status: 'Active',
    adminId: ''
  });
  const [editLoading, setEditLoading] = useState(false);
const [showDeleteModal, setShowDeleteModal] = useState(false);

const [userToDelete, setUserToDelete] = useState<{
  id: string;
  name: string;
} | null>(null);
  React.useEffect(() => {
    setInviteError('');
  }, [inviteForm.email, inviteForm.name, inviteForm.password, inviteForm.adminId]);

  React.useEffect(() => {
    setEditError('');
  }, [editForm.email, editForm.name, editForm.adminId]);

  const handleEditSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!onUpdateUser) return;
    const normalizedEmail = editForm.email.toLowerCase().trim();
    const duplicate = settingsUsers.find(u => u.email.toLowerCase().trim() === normalizedEmail && u.id !== editForm.id);
    if (duplicate) {
      setEditError('User with this email already exists');
      return;
    }
    const normalizedName = editForm.name.toLowerCase().trim();
    const duplicateName = settingsUsers.find(u => u.name.toLowerCase().trim() === normalizedName && u.id !== editForm.id);
    if (duplicateName) {
      setEditError('User with this name already exists');
      return;
    }
    setEditLoading(true);
    try {
     await onUpdateUser(editForm.id, editForm.name, editForm.email, editForm.role, editForm.status, editForm.adminId, editForm.phone);
      setShowEditModal(false);
      if (onRefreshUsersList) onRefreshUsersList();
    } catch (err: any) {
      setEditError(err?.response?.data?.message || 'Failed to update user');
    } finally {
      setEditLoading(false);
    }
  };

  const handleBrandingSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setBrandingLoading(true);
    try {
      await onSaveBranding(e);
    } finally {
      setBrandingLoading(false);
    }
  };

  const handleAddCategorySubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (newCategoryName.trim()) {
      setCategoryLoading(true);
      try {
        await onAddCategory(newCategoryName.trim());
        setNewCategoryName('');
      } finally {
        setCategoryLoading(false);
      }
    }
  };

  const handleAddLeadSourceSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (newLeadSourceName.trim() && onAddLeadSource) {
      setLeadSourceLoading(true);
      try {
        await onAddLeadSource(newLeadSourceName.trim());
        setNewLeadSourceName('');
      } finally {
        setLeadSourceLoading(false);
      }
    }
  };

  const handleInviteSubmit = async (e: React.FormEvent) => {
    e.preventDefault();

    const normalizedEmail = inviteForm.email.toLowerCase().trim();
    const duplicate = settingsUsers.find(u => u.email.toLowerCase().trim() === normalizedEmail);
    if (duplicate) {
      setInviteError('User with this email already exists');
      return;
    }

    const normalizedName = inviteForm.name.toLowerCase().trim();
    const duplicateName = settingsUsers.find(u => u.name.toLowerCase().trim() === normalizedName);
    if (duplicateName) {
      setInviteError('User with this name already exists');
      return;
    }

    // Validate password rules before submit
    const validation = validatePassword(inviteForm.password);
    if (!validation.isValid) {
      setInviteError(validation.errors.join('. '));
      return;
    }

    setInviteLoading(true);
    try {
      await authService.inviteUser(inviteForm);
      addToast('success', `User ${inviteForm.name} created successfully!`);
      setShowInviteModal(false);
      setInviteForm({
        name: '',
        email: '',
        phone: '',
        role: 'USER',
        password: '',
        adminId: ''
      });
      if (onRefreshUsersList) onRefreshUsersList();
    } catch (err: any) {
      setInviteError(extractPasswordErrorMessage(err, 'Failed to create user'));
    } finally {
      setInviteLoading(false);
    }
  };



  const userRole = (user?.role || '').toUpperCase().replace(' ', '_');

const [outlookForm, setOutlookForm] = useState({
  clientId: '',
  clientSecret: '',
  tenantId: '',
  redirectUri: '',
});

const [outlookLoading, setOutlookLoading] = useState(false);
const [outlookSaving, setOutlookSaving] = useState(false);
const [outlookConfigured, setOutlookConfigured] = useState(false);
const [hasClientSecret, setHasClientSecret] = useState(false);
  const [waReminderPhone, setWaReminderPhone] = useState(user?.phone || '');
  const [waReminderEnabled, setWaReminderEnabled] = useState<boolean>(user?.whatsappDailyReminder ?? true);
  const [waReminderSaving, setWaReminderSaving] = useState(false);
  const [waReminderTesting, setWaReminderTesting] = useState(false);

  useEffect(() => {
    const loadMyWaSettings = async () => {
      try {
        const res = await whatsappService.getMyReminderSettings();
        if (res?.settings) {
          setWaReminderPhone(res.settings.phone || '');
          setWaReminderEnabled(res.settings.whatsappDailyReminder ?? true);
        }
      } catch {
        // Ignore silently if unavailable
      }
    };
    loadMyWaSettings();
  }, []);

  const handleSaveMyWaSettings = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      setWaReminderSaving(true);
      await whatsappService.updateMyReminderSettings({
        phone: waReminderPhone.trim(),
        whatsappDailyReminder: waReminderEnabled,
      });
      addToast('success', 'WhatsApp daily reminder settings saved');
      if (onRefreshUsersList) onRefreshUsersList();
    } catch (err: any) {
      addToast('error', err?.response?.data?.message || 'Failed to save WhatsApp settings');
    } finally {
      setWaReminderSaving(false);
    }
  };

  const handleSendTestReminder = async (scope: 'self' | 'all' = 'self') => {
    try {
      setWaReminderTesting(true);
      const res = await whatsappService.triggerDailyReminders({ scope, force: true });
      addToast('success', res?.message || 'Daily reminder triggered');
    } catch (err: any) {
      addToast('error', err?.response?.data?.message || 'Failed to send daily reminder');
    } finally {
      setWaReminderTesting(false);
    }
  };
const loadOutlookIntegration = async () => {
  if (userRole !== 'SUPER_ADMIN') return;

  try {
    setOutlookLoading(true);

    const response =
      await outlookIntegrationService.getIntegration();

    if (response?.integration) {
      const integration = response.integration;

      setOutlookForm({
        clientId: integration.clientId || '',
        clientSecret: '',
        tenantId: integration.tenantId || '',
        redirectUri: integration.redirectUri || '',
      });

      setOutlookConfigured(true);
      setHasClientSecret(
        integration.hasClientSecret || false
      );
    }
  } catch (error: any) {
    if (error?.response?.status !== 404) {
      console.error(
        'Failed to load Outlook integration:',
        error
      );
    }
  } finally {
    setOutlookLoading(false);
  }
};

React.useEffect(() => {
  loadOutlookIntegration();
}, [userRole]);

const handleSaveOutlookIntegration = async (
  e: React.FormEvent
) => {
  e.preventDefault();

  if (
    !outlookForm.clientId.trim() ||
    !outlookForm.tenantId.trim() ||
    !outlookForm.redirectUri.trim()
  ) {
    addToast(
      'error',
      'Client ID, Tenant ID and Redirect URI are required'
    );
    return;
  }

  // Client Secret is required only when creating
  if (
    !outlookConfigured &&
    !outlookForm.clientSecret.trim()
  ) {
    addToast(
      'error',
      'Client Secret is required'
    );
    return;
  }

  try {
    setOutlookSaving(true);

    await outlookIntegrationService.saveIntegration({
      clientId: outlookForm.clientId.trim(),
      clientSecret: outlookForm.clientSecret.trim(),
      tenantId: outlookForm.tenantId.trim(),
      redirectUri: outlookForm.redirectUri.trim(),
    });

    addToast(
      'success',
      'Outlook integration saved successfully'
    );

    setOutlookConfigured(true);
    setHasClientSecret(true);

    // Never keep the secret unnecessarily in frontend state
    setOutlookForm((prev) => ({
      ...prev,
      clientSecret: '',
    }));

  } catch (error: any) {
    addToast(
      'error',
      error?.response?.data?.message ||
        'Failed to save Outlook integration'
    );
  } finally {
    setOutlookSaving(false);
  }
};

const loadProducts = async () => {
  try {
    const response = await productService.getAllProducts();
    setProducts(response);
  } catch (error) {
    console.error("Failed to load products:", error);
    addToast("error", "Failed to load products");
  }
};

useEffect(() => {
  if (userRole === "SUPER_ADMIN") {
    loadProducts();
  }
}, [userRole]);


  return (
   <div className="grid grid-cols-1 lg:grid-cols-3 gap-6 text-xs text-txt-primary min-w-0">
      
      {/* Column 1: Config Branding & Categories */}
  <div className="space-y-6 min-w-0">
        
        {/* Branding Configuration */}
        {userRole === 'SUPER_ADMIN' && (
          <div className="bg-card border border-border-crm rounded-2xl p-5 space-y-4">
            <h4 className="font-bold text-xs uppercase tracking-wider text-txt-secondary">Company Branding</h4>
            <form onSubmit={handleBrandingSubmit} className="space-y-3">
              <div>
                <label className="block text-txt-secondary font-semibold mb-1">Company Name</label>
                <input
                  type="text"
                  className="w-full border border-border-crm bg-bg-main rounded-xl px-3 py-2 text-txt-primary focus:outline-none focus:border-blue-500"
                  value={companyBranding.name}
                  onChange={e => setCompanyBranding({ ...companyBranding, name: e.target.value })}
                />
              </div>
              <div>
                <label className="block text-txt-secondary font-semibold mb-1">Navbar Logo text</label>
                <input
                  type="text"
                  className="w-full border border-slate-650 bg-slate-300 rounded-xl px-3 py-2 text-slate-100 focus:outline-none"
                  value={companyBranding.logoText}
                  onChange={e => setCompanyBranding({ ...companyBranding, logoText: e.target.value })}
                />
              </div>
              <button
                type="submit"
                disabled={brandingLoading}
                className="w-full bg-blue-600 hover:bg-blue-700 disabled:opacity-50 disabled:cursor-not-allowed text-white rounded-xl py-2 font-semibold shadow cursor-pointer transition flex items-center justify-center gap-2"
              >
                {brandingLoading && <Loader2 className="w-4 h-4 animate-spin" />}
                {brandingLoading ? 'Saving Changes...' : 'Save Changes'}
              </button>
            </form>
          </div>
        )}

{/* Outlook / Microsoft Integration */}
{userRole === 'SUPER_ADMIN' && (
  <div className="bg-card border border-border-crm rounded-2xl p-5 space-y-4">

    <div>
      <h4 className="font-bold text-xs uppercase tracking-wider text-txt-secondary">
        Outlook / Microsoft Integration
      </h4>

      <p className="text-[11px] text-txt-secondary mt-1">
        Configure Microsoft credentials for your organization.
        Users will use this configuration when connecting
        their Outlook accounts.
      </p>
    </div>

    {outlookLoading ? (

      <p className="text-sm text-txt-secondary">
        Loading Outlook configuration...
      </p>

    ) : (

      <form
        onSubmit={handleSaveOutlookIntegration}
        className="space-y-3"
      >

        {/* Client ID */}
        <div>
          <label className="block text-txt-secondary font-semibold mb-1">
            Client ID
          </label>

          <div className="relative">
            <input
              type={showClientId ? "text" : "password"}
              value={outlookForm.clientId}
              onChange={(e) =>
                setOutlookForm({
                  ...outlookForm,
                  clientId: e.target.value,
                })
              }
              placeholder="Enter Microsoft Application (Client) ID"
              className="w-full border border-border-crm bg-bg-main rounded-xl pl-3 pr-10 py-2 text-txt-primary focus:outline-none focus:border-blue-500"
            />

            <button
              type="button"
              onClick={() => setShowClientId(!showClientId)}
              className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600 focus:outline-none cursor-pointer"
            >
              {showClientId ? (
                <Eye className="w-4 h-4" />
              ) : (
                <EyeOff className="w-4 h-4" />
              )}
            </button>
          </div>
        </div>

        {/* Client Secret */}
        <div>
          <label className="block text-txt-secondary font-semibold mb-1">
            Client Secret
            {hasClientSecret && (
              <span className="ml-2 text-green-600 text-[10px]">
                Secret already configured
              </span>
            )}
          </label>

          <div className="relative">
            <input
              type={
                showClientSecret
                  ? "text"
                  : "password"
              }
              value={outlookForm.clientSecret}
              onChange={(e) =>
                setOutlookForm({
                  ...outlookForm,
                  clientSecret: e.target.value,
                })
              }
              placeholder={
                hasClientSecret
                  ? "Enter a new secret to replace existing one"
                  : "Enter Client Secret"
              }
              className="w-full border border-border-crm bg-bg-main rounded-xl pl-3 pr-10 py-2 text-txt-primary focus:outline-none focus:border-blue-500"
            />

            <button
              type="button"
              onClick={() =>
                setShowClientSecret(!showClientSecret)
              }
              className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600 focus:outline-none cursor-pointer"
            >
              {showClientSecret ? (
                <Eye className="w-4 h-4" />
              ) : (
                <EyeOff className="w-4 h-4" />
              )}
            </button>
          </div>
        </div>

        {/* Tenant ID */}
        <div>
          <label className="block text-txt-secondary font-semibold mb-1">
            Tenant ID
          </label>

          <div className="relative">
            <input
              type={showTenantId ? "text" : "password"}
              value={outlookForm.tenantId}
              onChange={(e) =>
                setOutlookForm({
                  ...outlookForm,
                  tenantId: e.target.value,
                })
              }
              placeholder="Enter Microsoft Directory (Tenant) ID"
              className="w-full border border-border-crm bg-bg-main rounded-xl pl-3 pr-10 py-2 text-txt-primary focus:outline-none focus:border-blue-500"
            />

            <button
              type="button"
              onClick={() => setShowTenantId(!showTenantId)}
              className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600 focus:outline-none cursor-pointer"
            >
              {showTenantId ? (
                <Eye className="w-4 h-4" />
              ) : (
                <EyeOff className="w-4 h-4" />
              )}
            </button>
          </div>
        </div>

        {/* Redirect URI */}
        <div>
          <label className="block text-txt-secondary font-semibold mb-1">
            Redirect URI
          </label>

          <div className="relative">
            <input
              type={showRedirectUri ? "text" : "password"}
              value={outlookForm.redirectUri}
              onChange={(e) =>
                setOutlookForm({
                  ...outlookForm,
                  redirectUri: e.target.value,
                })
              }
              placeholder="https://your-backend.com/auth/callback"
              className="w-full border border-border-crm bg-bg-main rounded-xl pl-3 pr-10 py-2 text-txt-primary focus:outline-none focus:border-blue-500"
            />

            <button
              type="button"
              onClick={() => setShowRedirectUri(!showRedirectUri)}
              className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600 focus:outline-none cursor-pointer"
            >
              {showRedirectUri ? (
                <Eye className="w-4 h-4" />
              ) : (
                <EyeOff className="w-4 h-4" />
              )}
            </button>
          </div>
        </div>



        <button
          type="submit"
          disabled={outlookSaving}
          className="w-full bg-blue-600 hover:bg-blue-700 disabled:opacity-50 disabled:cursor-not-allowed text-white rounded-xl py-2 font-semibold shadow cursor-pointer transition flex items-center justify-center gap-2"
        >
          {outlookSaving && <Loader2 className="w-4 h-4 animate-spin" />}
          {outlookSaving
            ? 'Saving Outlook Configuration...'
            : outlookConfigured
              ? 'Update Outlook Configuration'
              : 'Save Outlook Configuration'}
        </button>

      </form>
    )}

  </div>
)}

{/* Product Master */}
{userRole === 'SUPER_ADMIN' && (
 <div className="w-full min-w-0 bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-700 rounded-2xl p-5 space-y-4 overflow-hidden">

    <div className="flex justify-between items-center">
      <div>
        <h4 className="font-bold text-xs uppercase tracking-wider text-slate-600">
          Product Master
        </h4>

        <p className="text-[11px] text-slate-500 mt-1">
          Manage products and their prices.
        </p>
      </div>

      {/* <button
        type="button"
        onClick={() => {
          setEditingProduct(null);
          setProductName('');
          setProductPrice('');
        }}
        className="bg-blue-600 hover:bg-blue-700 text-white rounded-xl px-3 py-1.5 text-[10px] font-semibold flex items-center gap-1"
      >
        <Plus className="w-3 h-3" />
        Add Product
      </button> */}
    </div>

    {/* Add / Edit Product */}
   {/* Add / Edit Product */}
<form
  onSubmit={async (e) => {
    e.preventDefault();

    if (!productName.trim()) {
      addToast("error", "Product name is required");
      return;
    }

const price = Number(productPrice);

if (
  productPrice.trim() === "" ||
  !Number.isFinite(price) ||
  price < 0
) {
  addToast("error", "Please enter a valid price");
  return;
}

    try {
      setProductLoading(true);

      if (editingProduct) {
        await productService.updateProduct(
          editingProduct.id,
          {
            name: productName.trim(),
            price,
            currency: productCurrency || 'INR',
          }
        );

        addToast("success", "Product updated successfully");
      } else {
        await productService.createProduct({
          name: productName.trim(),
          price,
          currency: productCurrency || 'INR',
        });

        addToast("success", "Product created successfully");
      }

      setProductName('');
      setProductPrice('');
      setProductCurrency('INR');
      setEditingProduct(null);

      await loadProducts();

    } catch (error: any) {
      addToast(
        "error",
        error?.response?.data?.message || "Failed to save product"
      );
    } finally {
      setProductLoading(false);
    }
  }}
  className="flex w-full min-w-0 items-center gap-2"
>
  {/* Product Name */}
  <input
    type="text"
    placeholder="Product name"
    value={productName}
    onChange={(e) => setProductName(e.target.value)}
    className="min-w-0 w-0 flex-1 border border-border-crm bg-bg-main rounded-xl px-3 py-2 text-xs text-txt-primary focus:outline-none focus:border-blue-500"
  />

{/* Currency + Price */}
<CurrencyDropdown
  value={productCurrency}
  onChange={setProductCurrency}
  size="sm"
  variant="compact"
  className="w-[92px] shrink-0"
/>
<input
  type="number"
  min="0"
  step="any"
  required
  placeholder="Price"
  value={productPrice}
  onChange={(e) => setProductPrice(e.target.value)}
  className="w-24 sm:w-28 md:w-32 shrink-0 border border-border-crm bg-bg-main rounded-xl px-3 py-2 text-xs text-txt-primary focus:outline-none focus:border-blue-500"
/>
  {/* Add / Update Button */}
  <button
    type="submit"
    disabled={productLoading}
    className="shrink-0 whitespace-nowrap bg-blue-600 hover:bg-blue-700 disabled:opacity-50 disabled:cursor-not-allowed text-white rounded-xl px-4 py-2 text-xs font-semibold shadow transition flex items-center justify-center gap-1.5"
  >
    {productLoading && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
    {productLoading
      ? "Saving..."
      : editingProduct
        ? "Update"
        : "Add"}
  </button>
</form>

    {/* Product List */}
    <div className="space-y-2 mt-4">
      {products.length === 0 ? (
        <p className="text-xs text-slate-500">
          No products found.
        </p>
      ) : (
        products.map((product) => (
          <div
            key={product.id}
            className="flex items-center justify-between border border-border-crm rounded-xl px-3 py-2"
          >
            <div>
              <p className="text-xs font-semibold text-txt-primary">
                {product.name}
              </p>

              <p className="text-[11px] text-slate-500">
                {getCurrencySymbol(product.currency)}{product.price}
              </p>
            </div>

            <div className="flex items-center gap-2">

              <span
                className={`text-[10px] font-semibold ${
                  product.status === "Active"
                    ? "text-emerald-600"
                    : "text-slate-500"
                }`}
              >
                {product.status}
              </span>

              <button
                type="button"
                onClick={() => {
                  setEditingProduct(product);
                  setProductName(product.name);
                  setProductPrice(String(product.price));
                  setProductCurrency(product.currency || 'INR');
                }}
                className="text-blue-500 hover:text-blue-700 p-1"
                title="Edit Product"
              >
                <Pencil className="w-3.5 h-3.5" />
              </button>

              <button
                type="button"
                onClick={async () => {
                  try {
                    const nextStatus =
                      product.status === "Active"
                        ? "Inactive"
                        : "Active";

                  await productService.changeProductStatus(
  product.id,
  nextStatus
);
                    addToast(
                      "success",
                      `Product ${nextStatus.toLowerCase()} successfully`
                    );

                    await loadProducts();
                  } catch (error: any) {
                    addToast(
                      "error",
                      error?.response?.data?.message ||
                        "Failed to change product status"
                    );
                  }
                }}
                className="text-amber-500 hover:text-amber-700 p-1"
                title="Change Status"
              >
                {product.status === "Active" ? (
                  <Eye className="w-3.5 h-3.5" />
                ) : ( 
                  <EyeOff className="w-3.5 h-3.5" />
                )}
              </button>

              <button
                type="button"
                onClick={() => setProductToDelete(product)}
                className="text-rose-500 hover:text-rose-700 p-1"
                title="Delete Product"
              >
                <Trash2 className="w-3.5 h-3.5" />
              </button>

            </div>
          </div>
        ))
      )}
    </div>

  </div>
)}


        {/* Project Categories */}
        {(userRole === 'SUPER_ADMIN' || userRole === 'ADMIN') && (
          <div className="bg-white-300 border border-slate-700/60 rounded-2xl p-5 space-y-4">
            <h4 className="font-bold text-xs uppercase tracking-wider text-slate-600">Project Categories</h4>
            <form onSubmit={handleAddCategorySubmit} className="flex gap-2">
              <input
                type="text" required placeholder="Add Healthcare..."
                className="flex-grow border border-border-crm bg-bg-main rounded-xl px-3 py-2 text-txt-primary focus:outline-none focus:border-blue-500"
                value={newCategoryName}
                onChange={e => setNewCategoryName(e.target.value)}
              />
              <button
                type="submit"
                disabled={categoryLoading}
                className="bg-blue-600 hover:bg-blue-700 disabled:opacity-50 disabled:cursor-not-allowed text-white rounded-xl px-3 py-2 font-semibold shadow cursor-pointer transition flex items-center gap-1.5"
              >
                {categoryLoading && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                Add
              </button>
            </form>
            <div className="flex flex-wrap gap-1 mt-3">
              {categories.map(cat => (
                <span
                  key={cat}
                  className="bg-white-500 border border-slate-600 text-black-200 rounded-xl px-2.5 py-1 flex items-center space-x-1"
                >
                  <span>{cat}</span>
                  <button type="button" onClick={() => onDeleteCategory(cat)} className="text-rose-500 hover:text-rose-700 cursor-pointer">
                    <X className="w-3 h-3" />
                  </button>
                </span>
              ))}
            </div>
          </div>
        )}

        {/* Lead Sources */}
        {(userRole === 'SUPER_ADMIN' || userRole === 'ADMIN') && (
          <div className="bg-white-300 border border-slate-700/60 rounded-2xl p-5 space-y-4">
            <h4 className="font-bold text-xs uppercase tracking-wider text-slate-600">Lead Sources</h4>
            <form onSubmit={handleAddLeadSourceSubmit} className="flex gap-2">
              <input
                type="text" required placeholder="Add LinkedIn, Trade Show..."
                className="flex-grow border border-border-crm bg-bg-main rounded-xl px-3 py-2 text-txt-primary focus:outline-none focus:border-blue-500"
                value={newLeadSourceName}
                onChange={e => setNewLeadSourceName(e.target.value)}
              />
              <button
                type="submit"
                disabled={leadSourceLoading}
                className="bg-blue-600 hover:bg-blue-700 disabled:opacity-50 disabled:cursor-not-allowed text-white rounded-xl px-3 py-2 font-semibold shadow cursor-pointer transition flex items-center gap-1.5"
              >
                {leadSourceLoading && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                Add
              </button>
            </form>
            <div className="flex flex-wrap gap-1 mt-3">
              {leadSources.map(src => (
                <span
                  key={src}
                  className="bg-white-500 border border-slate-600 text-black-200 rounded-xl px-2.5 py-1 flex items-center space-x-1"
                >
                  <span>{src}</span>
                  <button
                    type="button"
                    onClick={() => onDeleteLeadSource && onDeleteLeadSource(src)}
                    className="text-rose-500 hover:text-rose-700 cursor-pointer"
                  >
                    <X className="w-3 h-3" />
                  </button>
                </span>
              ))}
            </div>
          </div>
        )}

        {/* Appearance Theme */}
        {/* <div className="bg-card border border-border-crm rounded-2xl p-5 space-y-4">
          <h4 className="font-bold text-xs uppercase tracking-wider text-txt-secondary">Appearance Theme</h4>
          <p className="text-[11px] text-txt-secondary">
            Switch between Light and Dark mode options. Your preference will be saved.
          </p>
          <ThemeToggle />
        </div> */}


      </div>

      {/* Column 2: User management, Permissions Matrix & Change Password */}
     <div className="lg:col-span-2 space-y-6 min-w-0">
        {(userRole === 'SUPER_ADMIN' || userRole === 'ADMIN') && (
          <>
            {/* User management list */}
            <div className="bg-white-300 border border-slate-700/60 rounded-2xl p-5 space-y-4">
              <div className="flex justify-between items-center">
                <h4 className="font-bold text-xs uppercase tracking-wider text-slate-600">User Accounts Management</h4>
                <button
                  onClick={() => {
                    setInviteError('');
                    setShowInviteModal(true);
                  }}
                  className="bg-blue-600 hover:bg-blue-700 text-white rounded-xl px-3 py-1.5 text-[10px] font-semibold transition flex items-center space-x-1 cursor-pointer"
                >
                  <Plus className="w-3 h-3" />
                  <span>Invite New User</span>
                </button>
              </div>

              <div className="overflow-x-auto">
                <table className="w-full text-left">
                  <thead>
                    <tr className="border-b border-slate-700 text-[10px] text-slate-400 font-bold uppercase">
                      <th className="py-2 text-gray-600">User Name</th>
                      <th className="py-2 text-gray-600">Email</th>
                      <th className="py-2 text-gray-600">WhatsApp</th>
                      <th className="py-2 text-gray-600">Role Scope</th>
                      <th className="py-2 text-gray-600">Assigned Admin</th>
                      <th className="py-2 text-gray-600">Status</th>
                      {userRole === 'SUPER_ADMIN' && <th className="py-2 text-right text-gray-600">Action</th>}
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-border-crm">
                    {settingsUsers.map(usr => (
                      <tr key={usr.id} className="text-txt-primary">
                        <td className="py-2.5 font-bold">{usr.name}</td>
                        <td className="py-2.5 text-txt-secondary">{usr.email}</td>
                        <td className="py-2.5 text-txt-secondary">{usr.phone || <span className="text-slate-400 italic">Not set</span>}</td>
                        <td className="py-2.5 font-semibold text-blue-600 dark:text-blue-400">{usr.role}</td>
                        <td className="py-2.5 font-semibold text-slate-700 dark:text-slate-300">
                          {usr.admin?.name || <span className="text-slate-400 italic">None</span>}
                        </td>
                        <td className="py-2.5">
                          {userRole === 'SUPER_ADMIN' ? (
                            <div className="flex items-center space-x-2">
                             <button
      disabled={usr.id === user?.id}
      type="button"
      onClick={() => {
        const nextStatus =
          usr.status === 'Inactive' ? 'Active' : 'Inactive';

        if (onUpdateUser) {
          onUpdateUser(
            usr.id,
            usr.name,
            usr.email,
            usr.role,
            nextStatus
          );
        }
      }}
      className={`relative inline-flex h-6 w-11 shrink-0 items-center
        rounded-full cursor-pointer border-0
        transition-colors duration-200 ease-out
        focus:outline-none
        ${
          usr.status !== 'Inactive'
            ? 'bg-emerald-600'
            : 'bg-slate-400'
        }
        ${
          usr.id === user?.id
            ? 'opacity-50 cursor-not-allowed'
            : ''
        }`}
      title={
        usr.id === user?.id
          ? 'You cannot deactivate your own account'
          : `Click to ${
              usr.status === 'Inactive'
                ? 'Activate'
                : 'Deactivate'
            }`
      }
    >
      <span
        className={`pointer-events-none block h-5 w-5 rounded-full
          bg-white shadow-md
          transition-transform duration-200 ease-out
          ${
            usr.status !== 'Inactive'
              ? 'translate-x-5'
              : 'translate-x-1'
          }`}
      />
    </button>
                              <span className={`text-[10px] font-bold ${
                                usr.status !== 'Inactive' ? 'text-emerald-600 dark:text-emerald-400' : 'text-slate-500 dark:text-slate-400'
                              }`}>
                                {usr.status !== 'Inactive' ? 'Active' : 'Inactive'}
                              </span>
                            </div>
                          ) : (
                            <span className={`px-2 py-0.5 rounded text-[9px] font-bold ${
                              usr.status !== 'Inactive' 
                                ? 'bg-emerald-50 dark:bg-emerald-950/40 text-emerald-600 dark:text-emerald-400 border border-emerald-200 dark:border-emerald-500/20' 
                                : 'bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-400 border border-slate-200 dark:border-slate-700'
                            }`}>
                              {usr.status || 'Active'}
                            </span>
                          )}
                        </td>
                        {userRole === 'SUPER_ADMIN' && (
                          <td className="py-2.5 text-right">
                            {usr.role !== 'SUPER_ADMIN' && (
                              <button
                                type="button"
                                onClick={() => {
                                  setEditError('');
                                  setEditForm({
                                    id: usr.id,
                                    name: usr.name,
                                    email: usr.email,
                                    phone: usr.phone || '',
                                    role: usr.role,
                                    status: usr.status || 'Active',
                                    adminId: usr.adminId || ''
                                  });
                                  setShowEditModal(true);
                                }}
                                className="text-blue-500 hover:text-blue-700 cursor-pointer transition p-1 rounded-md inline-block mr-2"
                                title="Edit User"
                              >
                                <Pencil className="w-3.5 h-3.5" />
                              </button>
                            )}
                            {usr.role !== 'SUPER_ADMIN' && (
                              <button
                                type="button"
                               onClick={() => {
      setUserToDelete({
        id: usr.id,
        name: usr.name,
      });

      setShowDeleteModal(true);
    }}
                                className="text-rose-500 hover:text-rose-700 cursor-pointer transition p-1 rounded-md inline-block"
                                title="Delete User"
                              >
                                <Trash2 className="w-3.5 h-3.5" />
                              </button>
                            )}
                          </td>
                        )}
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>

            {/* Permissions Matrix */}
            <div className="bg-white-300 border border-slate-700/60 rounded-2xl p-5 space-y-4">
              <h4 className="font-bold text-xs uppercase tracking-wider text-slate-600">Role Permissions Access Matrix</h4>
              <div className="overflow-x-auto text-[10px]">
                <table className="w-full text-left border-collapse">
                  <thead>
                    <tr className="border-b border-slate-700 text-slate-600 font-bold uppercase">
                      <th className="py-2 text-gray-600">Permission Access Scope</th>
                      <th className="py-2 text-gray-600">Super Admin</th>
                      <th className="py-2 text-gray-600">Admin</th>
                      <th className="py-2 text-gray-600">Standard User</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-700/60 text-slate-800">
                    {[
                      { perm: 'Full System Control Panel Settings', sa: true, ad: false, us: false },
                      { perm: 'Create, Edit, Delete Pipelines/Stages', sa: true, ad: false, us: false },
                      { perm: 'Create and Manage User Accounts', sa: true, ad: true, us: false },
                      { perm: 'Access Assigned Opportunities Leads', sa: true, ad: true, us: true },
                      { perm: 'Retention Rewards Approval', sa: true, ad: false, us: false }
                    ].map((pm, i) => (
                      <tr key={i}>
                        <td className="py-2.5 font-semibold text-slate-700">{pm.perm}</td>
                        <td className="py-2.5">{pm.sa ? <Check className="w-4 h-4 text-emerald-400" /> : <X className="w-4 h-4 text-rose-500" />}</td>
                        <td className="py-2.5">{pm.ad ? <Check className="w-4 h-4 text-emerald-400" /> : <X className="w-4 h-4 text-rose-500" />}</td>
                        <td className="py-2.5">{pm.us ? <Check className="w-4 h-4 text-emerald-400" /> : <X className="w-4 h-4 text-rose-500" />}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          </>
        )}

        {/* WhatsApp Daily Activity Reminder (9:00 AM IST) */}
        <div className="bg-white-300 border border-slate-700/60 rounded-2xl p-5 space-y-4">
          <div className="flex items-start justify-between gap-2">
            <div>
              <h4 className="font-bold text-xs uppercase tracking-wider text-slate-700">
                WhatsApp Daily Activity Reminder (9:00 AM IST)
              </h4>
              <p className="text-[11px] text-slate-500 mt-1">
                Receive one daily WhatsApp summary at 9:00 AM IST listing all your CRM Calendar calls & meetings for the day.
              </p>
            </div>
          </div>

          <form onSubmit={handleSaveMyWaSettings} className="space-y-3">
            <div>
              <label className="block text-txt-secondary font-semibold mb-1">
                Your WhatsApp Number (with Country Code)
              </label>
              <input
                type="text"
                placeholder="e.g. 919876543210"
                className="w-full border border-border-crm bg-bg-main rounded-xl px-3 py-2 text-txt-primary focus:outline-none focus:border-blue-500"
                value={waReminderPhone}
                onChange={(e) => setWaReminderPhone(e.target.value)}
              />
            </div>

            <label className="flex items-center gap-2 cursor-pointer text-txt-primary font-semibold">
              <input
                type="checkbox"
                checked={waReminderEnabled}
                onChange={(e) => setWaReminderEnabled(e.target.checked)}
                className="rounded border-slate-300 text-blue-600"
              />
              <span>Enable 9:00 AM daily schedule reminder on WhatsApp</span>
            </label>

            <div className="flex flex-wrap gap-2 pt-1">
              <button
                type="submit"
                disabled={waReminderSaving}
                className="flex-1 bg-blue-600 hover:bg-blue-700 disabled:opacity-50 text-white rounded-xl py-2 px-3 font-semibold shadow cursor-pointer transition flex items-center justify-center gap-2"
              >
                {waReminderSaving && <Loader2 className="w-4 h-4 animate-spin" />}
                {waReminderSaving ? 'Saving...' : 'Save WhatsApp Number'}
              </button>

              <button
                type="button"
                disabled={waReminderTesting}
                onClick={() => handleSendTestReminder('self')}
                className="border border-emerald-500 text-emerald-700 hover:bg-emerald-50 disabled:opacity-50 rounded-xl py-2 px-3 font-semibold cursor-pointer transition flex items-center justify-center gap-1.5"
              >
                {waReminderTesting && <Loader2 className="w-4 h-4 animate-spin" />}
                Send My Schedule Now
              </button>

              {(userRole === 'SUPER_ADMIN' || userRole === 'ADMIN') && (
                <button
                  type="button"
                  disabled={waReminderTesting}
                  onClick={() => handleSendTestReminder('all')}
                  className="border border-blue-500 text-blue-700 hover:bg-blue-50 disabled:opacity-50 rounded-xl py-2 px-3 font-semibold cursor-pointer transition"
                >
                  Send All Users Now
                </button>
              )}
            </div>
          </form>
        </div>

        {/* Change Password */}
        <div className="bg-white-300 border border-slate-700/60 rounded-2xl p-5 space-y-4">
          <h4 className="font-bold text-xs uppercase tracking-wider text-slate-700">Change Password</h4>
          <form onSubmit={handleChangePasswordSubmit} className="space-y-3">
            <div>
              <label className="block text-txt-secondary font-semibold mb-1">Current Password</label>
              <div className="relative">
                <input
                  type={showCurrentPassword ? "text" : "password"} required
                  className="w-full border border-border-crm bg-bg-main rounded-xl pl-3 pr-10 py-2 text-txt-primary focus:outline-none focus:border-blue-500"
                  value={changePasswordForm.currentPassword}
                  onChange={e => setChangePasswordForm({ ...changePasswordForm, currentPassword: e.target.value })}
                />
                <button
                  type="button"
                  onClick={() => setShowCurrentPassword(!showCurrentPassword)}
                  className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-650 focus:outline-none cursor-pointer"
                >
                  {showCurrentPassword ?  <Eye className="w-4 h-4" />:<EyeOff className="w-4 h-4" />}
                </button>
              </div>
            </div>
            <div>
              <label className="block text-txt-secondary font-semibold mb-1">New Password</label>
              <div className="relative">
                <input
                  type={showNewPassword ? "text" : "password"} required
                  className="w-full border border-border-crm bg-bg-main rounded-xl pl-3 pr-10 py-2 text-txt-primary focus:outline-none focus:border-blue-500"
                  value={changePasswordForm.newPassword}
                  onChange={e => setChangePasswordForm({ ...changePasswordForm, newPassword: e.target.value })}
                />
                <button
                  type="button"
                  onClick={() => setShowNewPassword(!showNewPassword)}
                  className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-650 focus:outline-none cursor-pointer"
                >
                  {showNewPassword ?  <Eye className="w-4 h-4" />:<EyeOff className="w-4 h-4" />}
                </button>
              </div>
            </div>
            <div>
              <label className="block text-txt-secondary font-semibold mb-1">Confirm New Password</label>
              <div className="relative">
                <input
                  type={showConfirmPassword ? "text" : "password"} required
                  className="w-full border border-border-crm bg-bg-main rounded-xl pl-3 pr-10 py-2 text-txt-primary focus:outline-none focus:border-blue-500"
                  value={changePasswordForm.confirmPassword}
                  onChange={e => setChangePasswordForm({ ...changePasswordForm, confirmPassword: e.target.value })}
                />
                <button
                  type="button"
                  onClick={() => setShowConfirmPassword(!showConfirmPassword)}
                  className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-650 focus:outline-none cursor-pointer"
                >
                  {showConfirmPassword ?  <Eye className="w-4 h-4" />:<EyeOff className="w-4 h-4" />}
                </button>
              </div>
            </div>
            <button
              type="submit"
              disabled={changePasswordLoading}
              className="w-full bg-blue-600 hover:bg-blue-700 disabled:opacity-50 disabled:cursor-not-allowed text-white rounded-xl py-2 font-semibold shadow cursor-pointer transition flex items-center justify-center gap-2"
            >
              {changePasswordLoading && <Loader2 className="w-4 h-4 animate-spin" />}
              {changePasswordLoading ? 'Changing Password...' : 'Change Password'}
            </button>
          </form>
        </div>

      </div>

      {/* USER INVITATION MODAL */}
      {showInviteModal && (
        <div className="fixed inset-0 bg-black/60 backdrop-blur-sm flex items-center justify-center p-4 z-50">
          <div className="bg-card border border-border-crm rounded-2xl w-full max-w-md overflow-hidden shadow-2xl text-txt-primary">
            <div className="bg-bg-main px-6 py-4 border-b border-border-crm flex justify-between items-center">
              <h3 className="font-bold text-txt-primary text-sm">Create User Account</h3>
              <button onClick={() => setShowInviteModal(false)} className="text-txt-secondary hover:text-txt-primary cursor-pointer">
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleInviteSubmit} className="p-6 space-y-4">
              {inviteError && (
                <div className="bg-rose-500/10 border border-rose-500/20 text-rose-600 dark:text-rose-455 px-4 py-2.5 rounded-xl text-xs font-semibold mb-2 leading-relaxed transition-all">
                  ⚠️ {inviteError}
                </div>
              )}
              <div>
                <label className="block text-xs font-semibold text-txt-secondary mb-1">User Full Name</label>
                <input
                  type="text" required
                  className="w-full border border-border-crm rounded-xl px-4 py-2 text-sm text-txt-primary bg-bg-main focus:outline-none focus:border-blue-500"
                  placeholder="e.g. Rahul Sharma"
                  value={inviteForm.name}
                  onChange={e => setInviteForm({ ...inviteForm, name: e.target.value })}
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-txt-secondary mb-1">Email Address</label>
                <input
                  type="email" required
                  className="w-full border border-border-crm rounded-xl px-4 py-2 text-sm text-txt-primary bg-bg-main focus:outline-none focus:border-blue-500"
                  placeholder="e.g. rahul@company.com"
                  value={inviteForm.email}
                  onChange={e => setInviteForm({ ...inviteForm, email: e.target.value })}
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-txt-secondary mb-1">WhatsApp Number (Optional)</label>
                <input
                  type="text"
                  className="w-full border border-border-crm rounded-xl px-4 py-2 text-sm text-txt-primary bg-bg-main focus:outline-none focus:border-blue-500"
                  placeholder="e.g. 919876543210"
                  value={inviteForm.phone}
                  onChange={e => setInviteForm({ ...inviteForm, phone: e.target.value })}
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-txt-secondary mb-1">Create Password</label>
                <div className="relative">
                  <input
                    type={showInvitePassword ? "text" : "password"} required
                    className="w-full border border-border-crm rounded-xl pl-4 pr-10 py-2 text-sm text-txt-primary bg-bg-main focus:outline-none focus:border-blue-500"
                    placeholder="e.g. ••••••••"
                    value={inviteForm.password}
                    onChange={e => setInviteForm({ ...inviteForm, password: e.target.value })}
                  />
                  <button
                    type="button"
                    onClick={() => setShowInvitePassword(!showInvitePassword)}
                    className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-650 focus:outline-none cursor-pointer"
                  >
                    {showInvitePassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                  </button>
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold text-txt-secondary mb-1">Access Role Scope</label>
                <CustomDropdown
                  value={inviteForm.role}
                  onChange={newRole => {
                    setInviteForm({
                      ...inviteForm,
                      role: newRole,
                      adminId: newRole === 'ADMIN' ? '' : inviteForm.adminId
                    });
                  }}
                  options={[
                    ...(userRole === 'SUPER_ADMIN' ? [{ value: 'ADMIN', label: 'CRM Manager (Admin)' }] : []),
                    { value: 'USER', label: 'Sales Executive (User)' }
                  ]}
                  variant="card"
                  size="md"
                  className="w-full"
                />
              </div>

              {userRole === 'SUPER_ADMIN' && inviteForm.role === 'USER' && (
                <div>
                  <label className="block text-xs font-semibold text-txt-secondary mb-1">Assign Admin</label>
                  <CustomDropdown
                    value={inviteForm.adminId}
                    onChange={val => setInviteForm({ ...inviteForm, adminId: val })}
                    options={[
                      { value: '', label: 'None / Unassigned' },
                      ...settingsUsers
                        .filter(u => u.role === 'ADMIN')
                        .map(adm => ({ value: adm.id, label: `${adm.name} (${adm.email})` }))
                    ]}
                    variant="card"
                    size="md"
                    className="w-full"
                  />
                </div>
              )}

              <button
                type="submit"
                disabled={inviteLoading}
                className="w-full bg-blue-600 hover:bg-blue-700 disabled:opacity-50 disabled:cursor-not-allowed text-white rounded-xl py-2.5 text-xs font-semibold transition cursor-pointer flex items-center justify-center gap-2"
              >
                {inviteLoading && <Loader2 className="w-4 h-4 animate-spin" />}
                {inviteLoading ? 'Creating User Account...' : 'Create Account'}
              </button>
            </form>
          </div>
        </div>
      )}

      {/* USER EDIT MODAL */}
      {showEditModal && (
        <div className="fixed inset-0 bg-black/60 backdrop-blur-sm flex items-center justify-center p-4 z-50">
          <div className="bg-card border border-border-crm rounded-2xl w-full max-w-md overflow-hidden shadow-2xl text-txt-primary">
            <div className="bg-bg-main px-6 py-4 border-b border-border-crm flex justify-between items-center">
              <h3 className="font-bold text-txt-primary text-sm">Edit User Account</h3>
              <button type="button" onClick={() => setShowEditModal(false)} className="text-txt-secondary hover:text-txt-primary cursor-pointer">
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleEditSubmit} className="p-6 space-y-4">
              {editError && (
                <div className="bg-rose-500/10 border border-rose-500/20 text-rose-600 dark:text-rose-455 px-4 py-2.5 rounded-xl text-xs font-semibold mb-2 leading-relaxed transition-all">
                  ⚠️ {editError}
                </div>
              )}
              <div>
                <label className="block text-xs font-semibold text-txt-secondary mb-1">User Full Name</label>
                <input
                  type="text" required
                  className="w-full border border-border-crm rounded-xl px-4 py-2 text-sm text-txt-primary bg-bg-main focus:outline-none focus:border-blue-500"
                  placeholder="e.g. Rahul Sharma"
                  value={editForm.name}
                  onChange={e => setEditForm({ ...editForm, name: e.target.value })}
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-txt-secondary mb-1">Email Address</label>
                <input
                  type="email" required
                  className="w-full border border-border-crm rounded-xl px-4 py-2 text-sm text-txt-primary bg-bg-main focus:outline-none focus:border-blue-500"
                  placeholder="e.g. rahul@company.com"
                  value={editForm.email}
                  onChange={e => setEditForm({ ...editForm, email: e.target.value })}
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-txt-secondary mb-1">WhatsApp Number</label>
                <input
                  type="text"
                  className="w-full border border-border-crm rounded-xl px-4 py-2 text-sm text-txt-primary bg-bg-main focus:outline-none focus:border-blue-500"
                  placeholder="e.g. 919876543210"
                  value={editForm.phone}
                  onChange={e => setEditForm({ ...editForm, phone: e.target.value })}
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-txt-secondary mb-1">Access Role Scope</label>
                <CustomDropdown
                  value={editForm.role}
                  onChange={newRole => {
                    setEditForm({
                      ...editForm,
                      role: newRole,
                      adminId: newRole === 'ADMIN' ? '' : editForm.adminId
                    });
                  }}
                  options={[
                    ...(editForm.role === 'SUPER_ADMIN' ? [{ value: 'SUPER_ADMIN', label: 'Super Admin' }] : []),
                    { value: 'ADMIN', label: 'CRM Manager (Admin)' },
                    { value: 'USER', label: 'Sales Executive (User)' }
                  ]}
                  disabled={editForm.id === user?.id}
                  variant="card"
                  size="md"
                  className="w-full"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-txt-secondary mb-1">Account Status</label>
                <CustomDropdown
                  value={editForm.status}
                  onChange={val => setEditForm({ ...editForm, status: val })}
                  options={[
                    { value: 'Active', label: 'Active' },
                    { value: 'Inactive', label: 'Inactive (Deactivated)' }
                  ]}
                  disabled={editForm.id === user?.id}
                  variant="card"
                  size="md"
                  className="w-full"
                />
              </div>

              {userRole === 'SUPER_ADMIN' && editForm.role === 'USER' && (
                <div>
                  <label className="block text-xs font-semibold text-txt-secondary mb-1">Assigned Admin</label>
                  <CustomDropdown
                    value={editForm.adminId}
                    onChange={val => setEditForm({ ...editForm, adminId: val })}
                    options={[
                      { value: '', label: 'None / Unassigned' },
                      ...settingsUsers
                        .filter(u => u.role === 'ADMIN' && u.id !== editForm.id)
                        .map(adm => ({ value: adm.id, label: `${adm.name} (${adm.email})` }))
                    ]}
                    variant="card"
                    size="md"
                    className="w-full"
                  />
                </div>
              )}

              <button
                type="submit"
                disabled={editLoading}
                className="w-full bg-blue-600 hover:bg-blue-700 disabled:opacity-50 disabled:cursor-not-allowed text-white rounded-xl py-2.5 text-xs font-semibold transition cursor-pointer flex items-center justify-center gap-2"
              >
                {editLoading && <Loader2 className="w-4 h-4 animate-spin" />}
                {editLoading ? 'Saving Changes...' : 'Save Changes'}
              </button>
            </form>
          </div>
        </div>
      )}

    
      {/* DELETE PRODUCT CONFIRMATION MODAL */}
      <DeleteConfirmModal
        isOpen={!!productToDelete}
        onClose={() => setProductToDelete(null)}
        title="Delete product?"
        itemName={productToDelete?.name}
        loading={deleteProductLoading}
        onConfirm={async () => {
          if (!productToDelete) return;
          setDeleteProductLoading(true);
          try {
            await productService.deleteProduct(productToDelete.id);
            addToast("success", "Product deleted successfully");
            setProductToDelete(null);
            await loadProducts();
          } catch {
            addToast("error", "Failed to delete product");
          } finally {
            setDeleteProductLoading(false);
          }
        }}
      />
{/* DELETE USER CONFIRMATION MODAL */}
{showDeleteModal && userToDelete && (
  <div className="fixed inset-0 bg-black/60 backdrop-blur-sm flex items-center justify-center p-4 z-[60]">
    
    <div className="bg-card border border-border-crm rounded-2xl w-full max-w-sm p-6 shadow-2xl text-txt-primary">

      {/* Close Button */}
      <button
        type="button"
        onClick={() => {
          setShowDeleteModal(false);
          setUserToDelete(null);
        }}
        className="absolute top-4 right-4 text-txt-secondary hover:text-txt-primary cursor-pointer"
      >
        <X className="w-5 h-5" />
      </button>

      {/* Delete Icon */}
      <div className="flex h-12 w-12 items-center justify-center rounded-full bg-red-500/10 mb-4">
        <Trash2 className="w-6 h-6 text-red-500" />
      </div>

      {/* Content */}
      <h3 className="text-lg font-bold text-txt-primary">
        Delete user?
      </h3>

      <p className="text-sm text-txt-secondary mt-2 leading-relaxed">
        Are you sure you want to delete{' '}
        <span className="font-semibold text-txt-primary">
          {userToDelete.name}
        </span>
        ?
      </p>

      <p className="text-xs text-txt-secondary mt-1">
        This action cannot be undone.
      </p>

      {/* Buttons */}
      <div className="flex justify-end gap-3 mt-6">

        <button
          type="button"
          onClick={() => {
            setShowDeleteModal(false);
            setUserToDelete(null);
          }}
          className="px-5 py-2.5 rounded-xl border border-border-crm text-sm font-medium text-txt-secondary hover:bg-bg-main transition cursor-pointer"
        >
          Cancel
        </button>

        <button
          type="button"
          disabled={deleteUserLoading}
          onClick={async () => {
            setDeleteUserLoading(true);
            try {
              await onDeleteUser(userToDelete.id);
              setShowDeleteModal(false);
              setUserToDelete(null);
            } finally {
              setDeleteUserLoading(false);
            }
          }}
          className="px-5 py-2.5 rounded-xl bg-red-600 hover:bg-red-700 disabled:opacity-50 disabled:cursor-not-allowed text-white text-sm font-semibold transition cursor-pointer flex items-center gap-2 shadow-md"
        >
          {deleteUserLoading ? <Loader2 className="w-4 h-4 animate-spin" /> : <Trash2 className="w-4 h-4 text-white" />}
          {deleteUserLoading ? 'Deleting...' : 'Delete'}
        </button>

      </div>
    </div>
  </div>
)}
    </div>
  );
}
