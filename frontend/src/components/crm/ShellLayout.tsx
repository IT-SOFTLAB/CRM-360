"use client";

import React, { useState, useEffect } from 'react';
import Link from 'next/link';
import { usePathname, useRouter, useParams } from "next/navigation";
import "@/app/globals.css";
import {
  Briefcase,
  ChevronDown,
  ChevronRight,
  Plus,
  Search,
  Filter,
  X,
  Moon,
  Sun,
  LogOut,
  Check,
  AlertCircle,
  Info,
  BarChart3,
  User,
  Users,
  ClipboardList,
  Building2,
  Calendar as CalendarIcon,
  Mail,
  FileText,
  TrendingUp,
  Settings as SettingsIcon,
  Upload,
  Menu,
  MessageSquare,
  Trash2,
  CheckCheck,
  Download,
  Clock,
  Loader2
} from 'lucide-react';
import { useCRM } from '@/context/CRMContext';
import { useNotifications } from '@/hooks/useNotifications';
import api from '@/services/api';
import ThemeToggle from '@/components/crm/ThemeToggle';
import CustomDropdown from '@/components/crm/CustomDropdown';



export default function ShellLayout({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();
  const router = useRouter();
  const crm = useCRM();
  const params = useParams();

const organizationId =
  (params.organizationId as string) ||
  crm.user?.organizationId ||
  "orgA";
  const notificationsCtx = useNotifications();
  const {
    notifications,
    unreadCount,
    markAsRead,
    markAllAsRead,
    deleteNotification
  } = notificationsCtx;

  const [showProfileMenu, setShowProfileMenu] = useState(false);
  const [showMobileMenu, setShowMobileMenu] = useState(false);
  const [showNotifications, setShowNotifications] = useState(false);
  const [showImportModal, setShowImportModal] = useState(false);
  const [sidebarCollapsed, setSidebarCollapsed] = useState(false);
  const [isUploading, setIsUploading] = useState(false);
  const fileInputRef = React.useRef<HTMLInputElement>(null);

  const desktopNotificationsRef = React.useRef<HTMLDivElement>(null);
  const mobileNotificationsRef = React.useRef<HTMLDivElement>(null);

  useEffect(() => {
    const handleClickOutside = (event: MouseEvent) => {
      if (!showNotifications) return;
      const target = event.target as Node;
      const isInsideDesktop = desktopNotificationsRef.current?.contains(target);
      const isInsideMobile = mobileNotificationsRef.current?.contains(target);

      if (!isInsideDesktop && !isInsideMobile) {
        setShowNotifications(false);
      }
    };

    document.addEventListener('mousedown', handleClickOutside);
    return () => {
      document.removeEventListener('mousedown', handleClickOutside);
    };
  }, [showNotifications]);

  const [navTeams, setNavTeams] = useState<any[]>([]);
  const [showTeamsDropdown, setShowTeamsDropdown] = useState(false);

  const salespersonsList = (crm.settingsUsers || []).filter((u: any) => {
    const roleStr = (u.role || '').toLowerCase();
    const nameStr = (u.name || '').toLowerCase();
    const emailStr = (u.email || '').toLowerCase();
    return !roleStr.includes('super') && !nameStr.includes('superadmin') && !emailStr.includes('superadmin');
  });

  useEffect(() => {
    if (crm.user) {
      api.get('/salesteam')
        .then(res => setNavTeams(res.data || []))
        .catch(err => console.warn('Failed loading nav teams', err));
    }
  }, [crm.user]);

  const handleTermsAccept = () => {
    setShowImportModal(false);
    if (fileInputRef.current) {
      fileInputRef.current.click();
    }
  };

  const handleFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = e.target.files;
    if (!files || files.length === 0) return;

    const file = files[0];
    const isCsv = file.type === 'text/csv' || file.name.endsWith('.csv');
    const isExcel = 
      file.type === 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' || 
      file.type === 'application/vnd.ms-excel' || 
      file.name.endsWith('.xlsx') || 
      file.name.endsWith('.xls');

    if (!isCsv && !isExcel) {
      crm.addToast("error", "Invalid file format. Please upload a .csv, .xlsx or .xls file.");
      return;
    }

    const formData = new FormData();
    formData.append('file', file);

    setIsUploading(true);
    crm.addToast('info', 'Uploading CSV leads...');

    try {
      const response = await api.post('/leads/import', formData, {
        headers: {
          'Content-Type': 'multipart/form-data',
        },
      });

      const data = response.data;

      if (data.success) {
        const importedCount = data.summary?.imported ?? data.leadsCount ?? data.leads?.length ?? 0;
        const duplicateCount = data.summary?.duplicatesSkipped ?? 0;

        let toastMessage = data.message;
        if (!toastMessage || toastMessage === 'Lead import completed successfully') {
          toastMessage = `${importedCount} ${importedCount === 1 ? 'lead' : 'leads'} successfully uploaded`;
          if (duplicateCount > 0) {
            toastMessage += ` and ${duplicateCount} ${duplicateCount === 1 ? 'lead is' : 'leads are'} duplicate`;
          }
        }

        crm.addToast(importedCount > 0 ? 'success' : 'info', toastMessage);
        await crm.loadCRMData();
      } else {
        crm.addToast('error', data.message || 'Failed to import CSV leads.');
      }
    } catch (error: any) {
      console.error(error);
      const serverMessage = error.response?.data?.message || error.response?.data?.error;
      const errorMessage = serverMessage || 'Error uploading file. Server may be offline.';
      crm.addToast('error', errorMessage);
    } finally {
      setIsUploading(false);
      if (fileInputRef.current) {
        fileInputRef.current.value = '';
      }
    }
  };

  const handleDownloadSample = () => {
    const headers = [
      'contactName',
      'category',
      'serviceType',
      'company',
      'email',
      'phone',
      'linkedinId',
      'source'
    ];

    const sampleRow = [
      'John Doe',
      'Healthcare',
      'Service Based',
      'Apex Ltd',
      'john@apex.com',
      '9876543210',
      'linkedin.com/in/johndoe',
      'Website'
    ];

    const csvContent = '\uFEFF' + [
      headers.join(','),
      sampleRow.map(val => {
        const str = String(val).replace(/"/g, '""');
        return str.includes(',') || str.includes('\n') || str.includes('"') ? `"${str}"` : str;
      }).join(',')
    ].join('\n');

    const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.setAttribute('download', 'leads_import_template.csv');
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    crm.addToast('success', 'Sample template downloaded!');
  };

  // If path is login, don't show shell
  if (pathname === '/login') {
    return <>{children}</>;
  }


const currentTab =
  pathname === "/"
    ? "dashboard"
    : pathname.split("/").filter(Boolean).pop() || "dashboard";

const basePath = `/org/${organizationId}`;

const tabs = [
  {
    id: "dashboard",
    label: "Dashboard",
    icon: BarChart3,
    href: `${basePath}/dashboard`,
    roles: ["SUPER_ADMIN", "ADMIN", "USER"],
  },
  {
    id: "leads",
    label: "Leads",
    icon: User,
    href: `${basePath}/leads`,
    roles: ["ADMIN", "USER"],
  },
  {
    id: "opportunities",
    label: "Pipeline",
    icon: ClipboardList,
    href: `${basePath}/opportunities`,
    roles: ["ADMIN", "USER"],
  },
  {
    id: "salesteam",
    label: "Teams",
    icon: Users,
    href: `${basePath}/salesteam`,
    roles: ["SUPER_ADMIN", "ADMIN"],
  },
  {
    id: "activities",
    label: "Activities",
    icon: CalendarIcon,
    href: `${basePath}/activities`,
    roles: ["ADMIN", "USER"],
  },
  {
    id: "emails",
    label: "Emails",
    icon: Mail,
    href: `${basePath}/emails`,
    roles: ["ADMIN", "USER"],
  },
  {
    id: "quotations",
    label: "Quotations",
    icon: FileText,
    href: `${basePath}/quotations`,
    roles: ["ADMIN", "USER"],
  },
  {
    id: "customers",
    label: "Clients",
    icon: Building2,
    href: `${basePath}/customers`,
    roles: ["ADMIN", "USER"],
  },
  {
    id: "referrals",
    label: "Retention",
    icon: TrendingUp,
    href: `${basePath}/referrals`,
    roles: ["ADMIN", "USER"],
  },
  {
    id: "settings",
    label: "Settings",
    icon: SettingsIcon,
    href: `${basePath}/settings`,
    roles: ["SUPER_ADMIN", "ADMIN", "USER"],
  },
];
  const activeTab = tabs.find(t => t.id === currentTab);
  const displayName = activeTab ? activeTab.label : currentTab;

    const handleLogoutClick = async () => {
    setShowProfileMenu(false);
    await crm.handleLogout();
    router.push("/login")
    // window.location.href = 'https://www.itsoftlab360.com/login';
  };

  const userRole = (crm.user?.role || '').trim().toUpperCase().replace(/[\s_]+/g, '_');

  const hasActiveFilters = 
    crm.activeFilters.myPipeline || 
    crm.activeFilters.unassigned || 
    crm.activeFilters.open || 
    crm.activeFilters.won || 
    crm.activeFilters.lost || 
    crm.activeFilters.category || 
    crm.activeFilters.serviceType || 
    crm.activeFilters.salesperson || 
    crm.activeFilters.team || 
    crm.activeFilters.city || 
    crm.activeFilters.country || 
    crm.activeFilters.campaign || 
    crm.activeFilters.source || 
    crm.activeFilters.createdDate || 
    crm.activeFilters.createdTimeFrom || 
    crm.activeFilters.createdTimeTo || 
    crm.activeFilters.expectedClosingStart || 
    crm.activeFilters.expectedClosingEnd || 
    crm.activeFilters.closedDateStart || 
    crm.activeFilters.closedDateEnd;

  return (
    <div className="flex min-h-screen bg-bg-main transition-colors duration-300">
    
      <div className="fixed bottom-4 right-4 z-50 flex flex-col gap-2">
        {crm.toasts.map(t => (
          <div
            key={t.id}
            className={`flex items-center gap-3 px-4 py-3 rounded-xl shadow-lg border text-sm text-white ${
              t.type === 'success' ? 'bg-success border-emerald-500' :
              t.type === 'error' ? 'bg-danger border-rose-500' : 'bg-primary border-blue-500'
            }`}
          >
            {t.type === 'success' && <Check className="w-4 h-4" />}
            {t.type === 'error' && <AlertCircle className="w-4 h-4" />}
            {t.type === 'info' && <Info className="w-4 h-4" />}
            <span>{t.message}</span>
          </div>
        ))}
      </div>

      {/* 1. Sidebar for Desktop (md and above) */}
      <aside className={`hidden md:flex flex-col bg-card border-r border-border-crm h-screen sticky top-0 shrink-0 transition-all duration-300 ${sidebarCollapsed ? 'w-16' : 'w-60'}`}>
        {/* Sidebar Header - Logo & Branding + Collapse Toggle */}
        <div className={`h-14 border-b border-border-crm flex items-center px-3 justify-between ${sidebarCollapsed ? 'justify-center' : 'px-4'}`}>
          {!sidebarCollapsed && (
            <div className="flex items-center space-x-3 truncate">
              <div className="bg-primary p-2 rounded-xl text-white">
                <Briefcase className="w-5 h-5" />
              </div>
              <span className="font-bold text-base tracking-tight select-none text-txt-primary truncate">
                {crm.companyBranding.logoText}
              </span>
            </div>
          )}
          <button
            onClick={() => setSidebarCollapsed(!sidebarCollapsed)}
            className="p-1.5 rounded-xl hover:bg-slate-100 dark:hover:bg-slate-800 text-txt-secondary hover:text-txt-primary transition cursor-pointer"
            title={sidebarCollapsed ? "Expand Sidebar" : "Collapse Sidebar"}
          >
            <Menu className="w-5 h-5" />
          </button>
        </div>

        {/* Sidebar Navigation Links (Scrollable) */}
        <nav className="flex-1 overflow-y-auto p-3 space-y-1">
          {tabs.map(tab => {
            const Icon = tab.icon;
            if (tab.roles && !tab.roles.includes(userRole)) return null;

            return (
              <Link
                key={tab.id}
                href={tab.href}
                className={`flex items-center rounded-xl text-xs font-semibold transition ${
                  sidebarCollapsed ? 'justify-center p-2.5' : 'space-x-2 px-3 py-2'
                } ${
                  currentTab === tab.id
                    ? 'bg-primary text-white font-bold'
                    : 'text-txt-secondary hover:bg-slate-100 dark:hover:bg-slate-800 hover:text-txt-primary'
                }`}
                title={sidebarCollapsed ? tab.label : undefined}
              >
                <Icon className="w-4 h-4 shrink-0" />
                {!sidebarCollapsed && <span className="truncate">{tab.label}</span>}
              </Link>
            );
          })}
        </nav>

        {/* Sidebar Footer - User Profile Info / Logout */}
        <div className="border-t border-border-crm p-3 bg-slate-50/50 dark:bg-slate-900/10">
          {sidebarCollapsed ? (
            <button
              onClick={handleLogoutClick}
              className="w-full py-2.5 flex items-center justify-center hover:bg-slate-100 dark:hover:bg-slate-800 text-rose-500 hover:text-rose-600 rounded-xl transition cursor-pointer"
              title="Sign Out"
            >
              <LogOut className="w-4 h-4" />
            </button>
          ) : (
            <div className="flex items-center justify-between gap-2 p-1.5 rounded-xl bg-card border border-border-crm/30 shadow-xs">
              <div className="w-8 h-8 rounded-full bg-bg-main text-txt-primary border border-border-crm flex items-center justify-center font-bold uppercase text-xs shrink-0">
                {crm.user?.name ? crm.user.name.substr(0, 2) : 'US'}
              </div>
              <div className="flex-1 min-w-0 text-left text-[10px]">
                <p className="font-bold text-txt-primary truncate">{crm.user?.name || 'Guest'}</p>
                <p className="text-txt-secondary truncate">{crm.user?.role || ''}</p>
              </div>
              <button
                onClick={handleLogoutClick}
                className="p-1.5 hover:bg-slate-100 dark:hover:bg-slate-800 text-rose-500 hover:text-rose-600 rounded-lg transition cursor-pointer shrink-0"
                title="Sign Out"
              >
                <LogOut className="w-4 h-4" />
              </button>
            </div>
          )}
        </div>
      </aside>

      {/* 2. Main content container (holds Top Bar and page content) */}
      <div className="flex-1 flex flex-col min-w-0 min-h-screen overflow-x-hidden">
        
        {/* Main Sticky Header (Combined controls, breadcrumbs & notifications) */}
        <header className="bg-card border-b border-border-crm shadow-sm sticky top-0 z-40 shrink-0 min-h-[58px] md:min-h-[64px] flex items-center">
          <div className="max-w-7xl mx-auto px-4 py-2.5 md:py-3 flex flex-col md:flex-row md:items-center justify-between gap-3 w-full">
            
            {/* Breadcrumbs, Mobile Toggle & Primary Actions */}
            <div className="flex items-center justify-between w-full md:w-auto gap-3">
              <div className="flex items-center space-x-3 flex-wrap gap-y-2">
                {/* Mobile menu trigger */}
                <button
                  onClick={() => setShowMobileMenu(true)}
                  className="md:hidden p-2 rounded-xl text-txt-secondary hover:bg-slate-100 dark:hover:bg-slate-800 hover:text-txt-primary transition cursor-pointer shrink-0"
                  title="Open Menu"
                >
                  <Menu className="w-5 h-5" />
                </button>
                
                <div className="text-sm font-semibold tracking-tight flex items-center space-x-1">
                  <span className="text-txt-secondary select-none">CRM</span>
                  <ChevronRight className="w-3.5 h-3.5 text-slate-400" />
                  <span className="capitalize text-txt-primary">{displayName}</span>
                </div>

                {/* Action CTAs depending on active route */}
                <div className="flex items-center space-x-2">
                  {currentTab === 'leads' && (
                    <>
                      <button
                        onClick={() => crm.setShowLeadCreateModal(true)}
                        className="bg-primary hover:bg-primary-hover text-white text-xs font-semibold px-3 py-1.5 rounded-xl flex items-center space-x-1 shadow transition cursor-pointer"
                      >
                        <Plus className="w-3.5 h-3.5" />
                        <span>Create Lead</span>
                      </button>
                      <button
                        onClick={() => setShowImportModal(true)}
                        disabled={isUploading}
                        className="bg-primary hover:bg-primary-hover text-white text-xs font-semibold px-3 py-1.5 rounded-xl flex items-center space-x-1 shadow transition cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed"
                      >
                        {isUploading ? (
                          <Loader2 className="w-3.5 h-3.5 animate-spin" />
                        ) : (
                          <Download className="w-3.5 h-3.5" />
                        )}
                        <span>{isUploading ? 'Uploading...' : 'Import CSV'}</span>
                      </button>
                      <input
                        type="file"
                        ref={fileInputRef}
                        onChange={handleFileChange}
                        accept=".csv, .xlsx, .xls"
                        className="hidden"
                      />
                    </>
                  )}
                  
                  {currentTab === 'opportunities' && (
                    <button
                      onClick={() => crm.setShowStageModal(true)}
                      className="bg-primary hover:bg-primary-hover text-white text-xs font-semibold px-3 py-1.5 rounded-xl flex items-center space-x-1 shadow transition cursor-pointer"
                    >
                      <Plus className="w-3.5 h-3.5" />
                      <span>Add Stage</span>
                    </button>
                  )}
                  {currentTab === 'activities' && (
                    <button
                      onClick={() => crm.setShowActivityModal(true)}
                      className="bg-primary hover:bg-primary-hover text-white text-xs font-semibold px-3 py-1.5 rounded-xl flex items-center space-x-1 shadow transition cursor-pointer"
                    >
                      <Plus className="w-3.5 h-3.5" />
                      <span>Schedule Activity</span>
                    </button>
                  )}
               
                  {currentTab === 'referrals' && (
                    <button
                      onClick={() => crm.setShowReferralModal(true)}
                      className="bg-primary hover:bg-primary-hover text-white text-xs font-semibold px-3 py-1.5 rounded-xl flex items-center space-x-1 shadow transition cursor-pointer"
                    >
                      <Plus className="w-3.5 h-3.5" />
                      <span>Submit Retention</span>
                    </button>
                  )}
                </div>
              </div>

              {/* Mobile controls: Theme Toggle + Shifted Notification */}
              <div className="flex items-center gap-2 md:hidden">
                <ThemeToggle variant="icon" />
                <button
                  onClick={handleLogoutClick}
                  className="p-2 rounded-xl text-rose-500 hover:bg-slate-100 dark:hover:bg-slate-800 hover:text-rose-600 transition cursor-pointer border border-border-crm bg-bg-main flex items-center justify-center"
                  title="Sign Out"
                >
                  <LogOut className="w-4.5 h-4.5" />
                </button>
                {userRole !== 'SUPER_ADMIN' && currentTab !== 'leads' && currentTab !== 'opportunities' && (
                  <div ref={mobileNotificationsRef} className="relative shrink-0">
                    <button
                      onClick={() => {
                        setShowNotifications(!showNotifications);
                        setShowProfileMenu(false);
                      }}
                      className="p-2 rounded-xl text-txt-secondary hover:bg-slate-100 dark:hover:bg-slate-800 hover:text-txt-primary transition relative cursor-pointer flex items-center justify-center border border-border-crm bg-bg-main"
                      title="Notifications"
                    >
                      <div className="relative w-4 h-4 flex items-center justify-center">
                        <MessageSquare className="w-4 h-4 text-txt-secondary" />
                        <MessageSquare className="w-3 h-3 text-txt-secondary absolute -bottom-0.5 -right-0.5 bg-card border border-card rounded" style={{ transform: 'translate(1px, 1px)' }} />
                      </div>
                      {unreadCount > 0 && (
                        <span className="absolute -top-1 -right-1 bg-rose-500 text-white rounded-full text-[8px] font-bold h-3.5 min-w-3.5 px-0.5 flex items-center justify-center border border-card">
                          {unreadCount}
                        </span>
                      )}
                    </button>

                    {showNotifications && (
                      <div className="absolute right-0 mt-2 w-80 crm-dropdown-card z-50 text-txt-primary flex flex-col max-h-[480px] overflow-hidden animate-in fade-in slide-in-from-top-1 duration-150">
                        <div className="px-4 py-3 border-b border-border-crm flex items-center justify-between">
                          <span className="font-semibold text-xs text-txt-primary">Notifications</span>
                          {unreadCount > 0 && (
                            <button onClick={markAllAsRead} className="text-[10px] text-primary hover:underline font-semibold flex items-center space-x-1 cursor-pointer">
                              <CheckCheck className="w-3 h-3" />
                              <span>Mark all read</span>
                            </button>
                          )}
                        </div>
                        <div className="overflow-y-auto flex-1 py-1 max-h-[300px] divide-y divide-border-crm">
                          {notifications.length === 0 ? (
                            <div className="px-4 py-8 text-center text-txt-secondary text-xs">No notifications</div>
                          ) : (
                            notifications.map(notif => (
                              <div
                                key={notif.id}
                                onClick={() => { if (!notif.read) markAsRead(notif.id); }}
                                className={`px-4 py-2.5 text-left text-xs transition cursor-pointer flex gap-2 items-start relative ${
                                  !notif.read ? 'bg-slate-50 dark:bg-slate-950' : 'hover:bg-slate-50 dark:hover:bg-slate-900/20'
                                }`}
                              >
                                {!notif.read && <span className="w-1.5 h-1.5 bg-primary rounded-full absolute left-1.5 top-4 mt-0.5 shrink-0" />}
                                <div className={`flex-1 ${!notif.read ? 'pl-1' : ''}`}>
                                  <p className="font-semibold text-txt-primary mb-0.5 leading-tight">{notif.title}</p>
                                  <p className="text-txt-secondary text-[11px] leading-snug">{notif.message}</p>
                                  <p className="text-[10px] text-slate-400 mt-1">
                                    {new Date(notif.createdAt).toLocaleDateString()} {new Date(notif.createdAt).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
                                  </p>
                                </div>
                                <button
                                  onClick={e => { e.stopPropagation(); deleteNotification(notif.id); }}
                                  className="p-1 hover:bg-slate-200 dark:hover:bg-slate-800 rounded text-txt-secondary hover:text-rose-500 transition cursor-pointer self-start"
                                  title="Delete"
                                >
                                  <Trash2 className="w-3 h-3" />
                                </button>
                              </div>
                            ))
                          )}
                        </div>
                      </div>
                    )}
                  </div>
                )}
              </div>
            </div>

            {/* Search, Filters & Notifications Bar */}
            <div className={`flex items-center space-x-2 w-full md:w-auto shrink-0 justify-end flex-wrap gap-y-2 ${
              currentTab !== 'leads' && currentTab !== 'opportunities' ? 'hidden md:flex' : ''
            }`}>
              {/* Search Input, Filters and Clear triggers shown ONLY in leads and pipeline/opportunities */}
              {(currentTab === 'leads' || currentTab === 'opportunities') && (
                <>
                  {/* Search Input */}
                  <div className="relative flex-1 md:w-64">
                    <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
                    <input
                      type="text"
                      placeholder={`Search ${currentTab === 'opportunities' ? 'pipeline' : currentTab}...`}
                      className="w-full bg-bg-main border border-border-crm rounded-xl pl-9 pr-4 py-2 text-xs focus:outline-none focus:border-primary transition text-txt-primary"
                      value={crm.searchQuery}
                      onChange={e => crm.setSearchQuery(e.target.value)}
                    />
                    {crm.searchQuery && (
                      <button
                        onClick={() => crm.setSearchQuery('')}
                        className="absolute right-3.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600 cursor-pointer"
                      >
                        <X className="w-3 h-3" />
                      </button>
                    )}
                  </div>

                  {/* Filter Drawer Trigger */}
                  <button
                    onClick={() => crm.setShowFilterDrawer(true)}
                    className="bg-bg-main border border-border-crm hover:bg-slate-100 dark:hover:bg-slate-800 rounded-xl px-3 py-2 flex items-center space-x-1.5 text-xs font-semibold text-txt-secondary transition cursor-pointer shrink-0"
                    title="Filters & Grouping"
                  >
                    <Filter className="w-3.5 h-3.5" />
                    <span className="hidden sm:inline">Filters</span>
                    {hasActiveFilters && (
                      <span className="w-1.5 h-1.5 rounded-full bg-primary inline-block"></span>
                    )}
                  </button>

                  {/* Reset Button */}
                  {(crm.searchQuery || hasActiveFilters) && (
                    <button
                      onClick={crm.clearAllFilters}
                      className="text-xs text-rose-500 hover:underline px-1 cursor-pointer shrink-0"
                    >
                      Clear
                    </button>
                  )}
                </>
              )}

              {/* Theme Toggle for desktop */}
              <div className="hidden md:block">
                <ThemeToggle variant="icon" />
              </div>

              {/* Notifications shifted from 1st navbar - hidden for SUPER_ADMIN */}
              {userRole !== 'SUPER_ADMIN' && (
                <div ref={desktopNotificationsRef} className="relative shrink-0">
                  <button
                    onClick={() => {
                      setShowNotifications(!showNotifications);
                      setShowProfileMenu(false);
                    }}
                    className="p-2 rounded-xl text-txt-secondary hover:bg-slate-100 dark:hover:bg-slate-800 hover:text-txt-primary transition relative cursor-pointer flex items-center justify-center border border-border-crm bg-bg-main"
                    title="Notifications"
                  >
                    <div className="relative w-4 h-4 flex items-center justify-center">
                      <MessageSquare className="w-4 h-4 text-txt-secondary" />
                      <MessageSquare className="w-3 h-3 text-txt-secondary absolute -bottom-0.5 -right-0.5 bg-card border border-card rounded" style={{ transform: 'translate(1px, 1px)' }} />
                    </div>
                    {unreadCount > 0 && (
                      <span className="absolute -top-1 -right-1 bg-rose-500 text-white rounded-full text-[8px] font-bold h-3.5 min-w-3.5 px-0.5 flex items-center justify-center border border-card">
                        {unreadCount}
                      </span>
                    )}
                  </button>

                  {showNotifications && (
                    <div className="absolute right-0 mt-2 w-80 crm-dropdown-card z-50 text-txt-primary flex flex-col max-h-[480px] overflow-hidden animate-in fade-in slide-in-from-top-1 duration-150">
                      <div className="px-4 py-3 border-b border-border-crm flex items-center justify-between">
                        <span className="font-semibold text-xs text-txt-primary">Notifications</span>
                        {unreadCount > 0 && (
                          <button onClick={markAllAsRead} className="text-[10px] text-primary hover:underline font-semibold flex items-center space-x-1 cursor-pointer">
                            <CheckCheck className="w-3 h-3" />
                            <span>Mark all read</span>
                          </button>
                        )}
                      </div>
                      <div className="overflow-y-auto flex-1 py-1 max-h-[300px] divide-y divide-border-crm">
                        {notifications.length === 0 ? (
                          <div className="px-4 py-8 text-center text-txt-secondary text-xs">No notifications</div>
                        ) : (
                          notifications.map(notif => (
                            <div
                              key={notif.id}
                              onClick={() => { if (!notif.read) markAsRead(notif.id); }}
                              className={`px-4 py-2.5 text-left text-xs transition cursor-pointer flex gap-2 items-start relative ${
                                !notif.read ? 'bg-slate-50 dark:bg-slate-950' : 'hover:bg-slate-50 dark:hover:bg-slate-900/20'
                              }`}
                            >
                              {!notif.read && <span className="w-1.5 h-1.5 bg-primary rounded-full absolute left-1.5 top-4 mt-0.5 shrink-0" />}
                              <div className={`flex-1 ${!notif.read ? 'pl-1' : ''}`}>
                                <p className="font-semibold text-txt-primary mb-0.5 leading-tight">{notif.title}</p>
                                <p className="text-txt-secondary text-[11px] leading-snug">{notif.message}</p>
                                <p className="text-[10px] text-slate-400 mt-1">
                                  {new Date(notif.createdAt).toLocaleDateString()} {new Date(notif.createdAt).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
                                </p>
                              </div>
                              <button
                                onClick={e => { e.stopPropagation(); deleteNotification(notif.id); }}
                                className="p-1 hover:bg-slate-200 dark:hover:bg-slate-800 rounded text-txt-secondary hover:text-rose-500 transition cursor-pointer self-start"
                                title="Delete"
                              >
                                <Trash2 className="w-3 h-3" />
                              </button>
                            </div>
                          ))
                        )}
                      </div>
                    </div>
                  )}
                </div>
              )}
            </div>
          </div>
        </header>

      {/* FILTER DRAWER SLIDE-IN */}
      {crm.showFilterDrawer && (
        <div className="fixed inset-0 z-50 flex justify-end">
          {/* Backdrop */}
          <div onClick={() => crm.setShowFilterDrawer(false)} className="absolute inset-0 bg-black/30 backdrop-blur-xs"></div>
          
          {/* Drawer content */}
          <div className="relative w-80 max-w-full bg-card h-full shadow-2xl border-l border-border-crm p-6 flex flex-col z-10 text-txt-primary">
            <div className="flex items-center justify-between pb-4 border-b border-border-crm">
              <h3 className="font-bold text-sm tracking-tight flex items-center space-x-2">
                <Filter className="w-4 h-4 text-primary" />
                <span>Advanced Search & Filters</span>
              </h3>
              <button onClick={() => crm.setShowFilterDrawer(false)} className="p-1 rounded-lg hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer">
                <X className="w-4 h-4 text-slate-500" />
              </button>
            </div>

            <div className="flex-1 overflow-y-auto py-4 space-y-5 pr-1">
              
              {/* Status Filters */}
              <div className="space-y-2">
                <h4 className="text-[10px] font-extrabold text-txt-secondary uppercase tracking-wide border-b border-border-crm pb-1">Status Filters</h4>
                <div className="grid grid-cols-2 gap-1">
                  <label className="flex items-center space-x-1.5 p-1.5 hover:bg-slate-100/50 dark:hover:bg-slate-800 rounded-lg cursor-pointer text-xs">
                    <input
                      type="checkbox" className="rounded text-primary border-slate-300 focus:ring-0 w-3.5 h-3.5"
                      checked={crm.activeFilters.myPipeline}
                      onChange={e => crm.setActiveFilters({ ...crm.activeFilters, myPipeline: e.target.checked })}
                    />
                    <span className="truncate">My Pipeline</span>
                  </label>
                  <label className="flex items-center space-x-1.5 p-1.5 hover:bg-slate-100/50 dark:hover:bg-slate-800 rounded-lg cursor-pointer text-xs">
                    <input
                      type="checkbox" className="rounded text-primary border-slate-300 focus:ring-0 w-3.5 h-3.5"
                      checked={crm.activeFilters.unassigned}
                      onChange={e => crm.setActiveFilters({ ...crm.activeFilters, unassigned: e.target.checked })}
                    />
                    <span className="truncate">Unassigned</span>
                  </label>
                  <label className="flex items-center space-x-1.5 p-1.5 hover:bg-slate-100/50 dark:hover:bg-slate-800 rounded-lg cursor-pointer text-xs">
                    <input
                      type="checkbox" className="rounded text-primary border-slate-300 focus:ring-0 w-3.5 h-3.5"
                      checked={crm.activeFilters.open}
                      onChange={e => crm.setActiveFilters({ ...crm.activeFilters, open: e.target.checked })}
                    />
                    <span className="truncate">Open Deals</span>
                  </label>
                  <label className="flex items-center space-x-1.5 p-1.5 hover:bg-slate-100/50 dark:hover:bg-slate-800 rounded-lg cursor-pointer text-xs">
                    <input
                      type="checkbox" className="rounded text-primary border-slate-300 focus:ring-0 w-3.5 h-3.5"
                      checked={crm.activeFilters.won}
                      onChange={e => crm.setActiveFilters({ ...crm.activeFilters, won: e.target.checked })}
                    />
                    <span className="truncate">Won Deals</span>
                  </label>
                  <label className="flex items-center space-x-1.5 p-1.5 hover:bg-slate-100/50 dark:hover:bg-slate-800 rounded-lg cursor-pointer text-xs col-span-2">
                    <input
                      type="checkbox" className="rounded text-primary border-slate-300 focus:ring-0 w-3.5 h-3.5"
                      checked={crm.activeFilters.lost}
                      onChange={e => crm.setActiveFilters({ ...crm.activeFilters, lost: e.target.checked })}
                    />
                    <span className="truncate">Lost Deals Only</span>
                  </label>
                  <label className="flex items-center space-x-1.5 p-1.5 hover:bg-slate-100/50 dark:hover:bg-slate-800 rounded-lg cursor-pointer text-xs col-span-2">
                    <input
                      type="checkbox" className="rounded text-primary border-slate-300 focus:ring-0 w-3.5 h-3.5"
                      checked={crm.activeFilters.hasTags}
                      onChange={e => crm.setActiveFilters({ ...crm.activeFilters, hasTags: e.target.checked })}
                    />
                    <span className="truncate">Tagged Deals Only</span>
                  </label>
                </div>
              </div>

              {/* Segmentations */}
              <div className="space-y-3">
                <h4 className="text-[10px] font-extrabold text-txt-secondary uppercase tracking-wide border-b border-border-crm pb-1">Segmentations</h4>
                
                <div className="grid grid-cols-1 gap-2.5">
                  <div>
                    <label className="block text-[10px] font-semibold text-slate-400 uppercase mb-0.5">Project Category</label>
                    <CustomDropdown
                      value={crm.activeFilters.category}
                      onChange={val => crm.setActiveFilters({ ...crm.activeFilters, category: val })}
                      options={[{ value: '', label: 'All Categories' }, ...crm.categories.map(c => ({ value: c, label: c }))]}
                      variant="card"
                      size="sm"
                      className="w-full"
                    />
                  </div>

                  <div>
                    <label className="block text-[10px] font-semibold text-slate-400 uppercase mb-0.5">Filter by Tag</label>
                    <input
                      type="text"
                      className="w-full border border-border-crm bg-card rounded-xl px-3 py-2 text-xs focus:outline-none focus:border-primary text-txt-primary shadow-xs font-medium"
                      placeholder="e.g. Retail, Urgent..."
                      value={crm.activeFilters.tag || ''}
                      onChange={e => crm.setActiveFilters({ ...crm.activeFilters, tag: e.target.value })}
                    />
                  </div>

                  <div>
                    <label className="block text-[10px] font-semibold text-slate-400 uppercase mb-0.5">Service Type</label>
                    <CustomDropdown
                      value={crm.activeFilters.serviceType}
                      onChange={val => crm.setActiveFilters({ ...crm.activeFilters, serviceType: val })}
                      options={[
                        { value: '', label: 'All Service Types' },
                        { value: 'Service Based', label: 'Service Based' },
                        { value: 'Product Based', label: 'Product Based' }
                      ]}
                      variant="card"
                      size="sm"
                      className="w-full"
                    />
                  </div>

                  <div>
                    <label className="block text-[10px] font-semibold text-slate-400 uppercase mb-0.5">Assigned Representative</label>
                    <CustomDropdown
                      value={crm.activeFilters.salesperson}
                      onChange={val => crm.setActiveFilters({ ...crm.activeFilters, salesperson: val })}
                      options={[
                        { value: '', label: 'All Salespeople' },
                        ...salespersonsList.map((u: any) => ({ value: u.name, label: u.name }))
                      ]}
                      variant="card"
                      size="sm"
                      className="w-full"
                    />
                  </div>

                  <div>
                    <label className="block text-[10px] font-semibold text-slate-400 uppercase mb-0.5">Sales Team</label>
                    <CustomDropdown
                      value={crm.activeFilters.team}
                      onChange={val => crm.setActiveFilters({ ...crm.activeFilters, team: val })}
                      options={[
                        { value: '', label: 'All Teams' },
                        ...navTeams.map((t: any) => ({ value: t.name, label: t.name }))
                      ]}
                      variant="card"
                      size="sm"
                      className="w-full"
                    />
                  </div>
                </div>
              </div>

              {/* Date and Time Filters */}
              <div className="space-y-3">
                <h4 className="text-[10px] font-extrabold text-txt-secondary uppercase tracking-wide border-b border-border-crm pb-1">Created At</h4>
                
                <div className="space-y-2.5">
                  <div>
                    <label className="block text-[9px] font-semibold text-slate-400 uppercase mb-0.5">Created Date</label>
                    <div className="relative">
                      <input
                        type="date" className="w-full border border-border-crm bg-bg-main rounded-xl pl-8 pr-2 py-1.5 text-[10px] focus:outline-none text-txt-primary bg-white dark:bg-slate-800 cursor-pointer"
                        value={crm.activeFilters.createdDate || ''}
                        onChange={e => crm.setActiveFilters({ ...crm.activeFilters, createdDate: e.target.value })}
                        onClick={(e) => { try { (e.target as any).showPicker(); } catch {} }}
                      />
                      <CalendarIcon className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                    </div>
                  </div>
                  
                  <div className="grid grid-cols-2 gap-2">
                    <div>
                      <label className="block text-[9px] font-semibold text-slate-400 uppercase mb-0.5">Time From</label>
                      <div className="relative">
                        <input
                          type="time" className="w-full border border-border-crm bg-bg-main rounded-xl pl-8 pr-2 py-1.5 text-[10px] focus:outline-none text-txt-primary bg-white dark:bg-slate-800 cursor-pointer"
                          value={crm.activeFilters.createdTimeFrom || ''}
                          onChange={e => crm.setActiveFilters({ ...crm.activeFilters, createdTimeFrom: e.target.value })}
                          onClick={(e) => { try { (e.target as any).showPicker(); } catch {} }}
                        />
                        <Clock className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                      </div>
                    </div>
                    <div>
                      <label className="block text-[9px] font-semibold text-slate-400 uppercase mb-0.5">Time To</label>
                      <div className="relative">
                        <input
                          type="time" className="w-full border border-border-crm bg-bg-main rounded-xl pl-8 pr-2 py-1.5 text-[10px] focus:outline-none text-txt-primary bg-white dark:bg-slate-800 cursor-pointer"
                          value={crm.activeFilters.createdTimeTo || ''}
                          onChange={e => crm.setActiveFilters({ ...crm.activeFilters, createdTimeTo: e.target.value })}
                          onClick={(e) => { try { (e.target as any).showPicker(); } catch {} }}
                        />
                        <Clock className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                      </div>
                    </div>
                  </div>
                </div>
              </div>

              {/* Save Custom Filter */}
              <div className="pt-3 border-t border-border-crm space-y-2">
                <h4 className="text-[10px] font-extrabold text-txt-secondary uppercase tracking-wide">Save Custom Filter</h4>
                <div className="flex gap-2">
                  <input
                    type="text" placeholder="e.g. Q3 Pipeline"
                    className="flex-1 border border-border-crm bg-bg-main rounded-xl px-2 py-1.5 text-xs focus:outline-none text-txt-primary bg-white dark:bg-slate-800"
                    value={crm.customFilterName}
                    onChange={e => crm.setCustomFilterName(e.target.value)}
                  />
                  <button
                    onClick={crm.handleSaveCustomFilter}
                    className="bg-primary hover:bg-primary-hover text-white rounded-xl px-3 py-1.5 text-xs font-semibold transition cursor-pointer"
                  >
                    Save
                  </button>
                </div>
                
                {crm.savedFilters && crm.savedFilters.length > 0 && (
                  <div className="pt-1.5">
                    <p className="text-[9px] text-txt-secondary uppercase font-semibold">Favorites</p>
                    <div className="flex flex-wrap gap-1.5 mt-1">
                      {crm.savedFilters.map((sf: any) => (
                        <div
                          key={sf.id}
                          onClick={() => {
                            crm.setActiveFilters(sf.filters);
                          }}
                          className="bg-blue-50 hover:bg-blue-100 text-primary border border-blue-100 rounded-lg px-2 py-0.5 text-[10px] font-semibold flex items-center space-x-1 transition cursor-pointer select-none"
                        >
                          <span>{sf.name}</span>
                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              crm.handleDeleteSavedFilter(sf.id);
                            }}
                            className="text-slate-400 hover:text-rose-500 rounded p-0.5 transition cursor-pointer flex items-center justify-center ml-1 shrink-0"
                            title="Delete Saved Filter"
                          >
                            <Trash2 className="w-2.5 h-2.5" />
                          </button>
                        </div>
                      ))}
                    </div>
                  </div>
                )}
              </div>

            </div>

            <div className="border-t border-border-crm pt-4 flex gap-2">
              <button
                onClick={crm.clearAllFilters}
                className="flex-1 border border-border-crm hover:bg-slate-50 dark:hover:bg-slate-800 text-txt-primary py-2.5 rounded-xl text-xs font-semibold transition cursor-pointer"
              >
                Reset All
              </button>
              <button
                onClick={() => crm.setShowFilterDrawer(false)}
                className="flex-1 bg-primary hover:bg-primary-hover text-white py-2.5 rounded-xl text-xs font-semibold transition shadow cursor-pointer"
              >
                Apply Filters
              </button>
            </div>
          </div>
        </div>
      )}

      {/* CORE CONTENT LAYOUT */}
      <main className="flex-1 overflow-y-auto max-w-7xl w-full mx-auto p-4 shrink-0">
        {children}
      </main>
      
      {/* Footer Branding */}
      <footer className="bg-card border-t border-border-crm text-center py-4 text-[10px] text-txt-secondary shrink-0">
        <p>© 2026 {crm.companyBranding.name}. All rights reserved.</p>
      </footer>

      </div> {/* Closing the right content container */}

      {/* CSV Import Terms & Conditions Modal */}
      {showImportModal && (
        <div className="fixed inset-0 bg-black/40 backdrop-blur-xs flex items-center justify-center p-4 z-50 text-xs">
          <div className="bg-card border border-border-crm rounded-2xl shadow-2xl p-6 max-w-lg w-full text-txt-primary flex flex-col max-h-[85vh]">
            
            <h4 className="font-bold text-sm tracking-tight mb-4 flex items-center gap-2 border-b border-border-crm pb-2 uppercase text-primary font-extrabold">
              <Upload className="w-4 h-4" />
              CSV Leads Import Terms & Format Rules
            </h4>
            
            {/* Scrollable Terms Text Container */}
            <div className="overflow-y-auto pr-1 space-y-4 mb-5 text-txt-secondary leading-relaxed bg-bg-main p-4 rounded-xl border border-border-crm max-h-[50vh]">
               <p className="font-bold text-txt-primary">
                Please read and accept the instructions below before importing your leads list.
              </p>

              {/* Sample Template Download Call-to-action */}
              <div className="flex items-center justify-between bg-card border border-border-crm p-3 rounded-xl gap-3">
                <div className="min-w-0">
                  <p className="font-bold text-txt-primary text-xs">Need a sample file?</p>
                  <p className="text-[10px] text-txt-secondary mt-0.5 leading-snug">Get a pre-formatted template with all the correct column headings.</p>
                </div>
                <button
                  type="button"
                  onClick={handleDownloadSample}
                  className="px-2.5 py-1.5 bg-primary hover:bg-primary-hover text-white rounded-lg text-[10px] font-semibold transition cursor-pointer flex items-center gap-1 shrink-0 shadow-sm"
                >
                  <Download className="w-3.5 h-3.5" style={{ strokeWidth: 2.5 }} />
                  <span>Get Template</span>
                </button>
              </div>
              
              <div>                <h5 className="font-bold text-txt-primary mb-1">Required CSV/Excel Column Headers</h5>
                <p>The sheet must contain the following column headers exactly (case-sensitive). If any column header is missing, the import will fail. Row values (cells) can be left blank to edit later:</p>
                <ul className="list-disc pl-5 mt-1 space-y-1">
                  <li><span className="font-bold text-txt-primary">contactName</span>: The full name of the lead contact (minimum 3 characters).</li>
                  <li><span className="font-bold text-txt-primary">category</span>: Industry category (e.g. "Healthcare", "Manufacturing", "IT Services").</li>
                  <li><span className="font-bold text-txt-primary">serviceType</span>: Sales classification (e.g. "Service Based", "Product Based").</li>
                  <li><span className="font-bold text-txt-primary">company</span>: Organization / Company name.</li>
                  <li><span className="font-bold text-txt-primary">email</span>: Email address.</li>
                  <li><span className="font-bold text-txt-primary">phone</span>: 10-digit phone number.</li>
                  <li><span className="font-bold text-txt-primary">linkedinId</span>: LinkedIn ID / Profile URL.</li>
                </ul>
              </div>

              <div className="border-t border-border-crm pt-3">
                <p className="italic text-[10px]">
                  By clicking "OK", you acknowledge that your spreadsheet complies with the format above and consent to saving this data.
                </p>
              </div>
            </div>

            {/* Modal Controls */}
            <div className="flex gap-2">
              <button
                type="button"
                onClick={() => setShowImportModal(false)}
                className="flex-1 border border-border-crm hover:bg-slate-50 dark:hover:bg-slate-800 rounded-xl py-2.5 font-semibold text-txt-primary cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={handleTermsAccept}
                className="flex-1 bg-primary hover:bg-primary-hover text-white rounded-xl py-2.5 font-semibold shadow cursor-pointer"
              >
                OK
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Mobile Drawer Menu */}
      {showMobileMenu && (
        <div className="fixed inset-0 z-50 flex md:hidden">
          {/* Overlay backdrop */}
          <div 
            onClick={() => setShowMobileMenu(false)} 
            className="absolute inset-0 bg-black/40 backdrop-blur-xs transition-opacity"
          ></div>
          
          {/* Drawer content */}
          <div className="relative w-72 max-w-[80vw] bg-card h-full shadow-2xl border-r border-border-crm p-5 flex flex-col z-10 text-txt-primary animate-in slide-in-from-left duration-200">
            <div className="flex justify-between items-center pb-4 border-b border-border-crm mb-4">
              <div className="flex items-center space-x-2">
                <div className="bg-primary p-2 rounded-xl text-white">
                  <Briefcase className="w-4 h-4" />
                </div>
                <span className="font-bold text-sm tracking-tight text-txt-primary">
                  {crm.companyBranding.logoText}
                </span>
              </div>
              <button 
                onClick={() => setShowMobileMenu(false)}
                className="p-1 rounded-lg hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
              >
                <X className="w-4 h-4 text-slate-400" />
              </button>
            </div>
            
            <nav className="flex-1 overflow-y-auto space-y-1">
              {tabs.map(tab => {
                const Icon = tab.icon;
                if (tab.roles && !tab.roles.includes(userRole)) return null;

                return (
                  <Link
                    key={tab.id}
                    href={tab.href}
                    onClick={() => setShowMobileMenu(false)}
                    className={`flex items-center space-x-3 px-4 py-3 rounded-xl text-xs font-semibold transition ${
                      currentTab === tab.id
                        ? 'bg-primary text-white'
                        : 'text-txt-secondary hover:bg-slate-100 dark:hover:bg-slate-800 hover:text-txt-primary'
                    }`}
                  >
                    <Icon className="w-4 h-4" />
                    <span>{tab.label}</span>
                  </Link>
                );
              })}
            </nav>
            
            <div className="border-t border-border-crm pt-4 bg-slate-50/50 dark:bg-slate-900/10 -mx-5 -mb-5 p-4 rounded-b-xl">
              <div className="flex items-center justify-between gap-2 p-1.5 rounded-xl bg-card border border-border-crm/30 shadow-xs">
                <div className="w-8 h-8 rounded-full bg-bg-main text-txt-primary border border-border-crm flex items-center justify-center font-bold uppercase text-xs shrink-0">
                  {crm.user?.name ? crm.user.name.substr(0, 2) : 'US'}
                </div>
                <div className="flex-1 min-w-0 text-left text-[10px]">
                  <p className="font-bold text-txt-primary truncate">{crm.user?.name || 'Guest'}</p>
                  <p className="text-txt-secondary truncate">{crm.user?.role || ''}</p>
                </div>
                <button
                  onClick={handleLogoutClick}
                  className="p-1.5 hover:bg-slate-100 dark:hover:bg-slate-800 text-rose-500 hover:text-rose-600 rounded-lg transition cursor-pointer shrink-0"
                  title="Sign Out"
                >
                  <LogOut className="w-4 h-4" />
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}