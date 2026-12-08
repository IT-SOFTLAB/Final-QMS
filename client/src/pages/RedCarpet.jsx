// ==============================================================================
// RedCarpet Management Area — QMS
// Isolated Product Management for RedCarpet Enterprise Organizations
// Integrates with documented RedCarpet endpoints (/api/business/onboard, /api/shops)
// ==============================================================================

import React, { useState, useEffect, useMemo } from 'react';
import {
  Sparkles,
  Plus,
  Search,
  Filter,
  RefreshCw,
  Building2,
  CheckCircle2,
  XCircle,
  AlertTriangle,
  CreditCard,
  Edit,
  Eye,
  Trash2,
  Mail,
  Phone,
  MapPin,
  Shield,
  Layers,
  Lock,
} from 'lucide-react';
import { useQueryClient } from '@tanstack/react-query';
import {
  useRedCarpetOrganizations,
  useCreateRedCarpetOrg,
  useUpdateRedCarpetOrg,
  useToggleRedCarpetOrgStatus,
  useAssignRedCarpetSubscription,
  useDeleteRedCarpetOrg,
} from '../hooks/useRedCarpet';
import { useActiveSubscriptionPlans } from '../hooks/useSubscriptions';
import { queryKeys } from '../hooks/queryKeys';
import { redcarpetService } from '../services/redcarpetService';
import { formatPlanDuration } from '../utils/subscriptionCalculator';
import { useToast } from '../context/ToastContext';
import Skeleton from '../components/common/Skeleton';
import Badge from '../components/common/Badge';
import Modal from '../components/common/Modal';
import Pagination from '../components/common/Pagination';
import Tooltip from '../components/common/Tooltip';

const PAGE_SIZE = 8;

export default function RedCarpet() {
  const { showSuccess, showError } = useToast();
  const queryClient = useQueryClient();

  // Queries
  const {
    data: organizations = [],
    isLoading: isOrgsLoading,
    isFetching: isOrgsFetching,
    refetch: refetchOrgs,
  } = useRedCarpetOrganizations();

  const {
    data: activePlans = [],
    isLoading: isPlansLoading,
  } = useActiveSubscriptionPlans();

  const isLoading = (isOrgsLoading && organizations.length === 0) || (isPlansLoading && activePlans.length === 0);

  // Mutations
  const createOrgMutation = useCreateRedCarpetOrg();
  const updateOrgMutation = useUpdateRedCarpetOrg();
  const toggleStatusMutation = useToggleRedCarpetOrgStatus();
  const assignPlanMutation = useAssignRedCarpetSubscription();
  const deleteOrgMutation = useDeleteRedCarpetOrg();

  const [searchQuery, setSearchQuery] = useState('');
  const [statusFilter, setStatusFilter] = useState('ALL');
  const [currentPage, setCurrentPage] = useState(1);

  // Modals state
  const [isCreateModalOpen, setIsCreateModalOpen] = useState(false);
  const [isEditModalOpen, setIsEditModalOpen] = useState(false);
  const [selectedOrg, setSelectedOrg] = useState(null);
  const [isDetailModalOpen, setIsDetailModalOpen] = useState(false);
  const [isAssignPlanModalOpen, setIsAssignPlanModalOpen] = useState(false);
  const [assignPlanForm, setAssignPlanForm] = useState({ planId: '' });
  const [deletingOrg, setDeletingOrg] = useState(null);
  const [deleteConfirmationText, setDeleteConfirmationText] = useState('');
  const [isSubmitting, setIsSubmitting] = useState(false);

  // Form states matching RedCarpet onboarding contract
  const initialOrgForm = {
    title: '',
    email: '',
    password: '',
    contactPhone: '',
    city: '',
    address: '',
    description: '',
    planId: '',
    subscriptionStatus: 'active',
  };
  const [newOrgForm, setNewOrgForm] = useState(initialOrgForm);

  const initialEditForm = {
    id: '',
    title: '',
    email: '',
    contactPhone: '',
    city: '',
    address: '',
    description: '',
    planId: '',
    subscriptionStatus: 'active',
  };
  const [editForm, setEditForm] = useState(initialEditForm);

  // Automatically select first active plan when plans load if not already set
  useEffect(() => {
    if (activePlans.length > 0 && !newOrgForm.planId) {
      setNewOrgForm((prev) => ({ ...prev, planId: activePlans[0].id }));
    }
  }, [activePlans, newOrgForm.planId]);

  const filteredOrgs = useMemo(() => {
    return organizations.filter((org) => {
      const name = org.title || org.businessName || '';
      const email = org.email || '';
      const city = org.city || '';
      const matchesSearch =
        !searchQuery ||
        name.toLowerCase().includes(searchQuery.toLowerCase()) ||
        email.toLowerCase().includes(searchQuery.toLowerCase()) ||
        city.toLowerCase().includes(searchQuery.toLowerCase());

      const orgStatus = (org.subscriptionStatus || org.status || '').toUpperCase();
      const matchesStatus =
        statusFilter === 'ALL' ||
        (statusFilter === 'ACTIVE' && orgStatus === 'ACTIVE') ||
        (statusFilter === 'TRIAL' && orgStatus === 'TRIAL') ||
        (statusFilter === 'SUSPENDED' && orgStatus === 'SUSPENDED');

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

  // Handle Create Submit
  const handleCreateSubmit = async (e) => {
    if (e && e.preventDefault) e.preventDefault();

    if (!newOrgForm.title.trim()) {
      showError('Business Name / Title is required.');
      return;
    }

    if (!newOrgForm.email.trim() || !newOrgForm.email.includes('@')) {
      showError('A valid primary email address is required.');
      return;
    }

    if (!newOrgForm.password || newOrgForm.password.length < 6) {
      showError('Business administrator password must be at least 6 characters.');
      return;
    }

    const cleanPhone = (newOrgForm.contactPhone || '').replace(/\D/g, '');
    if (!cleanPhone || cleanPhone.length < 10) {
      showError('A valid contact phone number with at least 10 digits is required (e.g. +91 9876543210).');
      return;
    }

    if (!newOrgForm.planId) {
      showError('Please select a Subscription Plan from the catalog.');
      return;
    }

    setIsSubmitting(true);
    try {
      await createOrgMutation.mutateAsync(newOrgForm);
      showSuccess(`RedCarpet business '${newOrgForm.title}' onboarded successfully.`);
      setIsCreateModalOpen(false);
      setNewOrgForm({
        ...initialOrgForm,
        planId: activePlans.length > 0 ? activePlans[0].id : '',
      });
    } catch (err) {
      showError(err.message || 'Failed to onboard RedCarpet organization.');
    } finally {
      setIsSubmitting(false);
    }
  };

  // Open Detailed View
  const handleOpenDetailModal = async (org) => {
    setSelectedOrg(org);
    setIsDetailModalOpen(true);
    const orgId = org.id || org._id;
    if (orgId) {
      try {
        const details = await queryClient.fetchQuery({
          queryKey: queryKeys.redcarpet.organization(orgId),
          queryFn: () => redcarpetService.getOrganizationById(orgId),
        });
        if (details) {
          setSelectedOrg((prev) => ({ ...prev, ...details }));
        }
      } catch (err) {
        console.warn('[RedCarpet Live Details Fetch Notice]:', err.message);
      }
    }
  };

  // Activate / Deactivate business
  const handleToggleStatus = async (org) => {
    const orgId = org.id || org._id;
    if (!orgId) return;
    const isCurrentlyActive =
      (org.status || org.subscriptionStatus || '').toUpperCase() === 'ACTIVE' || org.enabled === true;
    const nextEnabled = !isCurrentlyActive;

    setIsSubmitting(true);
    try {
      await toggleStatusMutation.mutateAsync({ id: orgId, enabled: nextEnabled });
      showSuccess(`Business '${org.title || org.businessName}' is now ${nextEnabled ? 'Active' : 'Inactive'}.`);
    } catch (err) {
      showError(err.message || 'Failed to update business status.');
    } finally {
      setIsSubmitting(false);
    }
  };

  // Open Assign / Renew Plan Modal
  const handleOpenAssignPlanModal = (org) => {
    setSelectedOrg(org);
    const matchedPlan = activePlans.find(
      (p) =>
        (org.planId && p.id === org.planId) ||
        (org.plan?.name && p.name && p.name.trim().toLowerCase() === org.plan.name.trim().toLowerCase()) ||
        (org.planName && p.name && p.name.trim().toLowerCase() === org.planName.trim().toLowerCase())
    );
    setAssignPlanForm({
      planId: matchedPlan ? matchedPlan.id : (activePlans[0]?.id || ''),
    });
    setIsAssignPlanModalOpen(true);
  };

  // Handle Assign Plan Submit
  const handleAssignPlanSubmit = async (e) => {
    if (e && e.preventDefault) e.preventDefault();
    if (!selectedOrg) return;

    const orgId = selectedOrg.id || selectedOrg._id;
    if (!orgId) {
      showError('Unable to determine business ID for plan assignment.');
      return;
    }

    if (!assignPlanForm.planId) {
      showError('Please select a subscription plan.');
      return;
    }

    setIsSubmitting(true);
    try {
      await assignPlanMutation.mutateAsync({ id: orgId, planId: assignPlanForm.planId });
      showSuccess(`Subscription plan assigned to '${selectedOrg.title || selectedOrg.businessName}' successfully.`);
      setIsAssignPlanModalOpen(false);
    } catch (err) {
      showError(err.message || 'Failed to assign plan.');
    } finally {
      setIsSubmitting(false);
    }
  };

  // Open Edit Modal
  const handleOpenEditModal = (org) => {
    setSelectedOrg(org);

    // Try to match current plan by name in active plans
    const matchedPlan = activePlans.find(
      (p) =>
        (org.plan?.name && p.name && p.name.trim().toLowerCase() === org.plan.name.trim().toLowerCase()) ||
        (org.planName && p.name && p.name.trim().toLowerCase() === org.planName.trim().toLowerCase())
    );

    setEditForm({
      id: org.id || org._id,
      title: org.title || org.businessName || '',
      email: org.email || '',
      contactPhone: org.contactPhone || org.phone || '',
      city: org.city || '',
      address: org.address || '',
      description: org.description || '',
      planId: matchedPlan ? matchedPlan.id : (activePlans[0]?.id || ''),
      subscriptionStatus: (org.subscriptionStatus || org.status || 'ACTIVE').toLowerCase(),
    });

    setIsEditModalOpen(true);
  };

  // Handle Edit Submit
  const handleEditSubmit = async (e) => {
    if (e && e.preventDefault) e.preventDefault();

    if (!editForm.id) return;

    if (!editForm.title.trim()) {
      showError('Business Name is required.');
      return;
    }

    if (!editForm.email.trim() || !editForm.email.includes('@')) {
      showError('A valid business email address is required.');
      return;
    }

    setIsSubmitting(true);
    try {
      // 1. Update business details
      const updatePayload = {
        title: editForm.title.trim(),
        email: editForm.email.trim(),
        contactPhone: editForm.contactPhone ? editForm.contactPhone.trim() : '',
        city: editForm.city ? editForm.city.trim() : '',
        address: editForm.address ? editForm.address.trim() : '',
        description: editForm.description ? editForm.description.trim() : '',
        subscriptionStatus: editForm.subscriptionStatus,
      };

      await updateOrgMutation.mutateAsync({ id: editForm.id, payload: updatePayload });

      // 2. If a plan is selected, update subscription as well
      if (editForm.planId) {
        try {
          await redcarpetService.updateSubscription(editForm.id, {
            planId: editForm.planId,
            status: editForm.subscriptionStatus,
          });
        } catch (subErr) {
          console.warn('[RedCarpet Sub Update Notice]:', subErr.message);
        }
      }

      showSuccess(`RedCarpet business '${editForm.title}' updated successfully.`);
      setIsEditModalOpen(false);
    } catch (err) {
      showError(err.message || 'Failed to update RedCarpet business.');
    } finally {
      setIsSubmitting(false);
    }
  };

  // Handle Delete Submit
  const handleDeleteSubmit = async () => {
    if (!deletingOrg) return;

    const orgId = deletingOrg.id || deletingOrg._id;
    const requiredConfirmation = deletingOrg.title || deletingOrg.businessName || '';

    if (deleteConfirmationText.trim().toLowerCase() !== requiredConfirmation.toLowerCase()) {
      showError(`Please type '${requiredConfirmation}' to confirm deletion.`);
      return;
    }

    setIsSubmitting(true);
    try {
      await deleteOrgMutation.mutateAsync(orgId);
      showSuccess(`RedCarpet business '${requiredConfirmation}' deleted successfully.`);
      setDeletingOrg(null);
      setDeleteConfirmationText('');
    } catch (err) {
      showError(err.message || 'Failed to delete RedCarpet business.');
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
                backgroundColor: 'var(--status-danger-bg)',
                border: '1px solid var(--status-danger-border)',
                color: 'var(--status-danger-text)',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
              }}
            >
              <Sparkles size={18} />
            </div>
            <h2 className="page-title">RedCarpet Organizations</h2>
          </div>
          <p className="page-description">
            Oversee RedCarpet enterprise business accounts, tenant shops, and corporate subscription plans.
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
            className="btn btn-redcarpet"
            onClick={() => setIsCreateModalOpen(true)}
            id="create-redcarpet-org-btn"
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
            placeholder="Search RedCarpet organizations by business name, email, or city..."
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
          />
        </div>

        <div style={{ display: 'flex', alignItems: 'center', gap: '0.75rem' }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', fontSize: '0.875rem', color: 'var(--text-secondary)' }}>
            <Filter size={15} />
            <span>Filter Status:</span>
          </div>
          <select
            className="form-select"
            style={{ width: 'auto', padding: '0.5rem 2rem 0.5rem 0.75rem' }}
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value)}
          >
            <option value="ALL">All Statuses</option>
            <option value="ACTIVE">Active</option>
            <option value="TRIAL">Trial</option>
            <option value="SUSPENDED">Suspended</option>
          </select>
        </div>
      </div>

      {/* Organizations View / Empty State */}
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
                <th>Business Organization</th>
                <th>Contact</th>
                <th>Location</th>
                <th>Subscription Plan</th>
                <th>Validity</th>
                <th>Status</th>
                <th style={{ textAlign: 'right' }}>Actions</th>
              </tr>
            </thead>
            <tbody>
              {paginatedOrgs.map((org) => {
                const orgId = org.id || org._id;
                const orgTitle = org.title || org.businessName;
                const planTier = org.subscriptionTier || (org.plan?.tier ? org.plan.tier.toUpperCase() : 'STARTER');

                return (
                  <tr key={orgId}>
                    <td>
                      <div style={{ fontWeight: 600, color: 'var(--text-primary)' }}>{orgTitle}</div>
                      <div style={{ fontSize: '0.75rem', color: 'var(--text-secondary)' }}>ID: {orgId}</div>
                    </td>
                    <td>
                      <div style={{ fontSize: '0.8125rem', color: 'var(--text-primary)' }}>{org.email}</div>
                      {org.contactPhone && (
                        <div style={{ fontSize: '0.75rem', color: 'var(--text-secondary)' }}>{org.contactPhone}</div>
                      )}
                    </td>
                    <td>
                      <div style={{ fontSize: '0.8125rem', color: 'var(--text-secondary)' }}>
                        {[org.city, org.address].filter(Boolean).join(', ') || '—'}
                      </div>
                    </td>
                    <td>
                      <div style={{ fontWeight: 500, color: 'var(--status-danger-text)' }}>
                        {org.planName || 'Standard Plan'}
                      </div>
                      <div style={{ fontSize: '0.75rem', color: 'var(--text-secondary)' }}>
                        Tier: {planTier} {org.maxStores ? `• ${org.maxStores} Stores` : ''}
                      </div>
                    </td>
                    <td>
                      <div style={{ fontSize: '0.8125rem', color: 'var(--text-secondary)' }}>
                        {org.validUntil || 'Active'}
                      </div>
                    </td>
                    <td>
                      <Badge
                        variant={
                          (org.status === 'ACTIVE' || org.subscriptionStatus === 'ACTIVE' || org.enabled === true)
                            ? 'success'
                            : (org.status === 'TRIAL' || org.subscriptionStatus === 'TRIAL')
                            ? 'warning'
                            : 'neutral'
                        }
                      >
                        {org.status || org.subscriptionStatus || 'Active'}
                      </Badge>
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
                        <Tooltip content={(org.status === 'ACTIVE' || org.subscriptionStatus === 'ACTIVE' || org.enabled === true) ? 'Deactivate Business' : 'Activate Business'}>
                          <button
                            type="button"
                            className="btn btn-secondary btn-sm"
                            onClick={() => handleToggleStatus(org)}
                            style={{
                              padding: '0.375rem 0.5rem',
                              color: (org.status === 'ACTIVE' || org.subscriptionStatus === 'ACTIVE' || org.enabled === true) ? '#d97706' : '#059669',
                            }}
                            disabled={isSubmitting}
                          >
                            {(org.status === 'ACTIVE' || org.subscriptionStatus === 'ACTIVE' || org.enabled === true) ? <XCircle size={14} /> : <CheckCircle2 size={14} />}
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
                );
              })}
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
              backgroundColor: '#fff1f2',
              color: '#e11d48',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              marginBottom: '1rem',
            }}
          >
            <Building2 size={28} />
          </div>

          <h3 style={{ fontSize: '1.125rem', fontWeight: 600, color: '#0f172a', marginBottom: '0.35rem' }}>
            No RedCarpet Organizations Found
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
            No organizations matched the selected query. Onboard your first RedCarpet business using the button below.
          </p>

          <button
            type="button"
            className="btn btn-redcarpet"
            onClick={() => setIsCreateModalOpen(true)}
          >
            <Plus size={16} />
            Create Organization
          </button>
        </div>
      )}

      {/* Modal: Create RedCarpet Organization (Onboarding) */}
      <Modal
        isOpen={isCreateModalOpen}
        onClose={() => {
          if (!isSubmitting) setIsCreateModalOpen(false);
        }}
        title="Create RedCarpet Organization"
        maxWidth="580px"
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
              className="btn btn-redcarpet"
              onClick={handleCreateSubmit}
              disabled={isSubmitting}
            >
              {isSubmitting ? 'Onboarding...' : 'Create Organization'}
            </button>
          </>
        }
      >
        <form onSubmit={handleCreateSubmit}>
          <div className="form-group">
            <label className="form-label">Business / Organization Name *</label>
            <input
              type="text"
              className="form-input"
              placeholder="e.g. Royal Fashion Mart"
              value={newOrgForm.title}
              onChange={(e) => setNewOrgForm({ ...newOrgForm, title: e.target.value })}
              required
              disabled={isSubmitting}
            />
          </div>

          <div className="form-grid-2">
            <div className="form-group">
              <label className="form-label">Business Admin Email *</label>
              <input
                type="email"
                className="form-input"
                placeholder="admin@royalfashion.com"
                value={newOrgForm.email}
                onChange={(e) => setNewOrgForm({ ...newOrgForm, email: e.target.value })}
                required
                disabled={isSubmitting}
              />
            </div>

            <div className="form-group">
              <label className="form-label">Admin Password *</label>
              <input
                type="password"
                className="form-input"
                placeholder="Min 6 characters"
                value={newOrgForm.password}
                onChange={(e) => setNewOrgForm({ ...newOrgForm, password: e.target.value })}
                required
                disabled={isSubmitting}
              />
            </div>
          </div>

          <div className="form-grid-2">
            <div className="form-group">
              <label className="form-label">Contact Phone *</label>
              <input
                type="tel"
                className="form-input"
                placeholder="+919876543210"
                value={newOrgForm.contactPhone}
                onChange={(e) => setNewOrgForm({ ...newOrgForm, contactPhone: e.target.value })}
                required
                disabled={isSubmitting}
              />
            </div>

            <div className="form-group">
              <label className="form-label">City</label>
              <input
                type="text"
                className="form-input"
                placeholder="e.g. Mumbai"
                value={newOrgForm.city}
                onChange={(e) => setNewOrgForm({ ...newOrgForm, city: e.target.value })}
                disabled={isSubmitting}
              />
            </div>
          </div>

          <div className="form-group">
            <label className="form-label">Street Address</label>
            <input
              type="text"
              className="form-input"
              placeholder="e.g. 102 Linking Road, Bandra West"
              value={newOrgForm.address}
              onChange={(e) => setNewOrgForm({ ...newOrgForm, address: e.target.value })}
              disabled={isSubmitting}
            />
          </div>

          <div className="form-group">
            <label className="form-label">Subscription Plan *</label>
            <select
              className="form-select"
              value={newOrgForm.planId}
              onChange={(e) => setNewOrgForm({ ...newOrgForm, planId: e.target.value })}
              required
              disabled={isSubmitting}
            >
              <option value="">Select a common subscription plan...</option>
              {activePlans.map((plan) => (
                <option key={plan.id} value={plan.id}>
                  {plan.name} — ₹{Number(plan.price).toLocaleString('en-IN', { minimumFractionDigits: 2 })} ({formatPlanDuration(plan.validityDuration, plan.billingPeriodUnit)})
                </option>
              ))}
            </select>
            <div className="form-help" style={{ marginTop: '0.375rem', color: '#475569' }}>
              Common plan duration calculates the RedCarpet expiration date automatically. RedCarpet tiers map as Starter (1 store), Growth (5 stores), or Enterprise (10 stores).
            </div>
          </div>

          <div className="form-group">
            <label className="form-label">Initial Subscription Status</label>
            <select
              className="form-select"
              value={newOrgForm.subscriptionStatus}
              onChange={(e) => setNewOrgForm({ ...newOrgForm, subscriptionStatus: e.target.value })}
              disabled={isSubmitting}
            >
              <option value="active">Active Subscription</option>
              <option value="trial">Trial Period</option>
            </select>
          </div>

          <div className="form-group">
            <label className="form-label">Description (Optional)</label>
            <textarea
              className="form-input"
              rows={2}
              placeholder="Short description of the retail business or branch"
              value={newOrgForm.description}
              onChange={(e) => setNewOrgForm({ ...newOrgForm, description: e.target.value })}
              disabled={isSubmitting}
            />
          </div>
        </form>
      </Modal>

      {/* Modal: Edit RedCarpet Organization */}
      <Modal
        isOpen={isEditModalOpen}
        onClose={() => {
          if (!isSubmitting) setIsEditModalOpen(false);
        }}
        title="Edit Organization"
        maxWidth="580px"
        footer={
          <>
            <button
              type="button"
              className="btn btn-secondary"
              onClick={() => setIsEditModalOpen(false)}
              disabled={isSubmitting}
            >
              Cancel
            </button>
            <button
              type="button"
              className="btn btn-redcarpet"
              onClick={handleEditSubmit}
              disabled={isSubmitting}
            >
              {isSubmitting ? 'Updating...' : 'Update Organization'}
            </button>
          </>
        }
      >
        <div style={{ marginBottom: '1.25rem' }}>
          <p style={{ margin: 0, fontSize: '0.875rem', color: '#475569', fontWeight: 500 }}>
            Are you sure you want to edit this RedCarpet organization?
          </p>
        </div>

        <form onSubmit={handleEditSubmit}>
          <div className="form-group">
            <label className="form-label">Business Name *</label>
            <input
              type="text"
              className="form-input"
              value={editForm.title}
              onChange={(e) => setEditForm({ ...editForm, title: e.target.value })}
              required
              disabled={isSubmitting}
            />
          </div>

          <div className="form-grid-2">
            <div className="form-group">
              <label className="form-label">Business Email *</label>
              <input
                type="email"
                className="form-input"
                value={editForm.email}
                onChange={(e) => setEditForm({ ...editForm, email: e.target.value })}
                required
                disabled={isSubmitting}
              />
            </div>

            <div className="form-group">
              <label className="form-label">Contact Phone</label>
              <input
                type="tel"
                className="form-input"
                value={editForm.contactPhone}
                onChange={(e) => setEditForm({ ...editForm, contactPhone: e.target.value })}
                disabled={isSubmitting}
              />
            </div>
          </div>

          <div className="form-grid-2">
            <div className="form-group">
              <label className="form-label">City</label>
              <input
                type="text"
                className="form-input"
                value={editForm.city}
                onChange={(e) => setEditForm({ ...editForm, city: e.target.value })}
                disabled={isSubmitting}
              />
            </div>

            <div className="form-group">
              <label className="form-label">Status</label>
              <select
                className="form-select"
                value={editForm.subscriptionStatus}
                onChange={(e) => setEditForm({ ...editForm, subscriptionStatus: e.target.value })}
                disabled={isSubmitting}
              >
                <option value="active">Active</option>
                <option value="trial">Trial</option>
                <option value="suspended">Suspended</option>
              </select>
            </div>
          </div>

          <div className="form-group">
            <label className="form-label">Street Address</label>
            <input
              type="text"
              className="form-input"
              value={editForm.address}
              onChange={(e) => setEditForm({ ...editForm, address: e.target.value })}
              disabled={isSubmitting}
            />
          </div>

          <div className="form-group">
            <label className="form-label">Subscription Plan</label>
            <select
              className="form-select"
              value={editForm.planId}
              onChange={(e) => setEditForm({ ...editForm, planId: e.target.value })}
              disabled={isSubmitting}
            >
              <option value="">Keep current plan / Select to update plan...</option>
              {activePlans.map((plan) => (
                <option key={plan.id} value={plan.id}>
                  {plan.name} — ₹{Number(plan.price).toLocaleString('en-IN', { minimumFractionDigits: 2 })} ({formatPlanDuration(plan.validityDuration, plan.billingPeriodUnit)})
                </option>
              ))}
            </select>
            <div className="form-help">Selecting a new plan recalculates validity and sets RedCarpet tier metadata.</div>
          </div>

          <div className="form-group">
            <label className="form-label">Description</label>
            <textarea
              className="form-input"
              rows={2}
              value={editForm.description}
              onChange={(e) => setEditForm({ ...editForm, description: e.target.value })}
              disabled={isSubmitting}
            />
          </div>
        </form>
      </Modal>

      {/* Modal: View Details */}
      <Modal
        isOpen={isDetailModalOpen}
        onClose={() => setIsDetailModalOpen(false)}
        title={selectedOrg?.title || selectedOrg?.businessName || 'Business Details'}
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
            <div>
              <span style={{ color: '#64748b' }}>Business ID:</span>
              <div style={{ fontWeight: 600, marginTop: '2px' }}>{selectedOrg.id || selectedOrg._id}</div>
            </div>
            <div>
              <span style={{ color: '#64748b' }}>Primary Email:</span>
              <div style={{ fontWeight: 600, marginTop: '2px' }}>{selectedOrg.email}</div>
            </div>
            {selectedOrg.contactPhone && (
              <div>
                <span style={{ color: '#64748b' }}>Contact Phone:</span>
                <div style={{ fontWeight: 600, marginTop: '2px' }}>{selectedOrg.contactPhone}</div>
              </div>
            )}
            {(selectedOrg.city || selectedOrg.address) && (
              <div>
                <span style={{ color: '#64748b' }}>Location:</span>
                <div style={{ fontWeight: 600, marginTop: '2px' }}>
                  {[selectedOrg.city, selectedOrg.address].filter(Boolean).join(', ')}
                </div>
              </div>
            )}
            {selectedOrg.description && (
              <div>
                <span style={{ color: '#64748b' }}>Description:</span>
                <div style={{ marginTop: '2px', color: '#334155' }}>{selectedOrg.description}</div>
              </div>
            )}
            <div>
              <span style={{ color: '#64748b' }}>Status:</span>
              <div style={{ marginTop: '4px' }}>
                <Badge
                  variant={
                    (selectedOrg.status === 'ACTIVE' || selectedOrg.subscriptionStatus === 'ACTIVE' || selectedOrg.enabled === true)
                      ? 'success'
                      : (selectedOrg.status === 'TRIAL' || selectedOrg.subscriptionStatus === 'TRIAL')
                      ? 'warning'
                      : 'neutral'
                  }
                >
                  {selectedOrg.status || selectedOrg.subscriptionStatus || 'Active'}
                </Badge>
              </div>
            </div>
            <div>
              <span style={{ color: '#64748b' }}>Subscription Plan:</span>
              <div style={{ fontWeight: 600, color: '#e11d48', marginTop: '2px' }}>
                {selectedOrg.planName || selectedOrg.plan?.name || 'Standard Plan'}
              </div>
            </div>
            <div style={{ backgroundColor: '#fff1f2', padding: '0.75rem', borderRadius: '8px', border: '1px solid #fecdd3' }}>
              <div style={{ fontWeight: 600, color: '#9f1239', marginBottom: '0.25rem' }}>
                RedCarpet Plan Metadata
              </div>
              <div style={{ fontSize: '0.8125rem', color: '#881337' }}>
                Tier: {selectedOrg.plan?.tier ? selectedOrg.plan.tier.toUpperCase() : 'STARTER'} &bull; Max Stores: Unlimited
                {selectedOrg.validUntil && (
                  <> &bull; Valid Until: {selectedOrg.validUntil}</>
                )}
              </div>
            </div>
            {selectedOrg.createdAt && (
              <div>
                <span style={{ color: '#64748b' }}>Registered On:</span>
                <div style={{ marginTop: '2px', color: '#475569' }}>
                  {new Date(selectedOrg.createdAt).toLocaleString()}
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
        title="Assign / Renew Subscription Plan"
        maxWidth="520px"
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
              className="btn btn-redcarpet"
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
            Assign or renew a subscription plan for <strong>{selectedOrg?.title || selectedOrg?.businessName}</strong> from the central QMS plan catalog.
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
                  {plan.name} — ₹{Number(plan.price).toLocaleString('en-IN', { minimumFractionDigits: 2 })} ({formatPlanDuration(plan.validityDuration, plan.billingPeriodUnit || 'Month')})
                </option>
              ))}
            </select>
            <div className="form-help" style={{ marginTop: '0.375rem', color: '#64748b' }}>
              RedCarpet validity duration is calculated automatically from the plan catalog. All plans provide full store capacity.
            </div>
          </div>
        </form>
      </Modal>

      {/* Modal: Confirm Deletion */}
      <Modal
        isOpen={Boolean(deletingOrg)}
        onClose={() => setDeletingOrg(null)}
        title="Confirm Business Deletion (Destructive)"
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
                  (deletingOrg?.title || deletingOrg?.businessName || '').toLowerCase()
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
              backgroundColor: '#fff1f2',
              border: '1px solid #fecdd3',
              borderRadius: '8px',
              padding: '0.75rem 1rem',
              color: '#9f1239',
              marginBottom: '1rem',
            }}
          >
            ⚠️ <strong>Destructive Action:</strong> Deleting this business permanently removes its configuration, stores, and account records in RedCarpet. This action cannot be undone.
          </div>

          <p style={{ marginBottom: '0.75rem', color: '#334155' }}>
            To confirm deletion, please type the business name{' '}
            <strong>{deletingOrg?.title || deletingOrg?.businessName}</strong> below:
          </p>

          <input
            type="text"
            className="form-input"
            placeholder={deletingOrg?.title || deletingOrg?.businessName}
            value={deleteConfirmationText}
            onChange={(e) => setDeleteConfirmationText(e.target.value)}
            autoFocus
          />
        </div>
      </Modal>
    </div>
  );
}
