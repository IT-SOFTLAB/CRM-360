"use client";

import AssignConfirmModal from './AssignConfirmModal';
import CustomDropdown from './CustomDropdown';
import CurrencyDropdown from './CurrencyDropdown';
import React, { useState, useEffect } from 'react';
import EmailActivityTimeline from './EmailActivityTimeline';

import {
  Trash2,
  X,
  Plus,
  Pencil,
  User,
  ChevronDown,
  Phone,
   Loader2,
   MessageCircle
} from 'lucide-react';
import { useRouter } from 'next/navigation';
import DeleteConfirmModal from './DeleteConfirmModal';
import WhatsAppSendModal from './WhatsAppSendModal';
import { useCRM } from '@/context/CRMContext';

interface LeadsViewProps {
  leads: any[];
  opportunities: any[];
  categories: string[];
  leadSources?: string[];
  user: any;
  searchQuery: string;
  activeFilters: any;
  onConvertLead: (leadId: string, dealValue: string) => void;
  onDeleteLead: (leadId: string) => void;
  onCreateLead: (leadForm: any) => void;
  onUpdateLead: (leadId: string, leadData: any) => void;
  showLeadCreateModal: boolean;
  setShowLeadCreateModal: (show: boolean) => void;
  applyFilters: (data: any[], type: 'leads' | 'opportunities' | 'emails') => any[];
  settingsUsers?: any[];
  onBulkAssignLeads?: (leadIds: string[], assignedUserId: string, assignedUser: string) => Promise<void>;
  pagination?: { totalCount: number; page: number; limit: number; totalPages: number };
  onPageChange?: (page: number, limit?: number) => void;
}

export default function LeadsView({
  leads,
  opportunities,
  categories,
  leadSources,
  user,
  searchQuery,
  activeFilters,
  onConvertLead,
  onDeleteLead,
  onCreateLead,
  onUpdateLead,
  showLeadCreateModal,
  setShowLeadCreateModal,
  applyFilters,
  settingsUsers = [],
  onBulkAssignLeads,
  pagination,
  onPageChange
}: LeadsViewProps) {
  const { addToast, leadSources: ctxLeadSources } = useCRM();
  const availableSources = (leadSources && leadSources.length > 0 ? leadSources : ctxLeadSources) || [];
  const router = useRouter();
  const [selectedLeadIds, setSelectedLeadIds] = useState<string[]>([]);
  const userRole = (user?.role || '').toUpperCase().replace(/[\s_]+/g, '_');
  const isAdmin = userRole !== 'USER';
  
  const salespersonsList = settingsUsers.filter((u: any) => {
    const roleStr = (u.role || '').toLowerCase();
    const nameStr = (u.name || '').toLowerCase();
    const emailStr = (u.email || '').toLowerCase();
    return !roleStr.includes('super') && !nameStr.includes('superadmin') && !emailStr.includes('superadmin');
  });

  const handleSelectLeadToggle = (id: string) => {
    setSelectedLeadIds(prev =>
      prev.includes(id) ? prev.filter(item => item !== id) : [...prev, id]
    );
  };

  const handleSelectAllLeadsToggle = () => {
    const areAllSelected = filteredLeads.length > 0 && filteredLeads.every(ld => selectedLeadIds.includes(ld.id));
    if (areAllSelected) {
      setSelectedLeadIds(prev => prev.filter(id => !filteredLeads.some(ld => ld.id === id)));
    } else {
      const idsToAdd = filteredLeads.map(ld => ld.id).filter(id => !selectedLeadIds.includes(id));
      setSelectedLeadIds(prev => [...prev, ...idsToAdd]);
    }
  };

  const handleBulkAssign = (userId: string) => {
    if (!onBulkAssignLeads || selectedLeadIds.length === 0 || !userId) return;
    const foundUser = settingsUsers.find(u => u.id === userId);
    const userName = foundUser ? foundUser.name : 'Unassigned';
    setAssignModal({ isOpen: true, userId, userName });
  };

  const confirmBulkAssign = async () => {
    if (!onBulkAssignLeads || !assignModal.userId) return;
    setAssignLoading(true);
    try {
      await onBulkAssignLeads(selectedLeadIds, assignModal.userId, assignModal.userName);
      setSelectedLeadIds([]);
      setAssignModal({ isOpen: false, userId: '', userName: '' });
    } finally {
      setAssignLoading(false);
    }
  };
  const [waLead, setWaLead] = useState<any | null>(null);
  const [selectedLead, setSelectedLead] = useState<any>(null);
  const [showLeadDrawer, setShowLeadDrawer] = useState(false);
  // Call confirmation modal
const [callLead, setCallLead] = useState<any>(null);
  const [editErrors, setEditErrors] = useState({
  phone: "",
  linkedinId: ""
});
  const [convertLeadId, setConvertLeadId] = useState<string | null>(null);
  const [leadToDelete, setLeadToDelete] = useState<any | null>(null);
  const [assignModal, setAssignModal] = useState<{ isOpen: boolean; userId: string; userName: string }>({
    isOpen: false,
    userId: '',
    userName: ''
  });
  const [assignLoading, setAssignLoading] = useState(false);
  const [createLoading, setCreateLoading] = useState(false);
  const [updateLoading, setUpdateLoading] = useState(false);
  const [deleteLoading, setDeleteLoading] = useState(false);

  const [convertForm, setConvertForm] = useState({
    dealValue: '15000'
  });

  const [leadForm, setLeadForm] = useState({
    contactName: '',
    company: '',
    email: '',
    phone: '',
    linkedinId: '',
    source: 'Website',
    serviceType: '',
    category: '',
    assignedUser: user?.name || '',
    assignedUserId: user?.id || '',
    dealValue: '0',
    currency: 'INR'
  });

  useEffect(() => {
    if (user) {
      setLeadForm(prev => ({
        ...prev,
        assignedUser: prev.assignedUser || user.name || '',
        assignedUserId: prev.assignedUserId || user.id || ''
      }));
    }
  }, [user]);
const [errors, setErrors] = useState({
  contactName: "",
  company: "",
  email: "",
  phone: "",
  linkedinId: "",
});

const validateLinkedIn = (value: string) => {
  if (!value.trim()) return true; // LinkedIn is optional

  try {
    const input = value.trim();
    const url = new URL(
      input.startsWith("http") ? input : `https://${input}`
    );

    return (
      ["linkedin.com", "www.linkedin.com"].includes(url.hostname) &&
      /^\/in\/[a-zA-Z0-9_%\-]+\/?$/.test(url.pathname)
    );
  } catch {
    return false;
  }
};

  const validateLeadForm = () => {

   const newErrors = {
  contactName: "",
  company: "",
  email: "",
  phone: "",
  linkedinId: "",
};

    let valid = true;

    // Contact Name
    if (!leadForm.contactName.trim()) {
      newErrors.contactName = "Contact Name is required";
      valid = false;
    } else if (leadForm.contactName.length < 3) {
      newErrors.contactName = "Minimum 3 characters";
      valid = false;
    }

    // Email
    if (leadForm.email.trim() && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(leadForm.email)) {
      newErrors.email = "Invalid email address";
      valid = false;
    }

    // Phone
    if (leadForm.phone.trim() && !/^[6-9]\d{9}$/.test(leadForm.phone)) {
      newErrors.phone = "Enter valid 10-digit mobile number";
      valid = false;
    }

    

    // LinkedIn
if (!validateLinkedIn(leadForm.linkedinId)) {
  newErrors.linkedinId = "Enter a valid personal LinkedIn profile URL";
  valid = false;
}
    setErrors(newErrors);

    return valid;
  };

  const handleLeadSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!validateLeadForm()) {
      return;
    }
    setCreateLoading(true);
    try {
      await onCreateLead(leadForm);
      setLeadForm({
        contactName: '',
        company: '',
        email: '',
        phone: '',
        linkedinId: '',
        source: 'Website',
        serviceType: '',
        category: '',
        assignedUser: user?.name || '',
        assignedUserId: user?.id || '',
        dealValue: '0',
        currency: 'INR'
      });
      setShowLeadCreateModal(false);
    } finally {
      setCreateLoading(false);
    }
  };

  const handleConvertSubmit = (e: React.FormEvent) => {
    e.preventDefault();

    if (convertLeadId) {
      onConvertLead(convertLeadId, convertForm.dealValue);

      setConvertLeadId(null);
      setShowLeadDrawer(false);

      router.push('/opportunities');
    }
  };

  // Keep leads in leads section with updated stage statuses
  const unconvertedLeads = leads;

  const filteredLeads = applyFilters(unconvertedLeads, 'leads');

  return (
    <div className="flex flex-col gap-4">
      {/* Bulk actions bar */}
      {selectedLeadIds.length > 0 && isAdmin && (
        <div className="flex flex-col sm:flex-row justify-between items-stretch sm:items-center bg-card border border-border-crm rounded-2xl py-2.5 px-4 shrink-0 shadow-xs animate-in fade-in slide-in-from-left-2 duration-200 gap-3">
          <div className="flex flex-wrap items-center gap-3">
            <span className="text-[10px] text-txt-secondary font-semibold bg-slate-100 dark:bg-slate-800 px-2 py-0.5 rounded-md shrink-0">
              {selectedLeadIds.length} Selected
            </span>
            <div className="flex flex-wrap items-center gap-2 w-full sm:w-auto">
              <span className="font-semibold text-txt-secondary text-[11px] mr-2">Assign to Salesperson:</span>
              <CustomDropdown
                value=""
                onChange={(val) => handleBulkAssign(val)}
                options={salespersonsList.map((u: any) => ({ value: u.id, label: u.name }))}
                placeholder="Select salesperson..."
                icon={<User className="w-3.5 h-3.5 text-white/90" />}
                variant="primary"
                size="sm"
                className="w-full sm:w-auto min-w-[210px]"
              />
            </div>
          </div>
        </div>
      )}

      <div className="bg-card border border-border-crm rounded-2xl shadow-xs overflow-hidden text-xs">


      <div className="overflow-x-auto">
        <table className="w-full text-left border-collapse">
          <thead>
            <tr className="bg-bg-main border-b border-black  text-xs font-bold  text-txt-primary uppercase tracking-wider select-none">
              {isAdmin && (
                <th className="py-4 px-6 w-10">
                  <input
                    type="checkbox"
                    className="rounded text-primary border-border-crm focus:ring-0 cursor-pointer w-3.5 h-3.5"
                    checked={filteredLeads.length > 0 && filteredLeads.every(ld => selectedLeadIds.includes(ld.id))}
                    onChange={handleSelectAllLeadsToggle}
                  />
                </th>
              )}
              <th className="px-6 py-4 font-bold text-txt-primary">Lead Contact</th>
              <th className="px-6 py-4 font-bold text-txt-primary">Company</th>
              <th className="px-6 py-4 font-bold text-txt-primary">Category</th>
              <th className="px-6 py-4 font-bold text-txt-primary">Service Type</th>
              <th className="px-6 py-4 font-bold text-txt-primary">Source</th>
              <th className="px-6 py-4 font-bold text-txt-primary">Assigned User</th>
              <th className="px-6 py-4 font-bold text-txt-primary">Created Date</th>
              <th className="px-6 py-4 font-bold text-txt-primary">Status</th>
              <th className="px-6 py-4 text-right font-bold text-txt-primary">Actions</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-border-crm text-xs">
            {filteredLeads.map(ld => (
              <tr
                key={ld.id}
             onClick={() => {
  setSelectedLead(ld);
  setEditErrors({
    phone: "",
    linkedinId: ""
  });
  setShowLeadDrawer(true);
}}
                className="hover:bg-slate-50 transition cursor-pointer text-txt-primary"
              >
                {isAdmin && (
                  <td className="px-6 py-4 w-10" onClick={(e) => e.stopPropagation()}>
                    <input
                      type="checkbox"
                      className="rounded text-primary border-border-crm focus:ring-0 cursor-pointer w-3.5 h-3.5"
                      checked={selectedLeadIds.includes(ld.id)}
                      onChange={() => handleSelectLeadToggle(ld.id)}
                    />
                  </td>
                )}
                <td className="px-6 py-4">
                  <div className="font-semibold text-txt-primary">
                    {ld.contactName}
                  </div>
                  <div className="text-[10px] text-txt-secondary">{ld.email}</div>
                </td>
                <td className="px-6 py-4 font-medium">{ld.company}</td>

                <td className="px-6 py-4 font-semibold text-primary">{ld.category}</td>
                <td className="px-6 py-4 text-txt-secondary">{ld.serviceType}</td>
                <td className="px-6 py-4 text-txt-secondary">{ld.source || '—'}</td>
                <td className="px-6 py-4 font-medium">{ld.assignedUser || 'Unassigned'}</td>
                <td className="px-6 py-4 text-txt-secondary">
                  {(() => {
                    const dateStr = ld.createdAt || ld.createdDate;
                    if (!dateStr) return '—';
                    return new Date(dateStr).toLocaleString(undefined, { dateStyle: 'short', timeStyle: 'short' });
                  })()}
                </td>
                             <td className="px-6 py-4 whitespace-nowrap">
                  <span className={`inline-flex items-center justify-center px-2.5 py-1 rounded-full text-[11px] font-semibold border whitespace-nowrap ${
                    ld.status === 'New' ? 'bg-blue-50 border-blue-200 text-primary' :
                    ld.status === 'Won' || ld.status === 'Closed Won' ? 'bg-emerald-50 border-emerald-200 text-success' :
                    ld.status === 'Lost' || ld.status === 'Closed Lost' ? 'bg-rose-50 border-rose-200 text-rose-600' :
                    'bg-amber-50 border-amber-200 text-amber-700'
                  }`}>
                    {ld.status}
                  </span>
                </td>
                <td
                  className="px-6 py-4 text-right flex justify-end gap-2"
                  onClick={(e) => e.stopPropagation()}
                >



{/* Call Lead Button */}
<button
  type="button"
  onClick={(e) => {
    e.stopPropagation();

    if (!ld.phone) return;

    setCallLead(ld);
  }}
  disabled={!ld.phone}
  title={ld.phone ? `Call ${ld.contactName}` : "Phone number unavailable"}
  aria-label={`Call ${ld.contactName}`}
  className={`p-1 transition ${
    ld.phone
      ? "text-green-600 hover:text-green-700 cursor-pointer"
      : "text-gray-400 cursor-not-allowed"
  }`}
>
  <Phone className="w-4 h-4" />
</button>


                  {/* Edit Button */}
                  <button
                  onClick={() => {
  setSelectedLead(ld);
  setEditErrors({
    phone: "",
    linkedinId: ""
  });
  setShowLeadDrawer(true);
}}
                    className="text-blue-500 hover:text-blue-700 p-1 transition cursor-pointer"
                    title="Edit Lead"
                  >
                    <Pencil className="w-4 h-4" />
                  </button>

                  <button
  onClick={() => setWaLead(ld)}
  className="text-emerald-600 hover:text-emerald-700 p-1 transition cursor-pointer"
  title="Send WhatsApp Message"
>
  <MessageCircle className="w-4 h-4" />
</button>
                    {/* Delete Button */}
                    {/* Delete Button */}
                    <button
                      onClick={() => setLeadToDelete(ld)}
                      className="text-red-500 hover:text-red-700 p-1 transition cursor-pointer"
                      title="Delete Lead"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>

                  </td>


                </tr>
              ))}
              {filteredLeads.length === 0 && (
                <tr>
                  <td colSpan={isAdmin ? 11 : 10} className="text-center py-12 text-slate-400">
                    No leads found matching current filter query.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>

        {/* Pagination Footer */}
        {pagination && onPageChange && (
          <div className="flex flex-col sm:flex-row items-center justify-between gap-3 px-6 py-3 border-t border-border-crm bg-bg-main text-xs text-txt-secondary select-none">
            <div className="flex items-center gap-2">
              <span>Rows per page:</span>
              <CustomDropdown
                value={pagination.limit}
                onChange={(val) => onPageChange(1, Number(val))}
                options={[10, 25, 50, 100]}
                variant="card"
                size="xs"
              />
              <span>
                Showing {pagination.totalCount === 0 ? 0 : (pagination.page - 1) * pagination.limit + 1} - {Math.min(pagination.page * pagination.limit, pagination.totalCount)} of {pagination.totalCount} leads
              </span>
            </div>

            <div className="flex items-center gap-1">
              <button
                disabled={pagination.page <= 1}
                onClick={() => onPageChange(pagination.page - 1, pagination.limit)}
                className="px-3 py-1 rounded-lg border border-border-crm bg-card text-txt-primary disabled:opacity-40 disabled:cursor-not-allowed hover:bg-slate-100 transition cursor-pointer font-semibold"
              >
                Previous
              </button>
              <span className="px-2 font-semibold text-txt-primary">
                Page {pagination.page} of {pagination.totalPages || 1}
              </span>
              <button
                disabled={pagination.page >= pagination.totalPages}
                onClick={() => onPageChange(pagination.page + 1, pagination.limit)}
                className="px-3 py-1 rounded-lg border border-border-crm bg-card text-txt-primary disabled:opacity-40 disabled:cursor-not-allowed hover:bg-slate-100 transition cursor-pointer font-semibold"
              >
                Next
              </button>
            </div>
          </div>
        )}
        {/* Sliding Lead Detail Drawer */}
        {
          showLeadDrawer && selectedLead && (
            <div className="fixed inset-0 z-50 flex justify-end">
              <div onClick={() => setShowLeadDrawer(false)} className="absolute inset-0 bg-black/30 backdrop-blur-xs"></div>
              <div className="relative w-120 max-w-full bg-card h-full shadow-2xl border-l border-border-crm p-6 flex flex-col z-10 text-txt-primary">

                <div className="flex justify-between items-center pb-4 border-b border-border-crm shrink-0">
                  <h3 className="font-bold text-sm tracking-tight text-txt-primary">Lead Detailed Timeline</h3>
                  <button onClick={() => setShowLeadDrawer(false)} className="p-1 rounded-lg hover:bg-slate-100 cursor-pointer">
                    <X className="w-4 h-4 text-slate-400" />
                  </button>
                </div>

                <div className="flex-1 overflow-y-auto py-4 space-y-6">

                  {/* Header profile details */}
                  <div className="bg-slate-50 border border-slate-150 rounded-xl p-4 space-y-1">
                    <input
                      type="text"
                      placeholder="Contact Name"
                      value={selectedLead.contactName}
                      onChange={(e) =>
                        setSelectedLead({
                          ...selectedLead,
                          contactName: e.target.value
                        })
                      }
                      className="w-full border rounded-lg px-3 py-2 font-bold"
                    />
                    <input
                      type="text"
                      placeholder="Company Name"
                      value={selectedLead.company || ''}
                      onChange={(e) =>
                        setSelectedLead({
                          ...selectedLead,
                          company: e.target.value
                        })
                      }
                      className="w-full border rounded-lg px-3 py-2"
                    />
                    {selectedLead.category && (
                      <div className="flex flex-wrap gap-1 mt-2">
                        <span className="bg-blue-50 text-primary border border-blue-100 text-[10px] px-2 py-0.5 rounded font-semibold">
                          {selectedLead.category}
                        </span>
                      </div>
                    )}
                  </div>

                {/* Contact stats */}
                <div className="grid grid-cols-2 gap-4 text-xs">
                  <div>
                    <p className="text-slate-400 font-semibold uppercase text-[10px]">Email</p>
                    <input
                      type="email"
                      value={selectedLead.email || ''}
                      onChange={(e) =>
                        setSelectedLead({
                          ...selectedLead,
                          email: e.target.value
                        })
                      }
                      className="w-full border rounded-lg px-3 py-2"
                    />
                  </div>
                  <div>
                    <p className="text-slate-400 font-semibold uppercase text-[10px]">Phone</p>
                   <input
  type="text"
  inputMode="numeric"
  maxLength={10}
  placeholder="Enter 10-digit mobile number"
  value={selectedLead.phone || ''}
  onChange={e => {
    setSelectedLead({
      ...selectedLead,
      phone: e.target.value.replace(/\D/g, "").slice(0, 10)
    });

    setEditErrors(prev => ({
      ...prev,
      phone: ""
    }));
  }}
  className="w-full border rounded-lg px-3 py-2"
/>

{selectedLead.phone && (
  <button
    type="button"
    onClick={() => setCallLead(selectedLead)}
    className="inline-flex items-center gap-2 mt-2 text-green-600 hover:text-green-700 font-semibold"
  >
    <Phone size={15} />
    Call {selectedLead.contactName}
  </button>
)}

{editErrors.phone && (
  <p className="text-red-500 text-xs mt-1">
    {editErrors.phone}
  </p>
)}
                  </div>
                  <div>
                    <p className="text-slate-400 font-semibold uppercase text-[10px]">LinkedIn ID</p>
                   <input
  type="text"
  placeholder="https://www.linkedin.com/in/username"
  value={selectedLead.linkedinId || ''}
  onChange={e => {
    setSelectedLead({
      ...selectedLead,
      linkedinId: e.target.value
    });

    setEditErrors(prev => ({
      ...prev,
      linkedinId: ""
    }));
  }}
  className="w-full border rounded-lg px-3 py-2"
/>

{editErrors.linkedinId && (
  <p className="text-red-500 text-xs mt-1">
    {editErrors.linkedinId}
  </p>
)}
                  </div>
                  <div>
                    <p className="text-slate-400 font-semibold uppercase text-[10px] mb-1">Assigned Representative</p>
                    {isAdmin ? (
                      <CustomDropdown
                        value={selectedLead.assignedUserId || ''}
                        onChange={(val: string) => {
                          const foundUser = settingsUsers.find((u: any) => u.id === val);
                          setSelectedLead({
                            ...selectedLead,
                            assignedUserId: val || null,
                            assignedUser: foundUser ? foundUser.name : 'Unassigned'
                          });
                        }}
                        options={[
                          { value: '', label: 'Unassigned' },
                          ...salespersonsList.map((u: any) => ({ value: u.id, label: u.name }))
                        ]}
                        variant="card"
                        size="sm"
                        className="w-full"
                      />
                    ) : (
                      <p className="font-medium text-txt-primary mt-0.5">{selectedLead.assignedUser || 'Unassigned'}</p>
                    )}
                  </div>
                  <div>
                    <p className="text-slate-400 font-semibold uppercase text-[10px] mb-1">Category</p>
                    <CustomDropdown
                      value={selectedLead.category || ''}
                      onChange={(val: string) =>
                        setSelectedLead({
                          ...selectedLead,
                          category: val
                        })
                      }
                      options={[
                        { value: '', label: 'Select Category' },
                        ...categories.map((c: string) => ({ value: c, label: c }))
                      ]}
                      placeholder="Select Category"
                      variant="card"
                      size="sm"
                      className="w-full"
                    />
                  </div>
                  <div>
                    <p className="text-slate-400 font-semibold uppercase text-[10px] mb-1">Service Type</p>
                    <CustomDropdown
                      value={selectedLead.serviceType || ''}
                      onChange={(val: string) =>
                        setSelectedLead({
                          ...selectedLead,
                          serviceType: val
                        })
                      }
                      options={[
                        { value: '', label: 'Select Service Type' },
                        { value: 'Service Based', label: 'Service Based' },
                        { value: 'Product Based', label: 'Product Based' }
                      ]}
                      placeholder="Select Service Type"
                      variant="card"
                      size="sm"
                      className="w-full"
                    />
                  </div>
                  <div>
                    <p className="text-slate-400 font-semibold uppercase text-[10px] mb-1">Lead Source</p>
                    <CustomDropdown
                      value={selectedLead.source || ''}
                      onChange={(val: string) =>
                        setSelectedLead({
                          ...selectedLead,
                          source: val
                        })
                      }
                      options={[
                        { value: '', label: 'Select Source' },
                        ...availableSources.map((src: string) => ({ value: src, label: src })),
                        ...(selectedLead.source && !availableSources.includes(selectedLead.source)
                          ? [{ value: selectedLead.source, label: selectedLead.source }]
                          : [])
                      ]}
                      placeholder="Select Source"
                      variant="card"
                      size="sm"
                      className="w-full"
                    />
                  </div>
                  <div>
                    <p className="text-slate-400 font-semibold uppercase text-[10px] mb-1">Deal Value</p>
                    <div className="flex items-start gap-2">
                      <CurrencyDropdown
                        value={selectedLead.currency || 'INR'}
                        onChange={(val: string) =>
                          setSelectedLead({
                            ...selectedLead,
                            currency: val
                          })
                        }
                        size="sm"
                        variant="compact"
                        className="w-[92px] shrink-0"
                      />
                      <input
                        type="number"
                        min="0"
                        value={selectedLead.dealValue ?? 0}
                        onChange={(e) =>
                          setSelectedLead({
                            ...selectedLead,
                            dealValue: Number(e.target.value)
                          })
                        }
                        className="flex-1 min-w-0 border rounded-xl px-3 py-1.5 text-txt-primary bg-white dark:bg-slate-800"
                      />
                    </div>
                  </div>
                </div>
<EmailActivityTimeline
                  leadId={selectedLead.id}
                  email={selectedLead.email}
                  title="Email Activity Timeline"
                />
              </div>
              <div className="border-t border-border-crm pt-4 flex gap-2 shrink-0">
              <button
              disabled={updateLoading}
  onClick={() => {
    
    const newErrors = {
      phone: "",
      linkedinId: ""
    };

    let isValid = true;

    // Validate phone number
    if (
      selectedLead.phone &&
      !/^[6-9]\d{9}$/.test(selectedLead.phone.trim())
    ) {
      newErrors.phone = "Enter a valid 10-digit mobile number";
      isValid = false;
    }

    // Validate LinkedIn profile
    if (!validateLinkedIn(selectedLead.linkedinId || "")) {
      newErrors.linkedinId =
        "Enter a valid personal LinkedIn profile URL";
      isValid = false;
    }

    setEditErrors(newErrors);

    // Stop saving if validation fails
    if (!isValid) return;

    // Save only when all validations pass
    onUpdateLead(selectedLead.id, selectedLead);
    setShowLeadDrawer(false);
  }}
  className="w-full bg-blue-600 hover:bg-blue-700 text-white py-2.5 rounded-xl cursor-pointer font-semibold"
>
  Save Changes
</button>
              </div>
            </div>
          </div>
        )
      }

        {/* Convert Lead Modal removed */}

        {/* Create Lead Modal */}
        {
          showLeadCreateModal && (
            <div className="fixed inset-0 bg-black/40 backdrop-blur-xs flex items-center justify-center p-4 z-50">
              <div className="bg-card border border-border-crm rounded-2xl shadow-2xl p-6 max-w-md w-full text-txt-primary">
                <h4 className="font-bold text-sm tracking-tight mb-4 font-extrabold">Create Enterprise Lead CRM Prospect</h4>
                <form onSubmit={handleLeadSubmit} className="grid grid-cols-2 gap-3 text-xs">
                  <div className="col-span-2">
                    <label className="block text-slate-400 font-semibold mb-1">Contact Name</label>
                    <input
                      type="text" required
                      className="w-full border border-border-crm bg-bg-main rounded-xl px-3 py-2 text-txt-primary bg-white"
                      value={leadForm.contactName}
                      onChange={e =>
                        setLeadForm({
                          ...leadForm,
                          contactName: e.target.value
                        })
                      }
                    />
                    {errors.contactName && (
                      <p className="text-red-500 text-xs mt-1">
                        {errors.contactName}
                      </p>
                    )}
                  </div>
                  <div>
                    <label className="block text-slate-400 font-semibold mb-1">Company</label>
                    <input
                      type="text"
                      className="w-full border border-border-crm bg-bg-main rounded-xl px-3 py-2 text-txt-primary bg-white"
                      value={leadForm.company}
                      onChange={e => setLeadForm({ ...leadForm, company: e.target.value })}
                    />
                    {errors.company && (
                      <p className="text-red-500 text-xs mt-1">
                        {errors.company}
                      </p>
                    )}
                  </div>


                <div>
                  <label className="block text-slate-400 font-semibold mb-1">Email</label>
                  <input
                    type="email"
                    className="w-full border border-border-crm bg-bg-main rounded-xl px-3 py-2 text-txt-primary bg-white"
                    value={leadForm.email}
                    onChange={e => setLeadForm({ ...leadForm, email: e.target.value })}
                  />
                  {errors.email && (
                    <p className="text-red-500 text-xs mt-1">
                      {errors.email}
                    </p>
                  )}
                </div>
                <div>
                  <label className="block text-slate-400 font-semibold mb-1">Phone</label>
                <input
  type="text"
  inputMode="numeric"
  maxLength={10}
  placeholder="Enter 10-digit mobile number"
  className="w-full border border-border-crm bg-bg-main rounded-xl px-3 py-2 text-txt-primary bg-white"
  value={leadForm.phone}
  onChange={e => {
    setLeadForm({
      ...leadForm,
      phone: e.target.value.replace(/\D/g, "").slice(0, 10)
    });
    setErrors(prev => ({ ...prev, phone: "" }));
  }}
/>
                  {errors.phone && (
                    <p className="text-red-500 text-xs mt-1">
                      {errors.phone}
                    </p>
                  )}
                </div>
                <div>
                  <label className="block text-slate-400 font-semibold mb-1">Category</label>
                  <select
                    className="w-full border border-border-crm bg-bg-main rounded-xl px-3 py-2 text-txt-primary bg-white"
                    value={leadForm.category}
                    onChange={e => setLeadForm({ ...leadForm, category: e.target.value })}
                  >
                    <option value="">Select Category</option>
                    {categories.map(c => <option key={c} value={c}>{c}</option>)}
                  </select>
                </div>
                  <div>
                    <label className="block text-slate-400 font-semibold mb-1">Service Type</label>
                    <CustomDropdown
                      value={leadForm.serviceType}
                      onChange={val => setLeadForm({ ...leadForm, serviceType: val })}
                      options={[
                        { value: '', label: 'Select Service Type' },
                        { value: 'Service Based', label: 'Service Based' },
                        { value: 'Product Based', label: 'Product Based' }
                      ]}
                      placeholder="Select Service Type"
                      variant="card"
                      size="md"
                      className="w-full"
                    />
                  </div>
                  <div>
                    <label className="block text-slate-400 font-semibold mb-1">Lead Source</label>
                    <CustomDropdown
                      value={leadForm.source}
                      onChange={val => setLeadForm({ ...leadForm, source: val })}
                      options={[
                        { value: '', label: 'Select Source' },
                        ...availableSources.map((src: string) => ({ value: src, label: src }))
                      ]}
                      placeholder="Select Source"
                      variant="card"
                      size="md"
                      className="w-full"
                    />
                  </div>
                  <div>
                    <label className="block text-slate-400 font-semibold mb-1">Deal Value</label>
                    <div className="flex items-start gap-2">
                      <CurrencyDropdown
                        value={leadForm.currency}
                        onChange={(val: string) => setLeadForm({ ...leadForm, currency: val })}
                        size="md"
                        variant="compact"
                        className="w-[92px] shrink-0"
                      />
                      <input
                        type="number"
                        min="0"
                        className="flex-1 min-w-0 border border-border-crm bg-bg-main rounded-xl px-3 py-2 text-txt-primary bg-white"
                        value={leadForm.dealValue}
                        onChange={e => setLeadForm({ ...leadForm, dealValue: e.target.value })}
                      />
                    </div>
                  </div>
                 <div>
  <label className="block text-slate-400 font-semibold mb-1">
    LinkedIn Profile URL
  </label>

  <input
    type="text"
    placeholder="https://www.linkedin.com/in/username"
    className="w-full border border-border-crm bg-bg-main rounded-xl px-3 py-2 text-txt-primary bg-white"
    value={leadForm.linkedinId || ''}
    onChange={e => {
      setLeadForm({
        ...leadForm,
        linkedinId: e.target.value
      });
      setErrors(prev => ({ ...prev, linkedinId: "" }));
    }}
  />

  {errors.linkedinId && (
    <p className="text-red-500 text-xs mt-1">
      {errors.linkedinId}
    </p>
  )}
</div>
                <div className="col-span-2">
                  <label className="block text-slate-400 font-semibold mb-1">
                    Assigned Sales Executive
                  </label>

                    <input
                      type="text"
                      value={user?.name || ''}
                      readOnly
                      className="w-full border border-border-crm bg-slate-100 rounded-xl px-3 py-2 text-txt-primary"
                    />
                  </div>
                  <div className="col-span-2 flex gap-2 pt-4">
                    <button
                      type="button" onClick={() => setShowLeadCreateModal(false)}
                      className="flex-1 border border-border-crm hover:bg-slate-50 rounded-xl py-2.5 font-semibold cursor-pointer"
                    >
                      Cancel
                    </button>
                    <button
                      type="submit"
                      disabled={createLoading}
                      className="flex-1 bg-primary hover:bg-primary-hover disabled:opacity-50 disabled:cursor-not-allowed text-white rounded-xl py-2.5 font-semibold shadow cursor-pointer flex items-center justify-center gap-2"
                    >
                      {createLoading ? (
                        <>
                          <Loader2 className="w-4 h-4 animate-spin" />
                          <span>Saving...</span>
                        </>
                      ) : (
                        "Save Lead"
                      )}
                    </button>
                  </div>
                </form>
              </div>
            </div>
          )
        }



{/* CRM-360 Calling Screen */}
{callLead && (
  <div
    className="fixed inset-0 z-[100] flex items-center justify-center bg-black/50 backdrop-blur-sm p-4"
    onClick={() => setCallLead(null)}
  >
    <div
      className="bg-card border border-border-crm rounded-2xl shadow-2xl w-full max-w-sm overflow-hidden"
      onClick={(e) => e.stopPropagation()}
    >
      {/* Header */}
      <div className="flex items-center justify-between p-5 border-b border-border-crm">
        <div>
          <h3 className="font-bold text-base text-txt-primary">
            CRM-360 Phone
          </h3>
          <p className="text-xs text-txt-secondary">
            Browser Calling
          </p>
        </div>

        <button
          type="button"
          onClick={() => setCallLead(null)}
          className="p-2 rounded-lg hover:bg-bg-main"
        >
          <X size={18} />
        </button>
      </div>

      {/* Lead Details */}
      <div className="p-5 text-center">
        <div className="w-16 h-16 mx-auto rounded-full bg-green-100 flex items-center justify-center mb-3">
          <Phone size={28} className="text-green-600" />
        </div>

        <h4 className="font-bold text-lg text-txt-primary">
          {callLead.contactName}
        </h4>

        <p className="text-sm text-txt-secondary mt-1">
          {callLead.company || "CRM Contact"}
        </p>

        <input
          type="tel"
          value={String(callLead.phone || "").replace(/[^\d+]/g, "")}
          readOnly
          className="w-full mt-5 text-center text-xl font-semibold bg-bg-main border border-border-crm rounded-xl p-3 text-txt-primary"
        />

        <div className="mt-5 p-3 rounded-xl bg-amber-50 border border-amber-200">
          <p className="text-xs text-amber-700">
            Browser calling is not connected yet. Exotel integration is required to place real calls.
          </p>
        </div>
      </div>

      {/* Actions */}
      <div className="p-5 pt-0">
        <button
          type="button"
          disabled
          title="Available after Exotel integration"
          className="w-full flex items-center justify-center gap-2 py-3 rounded-xl bg-gray-300 text-white font-semibold cursor-not-allowed"
        >
          <Phone size={18} />
          Start Call
        </button>

        <button
          type="button"
          onClick={() => setCallLead(null)}
          className="w-full mt-3 py-2.5 rounded-xl border border-border-crm text-txt-primary font-semibold hover:bg-bg-main"
        >
          Close
        </button>
      </div>
    </div>
  </div>
)}

<AssignConfirmModal
        isOpen={assignModal.isOpen}
        onClose={() => setAssignModal({ isOpen: false, userId: '', userName: '' })}
        title="Assign leads?"
        itemCount={selectedLeadIds.length}
        itemName="leads"
        assigneeName={assignModal.userName}
        loading={assignLoading}
        onConfirm={confirmBulkAssign}
      />

    </div>
    <WhatsAppSendModal
  isOpen={!!waLead}
  onClose={() => setWaLead(null)}
  addToast={addToast}
  recipientName={waLead?.contactName || ""}
  phone={waLead?.phone || ""}
  leadId={waLead?.id}
/>
      <DeleteConfirmModal
        isOpen={!!leadToDelete}
        onClose={() => setLeadToDelete(null)}
        title="Delete lead?"
        itemName={leadToDelete?.customerName || leadToDelete?.contactName}
        loading={deleteLoading}
        onConfirm={async () => {
          if (leadToDelete) {
            setDeleteLoading(true);
            try {
              await onDeleteLead(leadToDelete.id);
              setLeadToDelete(null);
            } finally {
              setDeleteLoading(false);
            }
          }
        }}
      />
    </div >
  );
}


