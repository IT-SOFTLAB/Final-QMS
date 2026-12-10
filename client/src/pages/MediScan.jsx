// ==============================================================================
// MediScan Management Area — QMS
// Isolated Product Management for MediScan Healthcare Organizations
// Integrates with documented MediScan endpoints (/api/main/org, etc.)
// ==============================================================================

import React, { useState, useEffect, useMemo } from 'react';
import {
  Stethoscope,
  Plus,
  Search,
  Filter,
  RefreshCw,
  Building,
  AlertTriangle,
  CreditCard,
  Edit,
  Eye,
  Trash2,
  Calendar,
  Mail,
  Phone,
  Shield,
  Layers,
  EyeOff,
  Lock,
} from 'lucide-react';
import { useQueryClient } from '@tanstack/react-query';
import {
  useMediScanOrganizations,
  useCreateMediScanOrg,
  useUpdateMediScanOrg,
  useAssignMediScanSubscription,
  useDeleteMediScanOrg,
} from '../hooks/useMediScan';
import { useActiveSubscriptionPlans } from '../hooks/useSubscriptions';
import { queryKeys } from '../hooks/queryKeys';
import { mediscanService } from '../services/mediscanService';
import { formatPlanDuration } from '../utils/subscriptionCalculator';
import { useToast } from '../context/ToastContext';
import Skeleton from '../components/common/Skeleton';
import Badge from '../components/common/Badge';
import Modal from '../components/common/Modal';
import Pagination from '../components/common/Pagination';
import Tooltip from '../components/common/Tooltip';

const PAGE_SIZE = 8;

export default function MediScan() {
  const { showSuccess, showError } = useToast();
  const queryClient = useQueryClient();

  // Queries
  const {
    data: organizations = [],
    isLoading: isOrgsLoading,
    isFetching: isOrgsFetching,
    refetch: refetchOrgs,
  } = useMediScanOrganizations();

  const {
    data: activePlans = [],
    isLoading: isPlansLoading,
  } = useActiveSubscriptionPlans();

  const isLoading = (isOrgsLoading && organizations.length === 0) || (isPlansLoading && activePlans.length === 0);

  // Mutations
  const createOrgMutation = useCreateMediScanOrg();
  const updateOrgMutation = useUpdateMediScanOrg();
  const assignPlanMutation = useAssignMediScanSubscription();
  const deleteOrgMutation = useDeleteMediScanOrg();

  const [searchQuery, setSearchQuery] = useState('');
  const [statusFilter, setStatusFilter] = useState('ALL');
  const [currentPage, setCurrentPage] = useState(1);

  // Modals state
  const [isCreateModalOpen, setIsCreateModalOpen] = useState(false);
  const [isEditModalOpen, setIsEditModalOpen] = useState(false);
  const [editingOrg, setEditingOrg] = useState(null);
  const [isFetchingEditDetails, setIsFetchingEditDetails] = useState(false);
  const [selectedOrg, setSelectedOrg] = useState(null);
  const [liveSubscription, setLiveSubscription] = useState(null);
  const [isDetailModalOpen, setIsDetailModalOpen] = useState(false);
  const [isAssignPlanModalOpen, setIsAssignPlanModalOpen] = useState(false);
  const [deletingOrg, setDeletingOrg] = useState(null);
  const [deleteConfirmationText, setDeleteConfirmationText] = useState('');
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [showCreatePassword, setShowCreatePassword] = useState(false);
  const [showEditPassword, setShowEditPassword] = useState(false);

  // Form states
  const initialEditForm = {
    doctorName: '',
    orgEmail: '',
    doctorWebName: '',
    description: '',
    orgType: 'HOSPITAL',
    businessType: 'private_limited',
    planId: '',
    phone: '',
    adminPassword: '',
  };
  const [editForm, setEditForm] = useState(initialEditForm);

  // Form states
  const initialOrgForm = {
    doctorName: '',
    orgEmail: '',
    adminPassword: '',
    doctorWebName: '',
    phone: '',
    planId: '',
    orgType: 'HOSPITAL',
    businessType: 'private_limited',
    description: '',
  };
  const [newOrgForm, setNewOrgForm] = useState(initialOrgForm);

  const [assignPlanForm, setAssignPlanForm] = useState({
    planId: '',
    validityMonths: '12',
  });

  // Automatically select first active plan when plans load if not already set
  useEffect(() => {
    if (activePlans.length > 0 && !newOrgForm.planId) {
      setNewOrgForm((prev) => ({ ...prev, planId: activePlans[0].id }));
    }
  }, [activePlans, newOrgForm.planId]);

  const filteredOrgs = useMemo(() => {
    return organizations.filter((org) => {
      const name = org.name || org.doctorWebName || '';
      const email = org.email || org.orgEmail || '';
      const matchesSearch =
        !searchQuery ||
        name.toLowerCase().includes(searchQuery.toLowerCase()) ||
        email.toLowerCase().includes(searchQuery.toLowerCase());

      const matchesStatus =
        statusFilter === 'ALL' ||
        (org.status && org.status.toUpperCase() === statusFilter.toUpperCase());

      return matchesSearch && matchesStatus;
    });
  }, [organizations, searchQuery, statusFilter]);

  const totalPages = Math.max(1, Math.ceil(filteredOrgs.length / PAGE_SIZE));

  useEffect(() => {
    setCurrentPage(1);
  }, [searchQuery, statusFilter]);

  useEffect(() => {
    if (currentPage > totalPages) {
      setCurrentPage(totalPages);
    }
  }, [currentPage, totalPages]);

  const paginatedOrgs = useMemo(() => {
    const start = (currentPage - 1) * PAGE_SIZE;
    return filteredOrgs.slice(start, start + PAGE_SIZE);
  }, [filteredOrgs, currentPage]);

  // Handle organization name input and auto-generate web slug
  const handleNameChange = (val) => {
    const slug = val
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-+|-+$/g, '')
      .slice(0, 30);

    setNewOrgForm((prev) => ({
      ...prev,
      doctorName: val,
      doctorWebName: prev.doctorWebName === '' || prev.doctorWebName === slug.slice(0, -1) ? slug : prev.doctorWebName,
    }));
  };

  const handleCreateSubmit = async (e) => {
    e.preventDefault();
    if (!newOrgForm.doctorName.trim() || !newOrgForm.orgEmail.trim() || !newOrgForm.phone.trim()) {
      showError('Please provide Doctor/Admin Name, Admin Email, and Phone Number.');
      return;
    }

    if (!newOrgForm.adminPassword || newOrgForm.adminPassword.length < 6) {
      showError('Admin Password is required and must be at least 6 characters.');
      return;
    }

    if (!newOrgForm.doctorWebName.trim() || newOrgForm.doctorWebName.trim().length < 4) {
      showError('Organization Web Name / Slug must be at least 4 characters.');
      return;
    }

    if (!newOrgForm.planId) {
      showError('Please select a Subscription Plan.');
      return;
    }

    setIsSubmitting(true);
    try {
      await createOrgMutation.mutateAsync(newOrgForm);
      showSuccess(`MediScan organization '${newOrgForm.doctorWebName}' created successfully.`);
      setIsCreateModalOpen(false);
      setNewOrgForm(initialOrgForm);
    } catch (err) {
      showError(err.message || 'Failed to create organization in MediScan.');
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleOpenDetailModal = async (org) => {
    setSelectedOrg(org);
    setLiveSubscription(null);
    setIsDetailModalOpen(true);

    const webName = org.doctorWebName || org.name;
    if (webName) {
      try {
        const [subData, details] = await Promise.allSettled([
          queryClient.fetchQuery({
            queryKey: queryKeys.mediscan.subscription(webName),
            queryFn: () => mediscanService.getOrganizationSubscription(webName),
          }),
          queryClient.fetchQuery({
            queryKey: queryKeys.mediscan.organization(webName),
            queryFn: () => mediscanService.getOrganizationByName(webName),
          }),
        ]);
        if (subData.status === 'fulfilled' && subData.value) {
          setLiveSubscription(subData.value);
        }
        if (details.status === 'fulfilled' && details.value) {
          setSelectedOrg((prev) => ({ ...prev, ...details.value }));
        }
      } catch (err) {
        console.warn('[MediScan Live Sub Fetch]:', err.message);
      }
    }
  };

  const handleOpenAssignPlanModal = (org) => {
    setSelectedOrg(org);
    const matchedPlan = activePlans.find(
      (p) =>
        (org.planId && (p.mediscanPlanId === org.planId || p.id === org.planId)) ||
        (org.planName && p.name && p.name.trim().toLowerCase() === org.planName.trim().toLowerCase())
    );
    setAssignPlanForm({
      planId: matchedPlan ? matchedPlan.id : (activePlans[0]?.id || ''),
      validityMonths: '12',
    });
    setIsAssignPlanModalOpen(true);
  };

  const handleDeleteSubmit = async () => {
    if (!deletingOrg) return;
    const requiredConfirmation = deletingOrg.doctorWebName || deletingOrg.name;

    if (deleteConfirmationText.trim().toLowerCase() !== requiredConfirmation.toLowerCase()) {
      showError(`Please type '${requiredConfirmation}' to confirm deletion.`);
      return;
    }

    setIsSubmitting(true);
    try {
      await deleteOrgMutation.mutateAsync(requiredConfirmation);
      showSuccess(`Organization '${requiredConfirmation}' deleted from MediScan successfully.`);
      setDeletingOrg(null);
      setDeleteConfirmationText('');
    } catch (err) {
      showError(err.message || 'Failed to delete organization from MediScan.');
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleOpenEditModal = async (org) => {
    setSelectedOrg(org);
    setEditingOrg(org);
    setIsEditModalOpen(true);

    // Identify current plan from active plans
    const matchedPlan = activePlans.find(
      (p) =>
        (org.planId && (p.mediscanPlanId === org.planId || p.id === org.planId)) ||
        (org.planName && p.name && p.name.trim().toLowerCase() === org.planName.trim().toLowerCase())
    );

    const initialValues = {
      doctorName: org.name || org.doctorName || '',
      orgEmail: org.email || org.orgEmail || '',
      doctorWebName: org.doctorWebName || org.name || '',
      description: org.description || '',
      orgType: org.orgType || 'HOSPITAL',
      businessType: org.businessType || 'private_limited',
      phone: org.phone || '',
      planId: matchedPlan ? matchedPlan.id : (org.planId || (activePlans[0]?.id || '')),
    };
    setEditForm(initialValues);

    // Fetch full, authoritative organization details from MediScan API
    const webName = org.doctorWebName || org.name;
    if (webName) {
      setIsFetchingEditDetails(true);
      try {
        const singleData = await queryClient.fetchQuery({
          queryKey: queryKeys.mediscan.organization(webName),
          queryFn: () => mediscanService.getOrganizationByName(webName),
        });
        if (singleData) {
          const freshPlan = activePlans.find(
            (p) =>
              (singleData.planId && (p.mediscanPlanId === singleData.planId || p.id === singleData.planId)) ||
              (singleData.plan && p.name && p.name.trim().toLowerCase() === singleData.plan.trim().toLowerCase())
          );
          setEditForm((prev) => ({
            ...prev,
            doctorName: singleData.name || singleData.doctorName || prev.doctorName,
            orgEmail: singleData.orgEmail || singleData.email || prev.orgEmail,
            doctorWebName: singleData.doctorWebName || prev.doctorWebName,
            description: singleData.description !== undefined ? singleData.description : prev.description,
            orgType: singleData.orgType || prev.orgType,
            businessType: singleData.businessType || prev.businessType,
            phone: singleData.phone || prev.phone,
            planId: freshPlan ? freshPlan.id : (singleData.planId || prev.planId),
          }));
        }
      } catch (err) {
        console.warn('[MediScan Single Org Fetch Notice]:', err.message);
      } finally {
        setIsFetchingEditDetails(false);
      }
    }
  };

  const handleEditSubmit = async (e) => {
    if (e && e.preventDefault) e.preventDefault();
    if (!editingOrg) return;

    const orgName = editingOrg.doctorWebName || editingOrg.name;
    if (!orgName) {
      showError('Unable to identify organization name.');
      return;
    }

    if (!editForm.doctorName.trim()) {
      showError('Doctor / Administrator Name is required.');
      return;
    }

    if (!editForm.orgEmail.trim() || !editForm.orgEmail.includes('@')) {
      showError('A valid organization email address is required.');
      return;
    }

    const trimmedPhone = editForm.phone.trim();
    if (trimmedPhone && trimmedPhone.replace(/\D/g, '').length < 10) {
      showError('Contact Phone number must contain at least 10 digits.');
      return;
    }

    if (editForm.adminPassword && editForm.adminPassword.length < 6) {
      showError('New Admin Password must be at least 6 characters.');
      return;
    }

    setIsSubmitting(true);
    try {
      const payload = {
        doctorName: editForm.doctorName.trim(),
        orgEmail: editForm.orgEmail.trim(),
        description: editForm.description ? editForm.description.trim() : '',
        orgType: editForm.orgType,
        businessType: editForm.businessType,
        ...(trimmedPhone ? { phone: trimmedPhone } : {}),
        ...(editForm.planId ? { planId: editForm.planId } : {}),
        ...(editForm.adminPassword ? { adminPassword: editForm.adminPassword } : {}),
      };

      await updateOrgMutation.mutateAsync({ orgName, payload });
      showSuccess(`Organization '${orgName}' updated successfully.`);
      setIsEditModalOpen(false);
      setEditingOrg(null);
    } catch (err) {
      showError(err.message || 'Failed to update organization.');
      // Retain form values on failure as required
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleAssignPlanSubmit = async (e) => {
    e.preventDefault();
    if (!selectedOrg) return;

    const orgName = selectedOrg.doctorWebName || selectedOrg.name;
    if (!orgName) {
      showError('Unable to determine organization name for plan assignment.');
      return;
    }

    if (!assignPlanForm.planId) {
      showError('Please select a subscription plan.');
      return;
    }

    setIsSubmitting(true);
    try {
      await assignPlanMutation.mutateAsync({ orgName, planId: assignPlanForm.planId });
      showSuccess(`Subscription plan assigned to '${orgName}' successfully.`);
      setIsAssignPlanModalOpen(false);
    } catch (err) {
      showError(err.message || 'Failed to assign plan.');
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <div>
      {/* Page Header */}
      <div className="page-header">
        <div>
          <div style={{ display: 'flex', alignItems: 'center', gap: '0.75rem', marginBottom: '0.25rem' }}>
            <div
              style={{
                width: '32px',
                height: '32px',
                borderRadius: '8px',
                backgroundColor: 'var(--status-success-bg)',
                border: '1px solid var(--status-success-border)',
                color: 'var(--status-success-text)',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
              }}
            >
              <Stethoscope size={18} />
            </div>
            <h2 className="page-title">MediScan Organizations</h2>
          </div>
          <p className="page-description">
            Manage MediScan healthcare organizations, provision tenant workspaces, and monitor subscription validity.
          </p>
        </div>

        <div className="page-header-actions" style={{ display: 'flex', gap: '0.75rem', alignItems: 'center' }}>
          <button
            type="button"
            className="btn btn-secondary btn-sm"
            onClick={() => refetchOrgs()}
            disabled={isLoading || isOrgsFetching}
          >
            <RefreshCw size={14} className={(isLoading || isOrgsFetching) ? 'spinner' : ''} />
            {(isLoading || isOrgsFetching) ? 'Refreshing...' : 'Refresh'}
          </button>
          <button
            type="button"
            className="btn btn-mediscan"
            onClick={() => setIsCreateModalOpen(true)}
            id="create-mediscan-org-btn"
          >
            <Plus size={16} />
            Create Organization
          </button>
        </div>
      </div>

      {/* Search & Filter Bar */}
      <div
        className="card filter-bar"
        style={{
          padding: '1rem',
          marginBottom: '1.5rem',
        }}
      >
        <div className="search-input-wrapper">
          <div
            style={{
              position: 'absolute',
              left: '0.75rem',
              top: '50%',
              transform: 'translateY(-50%)',
              color: 'var(--text-secondary)',
              pointerEvents: 'none',
            }}
          >
            <Search size={16} />
          </div>
          <input
            type="text"
            className="form-input"
            style={{ paddingLeft: '2.25rem' }}
            placeholder="Search MediScan organizations by web name or email..."
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
          />
        </div>

        <div style={{ display: 'flex', alignItems: 'center', gap: '0.75rem' }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', fontSize: '0.875rem', color: 'var(--text-secondary)' }}>
            <Filter size={15} />
            <span>Status:</span>
          </div>
          <select
            className="form-select"
            style={{ width: 'auto', padding: '0.5rem 2rem 0.5rem 0.75rem' }}
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value)}
          >
            <option value="ALL">All Statuses</option>
            <option value="ACTIVE">Active</option>
            <option value="INACTIVE">Inactive</option>
          </select>
        </div>
      </div>

      {/* Organizations Table / State View */}
      {isLoading ? (
        <div className="card" style={{ padding: '2rem' }}>
          <Skeleton height="2.5rem" style={{ marginBottom: '1rem' }} />
          <Skeleton height="2rem" style={{ marginBottom: '0.75rem' }} />
          <Skeleton height="2rem" style={{ marginBottom: '0.75rem' }} />
          <Skeleton height="2rem" />
        </div>
      ) : filteredOrgs.length > 0 ? (
        <>
        <div className="table-container">
          <table className="table">
            <thead>
              <tr>
                <th>Organization / Slug</th>
                <th>Email</th>
                <th>Phone Number</th>
                <th>Subscription Plan</th>
                <th>Validity Period</th>
                <th style={{ textAlign: 'right' }}>Actions</th>
              </tr>
            </thead>
            <tbody>
              {paginatedOrgs.map((org) => (
                <tr key={org.id || org.doctorWebName}>
                  <td>
                    <div style={{ fontWeight: 600, color: 'var(--text-primary)' }}>{org.doctorWebName || org.name}</div>
                    <div style={{ fontSize: '0.75rem', color: 'var(--text-secondary)' }}>
                      Type: {org.orgType || 'HOSPITAL'} &bull; {org.businessType || 'individual'}
                    </div>
                  </td>
                  <td style={{ maxWidth: '240px' }}>
                    <div
                      title={org.email || ''}
                      style={{
                        fontSize: '0.8125rem',
                        color: 'var(--text-primary)',
                        overflow: 'hidden',
                        textOverflow: 'ellipsis',
                        whiteSpace: 'nowrap',
                      }}
                    >
                      {org.email || '—'}
                    </div>
                  </td>
                  <td style={{ whiteSpace: 'nowrap' }}>
                    <div style={{ fontSize: '0.8125rem', color: 'var(--text-secondary)', fontFamily: 'monospace' }}>
                      {org.phone || '—'}
                    </div>
                  </td>
                  <td>
                    <div style={{ fontWeight: 500, color: 'var(--teal-primary)' }}>
                      {org.planName || 'Standard Medical'}
                    </div>
                    {org.planPrice !== null && org.planPrice !== undefined && (
                      <div style={{ fontSize: '0.75rem', color: 'var(--text-secondary)' }}>
                        ₹ {Number(org.planPrice).toFixed(2)}
                      </div>
                    )}
                  </td>
                  <td style={{ whiteSpace: 'nowrap' }}>
                    <div style={{ fontSize: '0.8125rem', color: 'var(--text-secondary)' }}>
                      {org.validUntil || 'Active'}
                    </div>
                  </td>
                  <td style={{ textAlign: 'right' }}>
                    <div style={{ display: 'inline-flex', alignItems: 'center', gap: '0.375rem', justifyContent: 'flex-end', flexWrap: 'nowrap' }}>
                      <Tooltip content="View Details">
                        <button
                          type="button"
                          className="btn btn-secondary btn-sm"
                          onClick={() => handleOpenDetailModal(org)}
                          style={{ padding: '0.375rem 0.5rem' }}
                        >
                          <Eye size={14} />
                        </button>
                      </Tooltip>
                      <Tooltip content="Assign / Renew Plan">
                        <button
                          type="button"
                          className="btn btn-secondary btn-sm"
                          onClick={() => handleOpenAssignPlanModal(org)}
                          style={{ padding: '0.375rem 0.5rem' }}
                        >
                          <CreditCard size={14} />
                        </button>
                      </Tooltip>
                      <Tooltip content="Edit Organization">
                        <button
                          type="button"
                          className="btn btn-secondary btn-sm"
                          onClick={() => handleOpenEditModal(org)}
                          style={{ padding: '0.375rem 0.5rem' }}
                        >
                          <Edit size={14} />
                        </button>
                      </Tooltip>
                      <Tooltip content="Delete Organization">
                        <button
                          type="button"
                          className="btn btn-outline btn-sm"
                          style={{ color: '#ef4444', borderColor: '#fca5a5', padding: '0.375rem 0.5rem' }}
                          onClick={() => {
                            setDeletingOrg(org);
                            setDeleteConfirmationText('');
                          }}
                        >
                          <Trash2 size={14} />
                        </button>
                      </Tooltip>
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <Pagination
          currentPage={currentPage}
          totalItems={filteredOrgs.length}
          pageSize={PAGE_SIZE}
          onPageChange={setCurrentPage}
        />
        </>
      ) : (
        /* Empty / Integration Pending State */
        <div
          className="card"
          style={{
            padding: '3.5rem 2rem',
            textAlign: 'center',
            display: 'flex',
            flexDirection: 'column',
            alignItems: 'center',
            justifyContent: 'center',
          }}
        >
          <div
            style={{
              width: '56px',
              height: '56px',
              borderRadius: '16px',
              backgroundColor: '#f0fdf4',
              color: '#059669',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              marginBottom: '1rem',
            }}
          >
            <Building size={28} />
          </div>

          <h3 style={{ fontSize: '1.125rem', fontWeight: 600, color: '#0f172a', marginBottom: '0.35rem' }}>
            No MediScan Organizations Found
          </h3>

          <p
            style={{
              color: '#64748b',
              fontSize: '0.875rem',
              maxWidth: '520px',
              lineHeight: 1.5,
              marginBottom: '1.5rem',
            }}
          >
            No organizations matched the selected query. Create your first MediScan organization using the button below.
          </p>

          <button
            type="button"
            className="btn btn-mediscan"
            onClick={() => setIsCreateModalOpen(true)}
          >
            <Plus size={16} />
            Create Organization
          </button>
        </div>
      )}

      {/* Modal: Create MediScan Organization */}
      <Modal
        isOpen={isCreateModalOpen}
        onClose={() => setIsCreateModalOpen(false)}
        title="Create MediScan Organization"
        footer={
          <>
            <button
              type="button"
              className="btn btn-secondary"
              onClick={() => setIsCreateModalOpen(false)}
              disabled={isSubmitting}
            >
              Cancel
            </button>
            <button
              type="button"
              className="btn btn-mediscan"
              onClick={handleCreateSubmit}
              disabled={isSubmitting}
            >
              {isSubmitting ? 'Creating...' : 'Create Organization'}
            </button>
          </>
        }
      >
        <form onSubmit={handleCreateSubmit}>
          <div className="form-group">
            <label className="form-label">Doctor / Administrator Full Name *</label>
            <input
              type="text"
              className="form-input"
              placeholder="e.g. Dr. Rajesh Sharma"
              value={newOrgForm.doctorName}
              onChange={(e) => handleNameChange(e.target.value)}
              required
            />
          </div>

          <div className="form-grid-2">
            <div className="form-group">
              <label className="form-label">Organization Web Name / Slug *</label>
              <input
                type="text"
                className="form-input"
                placeholder="e.g. apollo-health"
                value={newOrgForm.doctorWebName}
                onChange={(e) => setNewOrgForm({ ...newOrgForm, doctorWebName: e.target.value.toLowerCase().replace(/\s+/g, '-') })}
                required
              />
              <div className="form-help">Unique identifier (min 4 chars) used in MediScan URLs.</div>
            </div>

            <div className="form-group">
              <label className="form-label">Contact Phone Number *</label>
              <input
                type="tel"
                className="form-input"
                placeholder="+919876543210"
                value={newOrgForm.phone}
                onChange={(e) => setNewOrgForm({ ...newOrgForm, phone: e.target.value })}
                required
              />
              <div className="form-help">Include country code (e.g. +91).</div>
            </div>
          </div>

          <div className="form-grid-2">
            <div className="form-group">
              <label className="form-label">Admin / Organization Email *</label>
              <input
                type="email"
                className="form-input"
                placeholder="admin@apollohealth.org"
                value={newOrgForm.orgEmail}
                onChange={(e) => setNewOrgForm({ ...newOrgForm, orgEmail: e.target.value })}
                required
              />
              <div className="form-help">Used by the Organization Admin to log in to MediScan.</div>
            </div>

            <div className="form-group">
              <label className="form-label">Admin Password *</label>
              <div style={{ position: 'relative' }}>
                <input
                  type={showCreatePassword ? 'text' : 'password'}
                  className="form-input"
                  style={{ paddingRight: '2.5rem' }}
                  placeholder="Min 6 characters"
                  value={newOrgForm.adminPassword}
                  onChange={(e) => setNewOrgForm({ ...newOrgForm, adminPassword: e.target.value })}
                  minLength={6}
                  required
                />
                <button
                  type="button"
                  onClick={() => setShowCreatePassword((p) => !p)}
                  aria-label={showCreatePassword ? 'Hide password' : 'Show password'}
                  style={{
                    position: 'absolute',
                    right: '0.625rem',
                    top: '50%',
                    transform: 'translateY(-50%)',
                    background: 'transparent',
                    border: 'none',
                    cursor: 'pointer',
                    color: '#64748b',
                    display: 'flex',
                    alignItems: 'center',
                  }}
                >
                  {showCreatePassword ? <EyeOff size={16} /> : <Eye size={16} />}
                </button>
              </div>
              <div className="form-help">Minimum 6 characters. Securely hashed on MediScan.</div>
            </div>
          </div>

          <div className="form-grid-2">
            <div className="form-group">
              <label className="form-label">Organization Type</label>
              <select
                className="form-select"
                value={newOrgForm.orgType}
                onChange={(e) => setNewOrgForm({ ...newOrgForm, orgType: e.target.value })}
              >
                <option value="HOSPITAL">Hospital</option>
                <option value="OTHER">Other Healthcare Facility</option>
              </select>
            </div>

            <div className="form-group">
              <label className="form-label">Business Legal Type</label>
              <select
                className="form-select"
                value={newOrgForm.businessType}
                onChange={(e) => setNewOrgForm({ ...newOrgForm, businessType: e.target.value })}
              >
                <option value="private_limited">Private Limited Company</option>
                <option value="proprietorship">Proprietorship</option>
                <option value="partnership">Partnership</option>
                <option value="llp">Limited Liability Partnership</option>
                <option value="individual">Individual</option>
                <option value="trust">Trust</option>
                <option value="society">Society</option>
                <option value="other">Other</option>
              </select>
            </div>
          </div>

          <div className="form-group">
            <label className="form-label">Subscription Plan *</label>
            <select
              className="form-select"
              value={newOrgForm.planId}
              onChange={(e) => setNewOrgForm({ ...newOrgForm, planId: e.target.value })}
              required
            >
              <option value="">Select a common subscription plan...</option>
              {activePlans.map((plan) => (
                <option key={plan.id} value={plan.id}>
                  {plan.name} — ₹ {Number(plan.price).toFixed(2)} ({formatPlanDuration(plan.validityDuration, plan.billingPeriodUnit || 'Month')})
                </option>
              ))}
            </select>
            <div className="form-help">
              Select an active plan. Subscription validity will be calculated automatically.
            </div>
          </div>

          <div className="form-group">
            <label className="form-label">Short Description (Optional, max 20 characters)</label>
            <input
              type="text"
              maxLength={20}
              className="form-input"
              placeholder="e.g. Cardiology Clinic"
              value={newOrgForm.description}
              onChange={(e) => setNewOrgForm({ ...newOrgForm, description: e.target.value })}
            />
          </div>
        </form>
      </Modal>

      {/* Modal: View Details */}
      <Modal
        isOpen={isDetailModalOpen}
        onClose={() => setIsDetailModalOpen(false)}
        title={selectedOrg?.doctorWebName || selectedOrg?.name || 'Organization Details'}
        footer={
          <button
            type="button"
            className="btn btn-secondary"
            onClick={() => setIsDetailModalOpen(false)}
          >
            Close
          </button>
        }
      >
        {selectedOrg && (
          <div style={{ display: 'flex', flexDirection: 'column', gap: '1rem', fontSize: '0.875rem' }}>
            <div className="modal-detail-grid">
              <div>
                <span style={{ color: '#64748b' }}>Web Name / Slug:</span>
                <div style={{ fontWeight: 600, marginTop: '2px' }}>{selectedOrg.doctorWebName || selectedOrg.name}</div>
              </div>
              <div>
                <span style={{ color: '#64748b' }}>Doctor / Admin:</span>
                <div style={{ fontWeight: 600, marginTop: '2px' }}>{selectedOrg.doctorName || selectedOrg.name || 'N/A'}</div>
              </div>
            </div>

            <div className="modal-detail-grid">
              <div>
                <span style={{ color: '#64748b' }}>Organization Email:</span>
                <div style={{ fontWeight: 500, marginTop: '2px' }}>{selectedOrg.email || selectedOrg.orgEmail}</div>
              </div>
              <div>
                <span style={{ color: '#64748b' }}>Phone:</span>
                <div style={{ fontWeight: 500, marginTop: '2px' }}>{selectedOrg.phone || 'N/A'}</div>
              </div>
            </div>

            <div className="modal-detail-grid">
              <div>
                <span style={{ color: '#64748b' }}>Type / Business:</span>
                <div style={{ fontWeight: 500, marginTop: '2px' }}>
                  {selectedOrg.orgType || 'HOSPITAL'} &bull; {selectedOrg.businessType || 'private_limited'}
                </div>
              </div>
              <div>
                <span style={{ color: '#64748b' }}>Status:</span>
                <div style={{ marginTop: '4px' }}>
                  <Badge variant={(selectedOrg.status === 'ACTIVE' || selectedOrg.enabled === true) ? 'success' : 'neutral'}>
                    {(selectedOrg.status === 'ACTIVE' || selectedOrg.enabled === true) ? 'ACTIVE' : 'INACTIVE'}
                  </Badge>
                </div>
              </div>
            </div>

            {selectedOrg.description && (
              <div>
                <span style={{ color: '#64748b' }}>Description:</span>
                <div style={{ marginTop: '2px', color: '#334155' }}>{selectedOrg.description}</div>
              </div>
            )}

            <div style={{ backgroundColor: '#f8fafc', padding: '0.75rem', borderRadius: '8px', border: '1px solid #e2e8f0' }}>
              <div style={{ fontWeight: 600, color: '#0f172a', marginBottom: '0.35rem' }}>
                Subscription Plan Details
              </div>
              <div style={{ color: '#059669', fontWeight: 600 }}>
                {selectedOrg.planName || 'Standard Medical'}
              </div>
              {selectedOrg.planPrice !== null && selectedOrg.planPrice !== undefined && (
                <div style={{ fontSize: '0.8125rem', color: '#64748b', marginTop: '2px' }}>
                  Price: ₹ {Number(selectedOrg.planPrice).toFixed(2)}
                </div>
              )}
              {selectedOrg.validUntil && (
                <div style={{ fontSize: '0.8125rem', color: '#475569', marginTop: '2px' }}>
                  Validity: {selectedOrg.validUntil}
                </div>
              )}
            </div>

            {liveSubscription && (
              <div style={{ backgroundColor: '#f0fdf4', padding: '0.75rem', borderRadius: '8px', border: '1px solid #bbf7d0' }}>
                <div style={{ fontWeight: 600, color: '#166534', marginBottom: '0.25rem' }}>
                  Live MediScan Service Entitlement
                </div>
                <div style={{ fontSize: '0.8125rem', color: '#166534' }}>
                  Service Period: {new Date(liveSubscription.serviceStartDate).toLocaleDateString()} to {new Date(liveSubscription.serviceEndDate).toLocaleDateString()}
                </div>
              </div>
            )}
          </div>
        )}
      </Modal>

      {/* Modal: Assign / Renew Subscription Plan */}
      <Modal
        isOpen={isAssignPlanModalOpen}
        onClose={() => setIsAssignPlanModalOpen(false)}
        title={`Assign / Renew Plan — ${selectedOrg?.doctorWebName || selectedOrg?.name || ''}`}
        footer={
          <>
            <button
              type="button"
              className="btn btn-secondary"
              onClick={() => setIsAssignPlanModalOpen(false)}
              disabled={isSubmitting}
            >
              Cancel
            </button>
            <button
              type="button"
              className="btn btn-mediscan"
              onClick={handleAssignPlanSubmit}
              disabled={isSubmitting || !assignPlanForm.planId}
            >
              {isSubmitting ? 'Assigning...' : 'Assign Plan'}
            </button>
          </>
        }
      >
        <form onSubmit={handleAssignPlanSubmit}>
          <p style={{ fontSize: '0.875rem', color: '#475569', marginBottom: '1rem' }}>
            Assign or renew a subscription plan for <strong>{selectedOrg?.doctorWebName || selectedOrg?.name}</strong> from the central QMS plan catalog.
          </p>

          <div className="form-group">
            <label className="form-label">Subscription Plan *</label>
            <select
              className="form-select"
              value={assignPlanForm.planId}
              onChange={(e) => setAssignPlanForm({ ...assignPlanForm, planId: e.target.value })}
              required
              disabled={isSubmitting}
            >
              <option value="">Select a subscription plan...</option>
              {activePlans.map((plan) => (
                <option key={plan.id} value={plan.id}>
                  {plan.name} — ₹{Number(plan.price).toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })} ({formatPlanDuration(plan.validityDuration, plan.billingPeriodUnit || 'Month')})
                </option>
              ))}
            </select>
            <div className="form-help" style={{ marginTop: '0.375rem', color: '#64748b' }}>
              Validity duration will be calculated automatically based on the selected plan duration.
            </div>
          </div>
        </form>
      </Modal>

      {/* Modal: Explicit Confirmation for Destructive Organization Deletion */}
      <Modal
        isOpen={Boolean(deletingOrg)}
        onClose={() => setDeletingOrg(null)}
        title="Confirm Organization Deletion (Destructive)"
        footer={
          <>
            <button
              type="button"
              className="btn btn-secondary"
              onClick={() => setDeletingOrg(null)}
              disabled={isSubmitting}
            >
              Cancel
            </button>
            <button
              type="button"
              className="btn btn-danger"
              style={{ backgroundColor: '#dc2626', color: '#ffffff', borderColor: '#b91c1c' }}
              onClick={handleDeleteSubmit}
              disabled={
                isSubmitting ||
                deleteConfirmationText.trim().toLowerCase() !==
                  (deletingOrg?.doctorWebName || deletingOrg?.name || '').toLowerCase()
              }
            >
              {isSubmitting ? 'Deleting...' : 'Permanently Delete'}
            </button>
          </>
        }
      >
        <div style={{ fontSize: '0.875rem' }}>
          <div
            style={{
              backgroundColor: 'var(--status-danger-bg)',
              border: '1px solid var(--status-danger-border)',
              borderRadius: '8px',
              padding: '0.75rem 1rem',
              color: 'var(--status-danger-text)',
              marginBottom: '1rem',
            }}
          >
            ⚠️ <strong>Destructive Action:</strong> Deleting an organization in MediScan permanently removes all its users, appointments, transactions, and linked tenant data. This action cannot be undone.
          </div>

          <p style={{ marginBottom: '0.75rem', color: 'var(--text-secondary)' }}>
            To confirm deletion, please type the organization web name{' '}
            <strong style={{ color: 'var(--text-primary)' }}>{deletingOrg?.doctorWebName || deletingOrg?.name}</strong> below:
          </p>

          <input
            type="text"
            className="form-input"
            placeholder={deletingOrg?.doctorWebName || deletingOrg?.name}
            value={deleteConfirmationText}
            onChange={(e) => setDeleteConfirmationText(e.target.value)}
            autoFocus
          />
        </div>
      </Modal>

      {/* Modal: Edit Organization */}
      <Modal
        isOpen={isEditModalOpen}
        onClose={() => {
          if (!isSubmitting) {
            setIsEditModalOpen(false);
            setEditingOrg(null);
          }
        }}
        title="Edit Organization"
        maxWidth="580px"
        footer={
          <>
            <button
              type="button"
              className="btn btn-secondary"
              onClick={() => {
                setIsEditModalOpen(false);
                setEditingOrg(null);
              }}
              disabled={isSubmitting}
            >
              Cancel
            </button>
            <button
              type="button"
              className="btn btn-mediscan"
              onClick={handleEditSubmit}
              disabled={isSubmitting || isFetchingEditDetails}
            >
              {isSubmitting ? 'Updating...' : 'Update Organization'}
            </button>
          </>
        }
      >
        <div style={{ marginBottom: '1.25rem' }}>
          <p style={{ margin: 0, fontSize: '0.875rem', color: 'var(--text-secondary)', fontWeight: 500 }}>
            Update organization details for{' '}
            <strong style={{ color: 'var(--text-primary)' }}>{editingOrg?.doctorWebName || editingOrg?.name}</strong>.
          </p>
        </div>

        {isFetchingEditDetails && (
          <div
            style={{
              padding: '0.5rem 0.75rem',
              marginBottom: '1rem',
              backgroundColor: 'var(--bg-surface-alt)',
              border: '1px solid var(--border-default)',
              borderRadius: '6px',
              fontSize: '0.8125rem',
              color: 'var(--text-secondary)',
              display: 'flex',
              alignItems: 'center',
              gap: '0.5rem',
            }}
          >
            <RefreshCw size={14} className="animate-spin" />
            Loading latest organization details from MediScan...
          </div>
        )}

        <form onSubmit={handleEditSubmit}>
          <div className="form-group">
            <label className="form-label">Doctor Name *</label>
            <input
              type="text"
              className="form-input"
              placeholder="e.g. Dr. Rajesh Sharma"
              value={editForm.doctorName}
              onChange={(e) => setEditForm({ ...editForm, doctorName: e.target.value })}
              required
              disabled={isSubmitting}
            />
          </div>

          <div className="form-group">
            <label className="form-label">Admin / Org Email *</label>
            <input
              type="email"
              className="form-input"
              placeholder="admin@hospital.org"
              value={editForm.orgEmail}
              onChange={(e) => setEditForm({ ...editForm, orgEmail: e.target.value })}
              required
              disabled={isSubmitting}
            />
          </div>

          <div className="form-group">
            <label className="form-label">New Admin Password (Optional)</label>
            <div style={{ position: 'relative' }}>
              <input
                type={showEditPassword ? 'text' : 'password'}
                className="form-input"
                style={{ paddingRight: '2.5rem' }}
                placeholder="Leave blank to keep existing password"
                value={editForm.adminPassword}
                onChange={(e) => setEditForm({ ...editForm, adminPassword: e.target.value })}
                disabled={isSubmitting}
              />
              <button
                type="button"
                onClick={() => setShowEditPassword((p) => !p)}
                aria-label={showEditPassword ? 'Hide password' : 'Show password'}
                style={{
                  position: 'absolute',
                  right: '0.625rem',
                  top: '50%',
                  transform: 'translateY(-50%)',
                  background: 'transparent',
                  border: 'none',
                  cursor: 'pointer',
                  color: '#64748b',
                  display: 'flex',
                  alignItems: 'center',
                }}
              >
                {showEditPassword ? <EyeOff size={16} /> : <Eye size={16} />}
              </button>
            </div>
            <div className="form-help">Only enter a new password if you want to reset the Organization Admin&apos;s login password.</div>
          </div>

          <div className="form-group">
            <label className="form-label">Doctor Web Name *</label>
            <input
              type="text"
              className="form-input"
              value={editForm.doctorWebName}
              readOnly
              disabled
              style={{ backgroundColor: 'var(--bg-surface-alt)', cursor: 'not-allowed', color: 'var(--text-secondary)' }}
            />
            <div className="form-help">This field cannot be changed.</div>
          </div>

          <div className="form-group">
            <label className="form-label">Description</label>
            <input
              type="text"
              maxLength={20}
              className="form-input"
              placeholder="Short description (max 20 characters)"
              value={editForm.description}
              onChange={(e) => setEditForm({ ...editForm, description: e.target.value })}
              disabled={isSubmitting}
            />
          </div>

          <div className="form-grid-2">
            <div className="form-group">
              <label className="form-label">Org Type</label>
              <select
                className="form-select"
                value={editForm.orgType}
                onChange={(e) => setEditForm({ ...editForm, orgType: e.target.value })}
                disabled={isSubmitting}
              >
                <option value="HOSPITAL">Hospital</option>
                <option value="OTHER">Other Healthcare Facility</option>
              </select>
            </div>

            <div className="form-group">
              <label className="form-label">Business Type *</label>
              <select
                className="form-select"
                value={editForm.businessType}
                onChange={(e) => setEditForm({ ...editForm, businessType: e.target.value })}
                disabled={isSubmitting}
                required
              >
                <option value="private_limited">Private Limited Company</option>
                <option value="proprietorship">Proprietorship</option>
                <option value="partnership">Partnership</option>
                <option value="llp">Limited Liability Partnership</option>
                <option value="individual">Individual</option>
                <option value="trust">Trust</option>
                <option value="society">Society</option>
                <option value="other">Other</option>
              </select>
            </div>
          </div>

          <div className="form-group">
            <label className="form-label">Subscription Plan *</label>
            <select
              className="form-select"
              value={editForm.planId}
              onChange={(e) => setEditForm({ ...editForm, planId: e.target.value })}
              required
              disabled={isSubmitting}
            >
              <option value="">Select a subscription plan...</option>
              {activePlans.map((plan) => (
                <option key={plan.id} value={plan.id}>
                  {plan.name} (₹{Number(plan.price).toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })} / {formatPlanDuration(plan.validityDuration, plan.billingPeriodUnit)})
                </option>
              ))}
            </select>
            <div className="form-help" style={{ marginTop: '0.375rem', color: '#475569' }}>
              Validity is automatically calculated from the configured plan duration. All plans support unlimited staff users.
            </div>
          </div>

          <div className="form-group">
            <label className="form-label">Phone Number *</label>
            <input
              type="tel"
              className="form-input"
              placeholder="+919876543210"
              value={editForm.phone}
              onChange={(e) => setEditForm({ ...editForm, phone: e.target.value })}
              required
              disabled={isSubmitting}
            />
            <div className="form-help">Include country code (e.g. +917894561236).</div>
          </div>
        </form>
      </Modal>
    </div>
  );
}
