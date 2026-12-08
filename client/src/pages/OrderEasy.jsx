// ==============================================================================
// OrderEasy Organizations Management — Final QMS
// Central Super Admin module for OrderEasy Franchise & Restaurant Systems
// Manages Organizations, Real-time Status, Admin Accounts, and Subscriptions
// ==============================================================================

import React, { useState, useEffect, useMemo } from 'react';
import {
  UtensilsCrossed,
  Plus,
  Search,
  Filter,
  RefreshCw,
  Building2,
  CheckCircle2,
  XCircle,
  AlertTriangle,
  CreditCard,
  Eye,
  Trash2,
  Mail,
  Phone,
  Shield,
  Layers,
  Lock,
  Unlock,
  KeyRound,
  Copy,
  Check,
  Calendar,
  Clock,
  Store,
  ExternalLink,
} from 'lucide-react';
import './OrderEasy.css';
import {
  useOrderEasyOrganizations,
  useCreateOrderEasyOrg,
  useResetOrderEasyCredentials,
  useUnlockOrderEasyAccount,
  useAssignOrderEasySubscription,
  useDeleteOrderEasyOrg,
} from '../hooks/useOrderEasy';
import { useActiveSubscriptionPlans } from '../hooks/useSubscriptions';
import { useToast } from '../context/ToastContext';
import { formatPlanDuration } from '../utils/subscriptionCalculator';
import Skeleton from '../components/common/Skeleton';
import Badge from '../components/common/Badge';
import Modal from '../components/common/Modal';
import Pagination from '../components/common/Pagination';
import Tooltip from '../components/common/Tooltip';

const PAGE_SIZE = 8;

function getSubscriptionDaysInfo(endDateValue, fallbackIsExpired, fallbackDaysRemaining) {
  if (!endDateValue) {
    return {
      hasDate: false,
      isExpired: Boolean(fallbackIsExpired),
      expiresToday: false,
      daysRemaining: typeof fallbackDaysRemaining === 'number' ? fallbackDaysRemaining : 0,
    };
  }

  const expDate = new Date(endDateValue);
  if (Number.isNaN(expDate.getTime())) {
    return {
      hasDate: false,
      isExpired: Boolean(fallbackIsExpired),
      expiresToday: false,
      daysRemaining: typeof fallbackDaysRemaining === 'number' ? fallbackDaysRemaining : 0,
    };
  }

  const now = new Date();
  const todayMidnight = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  const expMidnight = new Date(expDate.getFullYear(), expDate.getMonth(), expDate.getDate());
  const diffDays = Math.round((expMidnight.getTime() - todayMidnight.getTime()) / (1000 * 60 * 60 * 24));

  return {
    hasDate: true,
    isExpired: diffDays < 0,
    expiresToday: diffDays === 0,
    daysRemaining: Math.max(0, diffDays),
  };
}

export default function OrderEasy({ onNavigate }) {
  const { showSuccess, showError } = useToast();

  // ----------------------------------------------------------------------------
  // Data Queries
  // ----------------------------------------------------------------------------
  const {
    data: organizations = [],
    isLoading: isOrgsLoading,
    isFetching: isOrgsFetching,
    refetch: refetchOrgs,
  } = useOrderEasyOrganizations();

  // Fetch active plans directly from the central Final QMS subscription catalog
  const {
    data: activePlans = [],
    isLoading: isPlansLoading,
    isFetching: isPlansFetching,
    refetch: refetchPlans,
  } = useActiveSubscriptionPlans();

  const isLoading = (isOrgsLoading && organizations.length === 0) || (isPlansLoading && activePlans.length === 0);

  // ----------------------------------------------------------------------------
  // Mutations
  // ----------------------------------------------------------------------------
  const createOrgMutation = useCreateOrderEasyOrg();
  const resetCredsMutation = useResetOrderEasyCredentials();
  const unlockAccountMutation = useUnlockOrderEasyAccount();
  const renewPlanMutation = useAssignOrderEasySubscription();
  const deleteOrgMutation = useDeleteOrderEasyOrg();

  // ----------------------------------------------------------------------------
  // Filter States
  // ----------------------------------------------------------------------------
  const [searchQuery, setSearchQuery] = useState('');
  const [statusFilter, setStatusFilter] = useState('ALL');
  const [currentPage, setCurrentPage] = useState(1);

  // ----------------------------------------------------------------------------
  // Modal & Form States
  // ----------------------------------------------------------------------------
  const [isCreateOrgModalOpen, setIsCreateOrgModalOpen] = useState(false);
  const [isDetailModalOpen, setIsDetailModalOpen] = useState(false);
  const [selectedOrg, setSelectedOrg] = useState(null);
  const [isRenewModalOpen, setIsRenewModalOpen] = useState(false);
  const [isResetCredsModalOpen, setIsResetCredsModalOpen] = useState(false);
  const [deletingOrg, setDeletingOrg] = useState(null);
  const [onboardCredentials, setOnboardCredentials] = useState(null);
  const [copiedPassword, setCopiedPassword] = useState(false);

  // Initial Onboarding Form
  const initialOrgForm = {
    businessName: '',
    ownerName: '',
    phone: '',
    email: '',
    username: '',
    password: '',
    planId: '',
    outletName: 'Main Branch',
    openingTime: '09:00 AM',
    closingTime: '11:00 PM',
    description: '',
  };
  const [orgFormData, setOrgFormData] = useState(initialOrgForm);

  const initialResetCredsForm = {
    newUsername: '',
    newPassword: '',
    newPhone: '',
    newName: '',
    newEmail: '',
    unlock: true,
  };
  const [resetCredsForm, setResetCredsForm] = useState(initialResetCredsForm);
  const [renewPlanForm, setRenewPlanForm] = useState({ planId: '' });

  // Auto-select first active plan when plans load if not already set
  useEffect(() => {
    if (activePlans.length > 0 && !orgFormData.planId) {
      setOrgFormData((prev) => ({ ...prev, planId: activePlans[0].id }));
    }
  }, [activePlans, orgFormData.planId]);

  // ----------------------------------------------------------------------------
  // Filtered Organizations
  // ----------------------------------------------------------------------------
  const filteredOrganizations = useMemo(() => {
    return organizations.filter((org) => {
      const name = org.name || org.businessName || '';
      const owner = org.ownerName || org.adminUser?.name || '';
      const phone = org.phone || '';
      const email = org.email || '';
      const slug = org.slug || '';

      const matchesSearch =
        !searchQuery ||
        name.toLowerCase().includes(searchQuery.toLowerCase()) ||
        owner.toLowerCase().includes(searchQuery.toLowerCase()) ||
        phone.includes(searchQuery) ||
        email.toLowerCase().includes(searchQuery.toLowerCase()) ||
        slug.toLowerCase().includes(searchQuery.toLowerCase());

      if (!matchesSearch) return false;

      if (statusFilter === 'ACTIVE') return org.status === 'ACTIVE' && !org.isExpired;
      if (statusFilter === 'EXPIRED') return Boolean(org.isExpired);
      if (statusFilter === 'LOCKED') return Boolean(org.isLocked || org.adminUser?.isLocked);
      return true;
    });
  }, [organizations, searchQuery, statusFilter]);

  const totalPages = Math.max(1, Math.ceil(filteredOrganizations.length / PAGE_SIZE));

  useEffect(() => {
    setCurrentPage(1);
  }, [searchQuery, statusFilter]);

  useEffect(() => {
    if (currentPage > totalPages) {
      setCurrentPage(totalPages);
    }
  }, [currentPage, totalPages]);

  const paginatedOrganizations = useMemo(() => {
    const start = (currentPage - 1) * PAGE_SIZE;
    return filteredOrganizations.slice(start, start + PAGE_SIZE);
  }, [filteredOrganizations, currentPage]);

  // Handle Refresh
  const handleRefresh = async () => {
    await Promise.all([refetchOrgs(), refetchPlans()]);
    showSuccess('OrderEasy organizations refreshed successfully.');
  };

  // Open Onboard Modal
  const handleOpenCreateOrg = () => {
    setOrgFormData({
      ...initialOrgForm,
      planId: activePlans.length > 0 ? activePlans[0].id : '',
    });
    setIsCreateOrgModalOpen(true);
  };

  // Submit Onboarding
  const handleSubmitCreateOrg = async (e) => {
    e.preventDefault();
    if (!orgFormData.businessName.trim() || !orgFormData.ownerName.trim() || !orgFormData.phone.trim() || !orgFormData.planId) {
      showError('Please fill in all required fields (Business Name, Owner Name, Contact Phone, and Subscription Plan).');
      return;
    }

    try {
      const result = await createOrgMutation.mutateAsync({
        businessName: orgFormData.businessName.trim(),
        ownerName: orgFormData.ownerName.trim(),
        phone: orgFormData.phone.trim(),
        email: orgFormData.email.trim() || undefined,
        username: orgFormData.username.trim() || undefined,
        password: orgFormData.password || undefined,
        planId: orgFormData.planId,
        outletName: orgFormData.outletName.trim() || 'Main Branch',
        openingTime: orgFormData.openingTime.trim() || '09:00 AM',
        closingTime: orgFormData.closingTime.trim() || '11:00 PM',
        description: orgFormData.description.trim() || undefined,
      });

      setIsCreateOrgModalOpen(false);
      showSuccess(`Business '${orgFormData.businessName}' onboarded successfully!`);

      // Surface generated credentials modal if returned
      const creds = result?.data?.downstream?.data?.credentials || result?.data?.credentials;
      if (creds) {
        setOnboardCredentials(creds);
      }
    } catch (err) {
      showError(err.message || 'Failed to onboard business. Please check inputs and try again.');
    }
  };

  // Open Reset Credentials Modal
  const handleOpenResetCreds = (org) => {
    setSelectedOrg(org);
    setResetCredsForm({
      newUsername: org.adminUser?.username || '',
      newPassword: '',
      newPhone: org.phone || '',
      newName: org.ownerName || org.name || '',
      newEmail: org.email || '',
      unlock: true,
    });
    setIsResetCredsModalOpen(true);
  };

  // Submit Reset Credentials
  const handleSubmitResetCreds = async (e) => {
    e.preventDefault();
    if (!selectedOrg) return;

    try {
      await resetCredsMutation.mutateAsync({
        phone: selectedOrg.phone,
        username: selectedOrg.adminUser?.username,
        newUsername: resetCredsForm.newUsername.trim() || undefined,
        newPassword: resetCredsForm.newPassword || undefined,
        newPhone: resetCredsForm.newPhone.trim() || undefined,
        newName: resetCredsForm.newName.trim() || undefined,
        newEmail: resetCredsForm.newEmail.trim() || undefined,
        unlock: resetCredsForm.unlock,
      });
      setIsResetCredsModalOpen(false);
      showSuccess(`Credentials for '${selectedOrg.name}' updated successfully.`);
    } catch (err) {
      showError(err.message || 'Failed to update admin credentials.');
    }
  };

  // Unlock Account
  const handleUnlockAccount = async (org) => {
    const identifier = org.adminUser?.username || org.phone || org.email;
    if (!identifier) {
      showError('No identifier found for this account.');
      return;
    }

    try {
      await unlockAccountMutation.mutateAsync(identifier);
      showSuccess(`Account unlocked successfully for ${org.name}.`);
    } catch (err) {
      showError(err.message || 'Failed to unlock account.');
    }
  };

  // Open Renew Plan Modal
  const handleOpenRenewPlan = (org) => {
    setSelectedOrg(org);
    setRenewPlanForm({
      planId: activePlans.length > 0 ? activePlans[0].id : '',
    });
    setIsRenewModalOpen(true);
  };

  // Submit Renew Plan
  const handleSubmitRenewPlan = async (e) => {
    e.preventDefault();
    if (!selectedOrg || !renewPlanForm.planId) {
      showError('Please select a subscription plan to renew.');
      return;
    }

    try {
      await renewPlanMutation.mutateAsync({
        id: selectedOrg.id,
        planId: renewPlanForm.planId,
      });
      setIsRenewModalOpen(false);
      showSuccess(`Subscription for '${selectedOrg.name}' renewed successfully!`);
    } catch (err) {
      showError(err.message || 'Failed to renew subscription plan.');
    }
  };

  // Submit Delete Org
  const handleDeleteOrg = async () => {
    if (!deletingOrg) return;
    try {
      await deleteOrgMutation.mutateAsync(deletingOrg.id);
      setDeletingOrg(null);
      showSuccess(`Organization '${deletingOrg.name}' deleted successfully.`);
    } catch (err) {
      showError(err.message || 'Failed to delete organization.');
    }
  };

  // Navigate to central subscription plans
  const handleGoToSubscriptions = () => {
    setIsCreateOrgModalOpen(false);
    if (onNavigate) {
      onNavigate('subscriptions');
    } else {
      window.location.hash = '#/subscriptions';
    }
  };

  return (
    <div style={{ maxWidth: '1360px', margin: '0 auto', paddingBottom: '3rem' }}>
      {/* ==================================================================== */}
      {/* 1. Header & Controls                                                 */}
      {/* ==================================================================== */}
      <div
        className="page-header"
        style={{
          display: 'flex',
          justifyContent: 'space-between',
          alignItems: 'center',
          gap: '1rem',
          flexWrap: 'wrap',
          marginBottom: '1.5rem',
          paddingBottom: '1.25rem',
          borderBottom: '1px solid var(--border-subtle)',
        }}
      >
        <div style={{ display: 'flex', alignItems: 'center', gap: '0.75rem' }}>
          <div
            style={{
              width: '40px',
              height: '40px',
              borderRadius: '10px',
              backgroundColor: 'rgba(23, 107, 112, 0.12)',
              color: 'var(--teal-primary)',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
            }}
          >
            <UtensilsCrossed size={22} />
          </div>
          <div>
            <h1 className="page-title" style={{ margin: 0, fontSize: '1.5rem', fontWeight: 700, color: 'var(--text-primary)' }}>
              OrderEasy Organizations
            </h1>
            <div style={{ fontSize: '0.8125rem', color: 'var(--text-secondary)', marginTop: '2px' }}>
              Manage OrderEasy businesses, restaurants, franchises and their subscription assignments.
            </div>
          </div>
        </div>

        <div style={{ display: 'flex', alignItems: 'center', gap: '0.75rem' }}>
          <button
            type="button"
            className="btn btn-secondary btn-sm"
            onClick={handleRefresh}
            disabled={isOrgsFetching || isPlansFetching}
            title="Refresh organizations list"
            style={{ display: 'flex', alignItems: 'center', gap: '0.4rem' }}
          >
            <RefreshCw size={14} className={isOrgsFetching || isPlansFetching ? 'spinner' : ''} />
            <span>{isOrgsFetching || isPlansFetching ? 'Refreshing...' : 'Refresh'}</span>
          </button>

          <button
            type="button"
            className="btn btn-primary"
            onClick={handleOpenCreateOrg}
            id="onboard-ordereasy-btn"
            style={{ display: 'flex', alignItems: 'center', gap: '0.5rem' }}
          >
            <Plus size={16} />
            <span>Onboard Business</span>
          </button>
        </div>
      </div>

      {/* ==================================================================== */}
      {/* 2. Search & Filter Bar                                               */}
      {/* ==================================================================== */}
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
            placeholder="Search by business name, owner, phone, email, or slug..."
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
            <option value="ALL">All Organizations</option>
            <option value="ACTIVE">Active Subscriptions</option>
            <option value="EXPIRED">Expired Subscriptions</option>
            <option value="LOCKED">Locked Accounts</option>
          </select>
        </div>
      </div>

      {/* ==================================================================== */}
      {/* 3. Organizations Table (10 Columns)                                  */}
      {/* ==================================================================== */}
      {isOrgsLoading ? (
        <div className="card" style={{ padding: '2rem' }}>
          <Skeleton height="2.5rem" style={{ marginBottom: '1rem' }} />
          <Skeleton height="2rem" style={{ marginBottom: '0.75rem' }} />
          <Skeleton height="2rem" style={{ marginBottom: '0.75rem' }} />
          <Skeleton height="2rem" />
        </div>
      ) : filteredOrganizations.length === 0 ? (
        <div
          className="card"
          style={{
            padding: '3.5rem 2rem',
            textAlign: 'center',
            color: 'var(--text-secondary)',
            backgroundColor: 'var(--bg-surface)',
          }}
        >
          <Building2 size={44} style={{ margin: '0 auto 1rem', opacity: 0.4, color: 'var(--teal-primary)' }} />
          <h3 style={{ fontSize: '1.125rem', fontWeight: 600, color: 'var(--text-primary)', marginBottom: '0.5rem' }}>
            No OrderEasy businesses found
          </h3>
          <p style={{ maxWidth: '440px', margin: '0 auto 1.5rem', fontSize: '0.875rem' }}>
            {searchQuery
              ? `No businesses match your search "${searchQuery}". Try a different keyword.`
              : 'Get started by onboarding your first OrderEasy business or restaurant franchise.'}
          </p>
          <button type="button" className="btn btn-primary" onClick={handleOpenCreateOrg}>
            <Plus size={16} />
            <span>Onboard Business</span>
          </button>
        </div>
      ) : (
        <>
        <div className="ordereasy-table-container">
          <table className="ordereasy-table">
            <thead>
              <tr>
                <th style={{ padding: '0.85rem 1rem', textAlign: 'left', fontSize: '0.75rem', fontWeight: 700, color: 'var(--text-secondary)', textTransform: 'uppercase' }}>
                  Business / Franchise
                </th>
                <th style={{ padding: '0.85rem 1rem', textAlign: 'left', fontSize: '0.75rem', fontWeight: 700, color: 'var(--text-secondary)', textTransform: 'uppercase' }}>
                  Contact Phone
                </th>
                <th style={{ padding: '0.85rem 1rem', textAlign: 'left', fontSize: '0.75rem', fontWeight: 700, color: 'var(--text-secondary)', textTransform: 'uppercase' }}>
                  Email
                </th>
                <th style={{ padding: '0.85rem 1rem', textAlign: 'left', fontSize: '0.75rem', fontWeight: 700, color: 'var(--text-secondary)', textTransform: 'uppercase' }}>
                  Subscription Plan
                </th>
                <th style={{ padding: '0.85rem 1rem', textAlign: 'left', fontSize: '0.75rem', fontWeight: 700, color: 'var(--text-secondary)', textTransform: 'uppercase' }}>
                  Expiry Date
                </th>
                <th style={{ padding: '0.85rem 1rem', textAlign: 'center', fontSize: '0.75rem', fontWeight: 700, color: 'var(--text-secondary)', textTransform: 'uppercase' }}>
                  Days Left
                </th>
                <th style={{ padding: '0.85rem 1rem', textAlign: 'left', fontSize: '0.75rem', fontWeight: 700, color: 'var(--text-secondary)', textTransform: 'uppercase' }}>
                  Outlets
                </th>
                <th style={{ padding: '0.85rem 1rem', textAlign: 'center', fontSize: '0.75rem', fontWeight: 700, color: 'var(--text-secondary)', textTransform: 'uppercase' }}>
                  Account Status
                </th>
                <th style={{ padding: '0.85rem 1rem', textAlign: 'right', fontSize: '0.75rem', fontWeight: 700, color: 'var(--text-secondary)', textTransform: 'uppercase' }}>
                  Actions
                </th>
              </tr>
            </thead>
            <tbody>
              {paginatedOrganizations.map((org) => {
                const orgId = org.id || org._id || org.slug;
                const orgName = org.name || org.businessName;
                const endDateValue = org.subscriptionEndDate || org.expireAt;
                const daysInfo = getSubscriptionDaysInfo(endDateValue, org.isExpired, org.daysRemaining);
                const isExp = daysInfo.isExpired;
                const isLocked = Boolean(org.isLocked || org.adminUser?.isLocked);
                const defaultOutlet = org.outlets?.[0];
                const matchedPlan = org.planId ? activePlans.find((p) => p.id === org.planId) : null;
                const resolvedPlanName =
                  matchedPlan?.name ||
                  org.plan?.name ||
                  (org.planName && org.planName !== 'Standard Plan' ? org.planName : null) ||
                  (org.subscriptionPlan && org.subscriptionPlan !== 'Standard Plan' ? org.subscriptionPlan : null) ||
                  org.planName ||
                  org.subscriptionPlan ||
                  'No Plan Assigned';
                const resolvedPlanPrice =
                  matchedPlan?.price !== undefined
                    ? matchedPlan.price
                    : org.planPrice !== undefined && org.planPrice !== null
                    ? org.planPrice
                    : org.plan?.price;

                return (
                  <tr
                    key={orgId}
                    style={{ borderBottom: '1px solid var(--border-subtle)', transition: 'background-color 0.15s ease' }}
                    className="table-row-hover"
                  >
                    {/* 1. Business / Franchise */}
                    <td style={{ padding: '1rem' }}>
                      <div style={{ fontWeight: 600, color: 'var(--text-primary)', fontSize: '0.9375rem' }}>
                        {orgName}
                      </div>
                    </td>

                    {/* 3. Contact Phone */}
                    <td style={{ padding: '1rem', fontSize: '0.875rem', color: 'var(--text-secondary)' }}>
                      <span style={{ fontFamily: 'monospace' }}>{org.phone || '—'}</span>
                    </td>

                    {/* 4. Email */}
                    <td style={{ fontSize: '0.8125rem', color: 'var(--text-secondary)' }}>
                      <span className="ordereasy-email-cell" title={org.email || ''}>
                        {org.email || '—'}
                      </span>
                    </td>

                    {/* 5. Subscription Plan */}
                    <td style={{ padding: '1rem' }}>
                      <div style={{ fontWeight: 600, fontSize: '0.8125rem', color: 'var(--teal-primary)' }}>
                        {resolvedPlanName}
                      </div>
                      {resolvedPlanPrice !== undefined && resolvedPlanPrice !== null && (
                        <div style={{ fontSize: '0.75rem', color: 'var(--text-secondary)', marginTop: '2px' }}>
                          ₹{Number(resolvedPlanPrice).toLocaleString('en-IN')}
                        </div>
                      )}
                    </td>

                    {/* 6. Expiry Date */}
                    <td style={{ padding: '1rem', fontSize: '0.8125rem', color: isExp ? 'var(--status-danger-text)' : 'var(--text-secondary)' }}>
                      {endDateValue
                        ? new Date(endDateValue).toLocaleDateString()
                        : 'No active plan'}
                    </td>

                    {/* 7. Days Left */}
                    <td style={{ padding: '1rem', textAlign: 'center' }}>
                      {!daysInfo.hasDate && !daysInfo.isExpired ? (
                        <Badge variant="neutral">—</Badge>
                      ) : daysInfo.isExpired ? (
                        <Badge variant="danger">Expired</Badge>
                      ) : daysInfo.expiresToday ? (
                        <Badge variant="warning">Expires Today</Badge>
                      ) : daysInfo.daysRemaining <= 7 ? (
                        <Badge variant="warning">
                          {daysInfo.daysRemaining} {daysInfo.daysRemaining === 1 ? 'day' : 'days'} left
                        </Badge>
                      ) : (
                        <Badge variant="success">{daysInfo.daysRemaining} days left</Badge>
                      )}
                    </td>

                    {/* 8. Outlets */}
                    <td style={{ padding: '1rem', fontSize: '0.8125rem' }}>
                      <div style={{ fontWeight: 500, color: 'var(--text-primary)' }}>
                        {defaultOutlet?.name || 'Main Branch'}
                      </div>
                      <div style={{ fontSize: '0.75rem', color: 'var(--text-secondary)', marginTop: '2px' }}>
                        {defaultOutlet?.openingTime && defaultOutlet?.closingTime
                          ? `${defaultOutlet.openingTime} - ${defaultOutlet.closingTime}`
                          : '09:00 AM - 11:00 PM'}
                      </div>
                    </td>

                    {/* 9. Account Status */}
                    <td style={{ padding: '1rem', textAlign: 'center' }}>
                      {isLocked ? (
                        <Badge variant="danger">
                          <Lock size={11} style={{ marginRight: '3px' }} />
                          Locked
                        </Badge>
                      ) : (
                        <Badge variant="success">
                          <Shield size={11} style={{ marginRight: '3px' }} />
                          Active
                        </Badge>
                      )}
                    </td>

                    {/* 10. Actions */}
                    <td style={{ padding: '1rem', textAlign: 'right' }}>
                      <div style={{ display: 'inline-flex', alignItems: 'center', gap: '0.35rem' }}>
                        {/* Unlock Action if locked */}
                        {isLocked && (
                          <Tooltip content="Unlock Admin Account">
                            <button
                              type="button"
                              className="btn btn-sm"
                              onClick={() => handleUnlockAccount(org)}
                              style={{ backgroundColor: 'var(--status-danger-bg)', color: 'var(--status-danger-text)', padding: '6px' }}
                            >
                              <Unlock size={14} />
                            </button>
                          </Tooltip>
                        )}

                        {/* Reset Credentials */}
                        <Tooltip content="Reset Admin Credentials">
                          <button
                            type="button"
                            className="btn btn-outline btn-sm"
                            onClick={() => handleOpenResetCreds(org)}
                            style={{ padding: '6px' }}
                          >
                            <KeyRound size={14} />
                          </button>
                        </Tooltip>

                        {/* Renew Plan */}
                        <Tooltip content="Renew or Switch Plan">
                          <button
                            type="button"
                            className="btn btn-outline btn-sm"
                            onClick={() => handleOpenRenewPlan(org)}
                            style={{ padding: '6px' }}
                          >
                            <CreditCard size={14} />
                          </button>
                        </Tooltip>

                        {/* View Details */}
                        <Tooltip content="View Details">
                          <button
                            type="button"
                            className="btn btn-outline btn-sm"
                            onClick={() => {
                              setSelectedOrg(org);
                              setIsDetailModalOpen(true);
                            }}
                            style={{ padding: '6px' }}
                          >
                            <Eye size={14} />
                          </button>
                        </Tooltip>

                        {/* Delete Organization */}
                        <Tooltip content="Delete Organization">
                          <button
                            type="button"
                            className="btn btn-outline btn-sm"
                            onClick={() => setDeletingOrg(org)}
                            style={{ padding: '6px', color: 'var(--status-danger-text)' }}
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
          totalItems={filteredOrganizations.length}
          pageSize={PAGE_SIZE}
          onPageChange={setCurrentPage}
        />
        </>
      )}

      {/* ==================================================================== */}
      {/* MODAL 1: Onboard New OrderEasy Business                              */}
      {/* ==================================================================== */}
      <Modal
        isOpen={isCreateOrgModalOpen}
        onClose={() => setIsCreateOrgModalOpen(false)}
        title="Onboard New OrderEasy Business"
        maxWidth="640px"
      >
        <form onSubmit={handleSubmitCreateOrg} style={{ display: 'flex', flexDirection: 'column', gap: '1rem' }}>
          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '1rem' }}>
            <div>
              <label className="form-label">
                Business / Restaurant Name <span style={{ color: 'var(--status-danger-text)' }}>*</span>
              </label>
              <input
                type="text"
                className="form-input"
                placeholder="e.g. Spice Symphony Bistro"
                value={orgFormData.businessName}
                onChange={(e) => setOrgFormData({ ...orgFormData, businessName: e.target.value })}
                required
              />
            </div>

            <div>
              <label className="form-label">
                Owner / Administrator Name <span style={{ color: 'var(--status-danger-text)' }}>*</span>
              </label>
              <input
                type="text"
                className="form-input"
                placeholder="e.g. Rahul Sharma"
                value={orgFormData.ownerName}
                onChange={(e) => setOrgFormData({ ...orgFormData, ownerName: e.target.value })}
                required
              />
            </div>
          </div>

          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '1rem' }}>
            <div>
              <label className="form-label">
                Contact Phone <span style={{ color: 'var(--status-danger-text)' }}>*</span>
              </label>
              <input
                type="text"
                className="form-input"
                placeholder="e.g. 9876543210"
                value={orgFormData.phone}
                onChange={(e) => setOrgFormData({ ...orgFormData, phone: e.target.value })}
                required
              />
            </div>

            <div>
              <label className="form-label">Email Address (Optional)</label>
              <input
                type="email"
                className="form-input"
                placeholder="owner@restaurant.com"
                value={orgFormData.email}
                onChange={(e) => setOrgFormData({ ...orgFormData, email: e.target.value })}
              />
            </div>
          </div>

          {/* Subscription Plan Selection (Must be fetched from Central Catalog) */}
          <div>
            <label className="form-label">
              OrderEasy Subscription Plan <span style={{ color: 'var(--status-danger-text)' }}>*</span>
            </label>
            {activePlans.length === 0 ? (
              <div
                style={{
                  padding: '1rem',
                  backgroundColor: 'var(--status-warning-bg)',
                  border: '1px solid var(--status-warning-border)',
                  borderRadius: '8px',
                  display: 'flex',
                  flexDirection: 'column',
                  gap: '0.75rem',
                }}
              >
                <div style={{ fontSize: '0.8125rem', color: 'var(--status-warning-text)', lineHeight: 1.5 }}>
                  No active subscription plans are currently available. Please create and activate a plan from the Final QMS Subscription Plans section.
                </div>
                <div>
                  <button
                    type="button"
                    className="btn btn-primary btn-sm"
                    onClick={handleGoToSubscriptions}
                    style={{ display: 'inline-flex', alignItems: 'center', gap: '0.4rem' }}
                  >
                    <ExternalLink size={14} />
                    <span>Go to Subscription Plans</span>
                  </button>
                </div>
              </div>
            ) : (
              <select
                className="form-select"
                value={orgFormData.planId}
                onChange={(e) => setOrgFormData({ ...orgFormData, planId: e.target.value })}
                required
              >
                {activePlans.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.name} — ₹{Number(p.price).toLocaleString('en-IN')} ({formatPlanDuration(p.validityDuration, p.billingPeriodUnit || 'Month')})
                  </option>
                ))}
              </select>
            )}
            <div style={{ fontSize: '0.75rem', color: 'var(--text-secondary)', marginTop: '4px' }}>
              Only active plans from the central Final QMS catalog can be assigned.
            </div>
          </div>

          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '1rem' }}>
            <div>
              <label className="form-label">Custom Admin Username (Optional)</label>
              <input
                type="text"
                className="form-input"
                placeholder="Leave blank for auto-generated"
                value={orgFormData.username}
                onChange={(e) => setOrgFormData({ ...orgFormData, username: e.target.value })}
              />
            </div>

            <div>
              <label className="form-label">Initial Password (Optional)</label>
              <input
                type="password"
                className="form-input"
                placeholder="Leave blank for secure auto-generation"
                value={orgFormData.password}
                onChange={(e) => setOrgFormData({ ...orgFormData, password: e.target.value })}
              />
            </div>
          </div>

          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr 1fr', gap: '0.75rem' }}>
            <div>
              <label className="form-label">Default Outlet Name</label>
              <input
                type="text"
                className="form-input"
                placeholder="Main Branch"
                value={orgFormData.outletName}
                onChange={(e) => setOrgFormData({ ...orgFormData, outletName: e.target.value })}
              />
            </div>
            <div>
              <label className="form-label">Opening Time</label>
              <input
                type="text"
                className="form-input"
                placeholder="09:00 AM"
                value={orgFormData.openingTime}
                onChange={(e) => setOrgFormData({ ...orgFormData, openingTime: e.target.value })}
              />
            </div>
            <div>
              <label className="form-label">Closing Time</label>
              <input
                type="text"
                className="form-input"
                placeholder="11:00 PM"
                value={orgFormData.closingTime}
                onChange={(e) => setOrgFormData({ ...orgFormData, closingTime: e.target.value })}
              />
            </div>
          </div>

          <div>
            <label className="form-label">Description / Notes (Optional)</label>
            <textarea
              className="form-input"
              rows={2}
              placeholder="Fast casual dining, cloud kitchen, multi-outlet franchise..."
              value={orgFormData.description}
              onChange={(e) => setOrgFormData({ ...orgFormData, description: e.target.value })}
            />
          </div>

          <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '0.75rem', marginTop: '1rem' }}>
            <button
              type="button"
              className="btn btn-outline"
              onClick={() => setIsCreateOrgModalOpen(false)}
            >
              Cancel
            </button>
            <button
              type="submit"
              className="btn btn-primary"
              disabled={createOrgMutation.isPending || activePlans.length === 0}
            >
              {createOrgMutation.isPending ? 'Onboarding...' : 'Onboard Business'}
            </button>
          </div>
        </form>
      </Modal>

      {/* ==================================================================== */}
      {/* MODAL 2: Admin Credentials Display                                   */}
      {/* ==================================================================== */}
      <Modal
        isOpen={Boolean(onboardCredentials)}
        onClose={() => {
          setOnboardCredentials(null);
          setCopiedPassword(false);
        }}
        title="Admin Credentials Generated"
        maxWidth="480px"
      >
        <div style={{ textAlign: 'center', marginBottom: '1.25rem' }}>
          <div
            style={{
              width: '52px',
              height: '52px',
              borderRadius: '50%',
              backgroundColor: 'var(--status-success-bg)',
              color: 'var(--status-success-text)',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              margin: '0 auto 0.75rem',
            }}
          >
            <CheckCircle2 size={30} />
          </div>
          <h3 style={{ margin: 0, fontSize: '1.25rem', fontWeight: 700, color: 'var(--text-primary)' }}>
            Franchise Onboarded!
          </h3>
          <p style={{ fontSize: '0.875rem', color: 'var(--text-secondary)', marginTop: '0.25rem' }}>
            Securely copy the generated login credentials below and provide them to the business administrator.
          </p>
        </div>

        <div
          style={{
            backgroundColor: 'var(--bg-app)',
            border: '1px solid var(--border-subtle)',
            borderRadius: '10px',
            padding: '1rem',
            marginBottom: '1.25rem',
          }}
        >
          <div style={{ marginBottom: '0.75rem' }}>
            <span style={{ fontSize: '0.75rem', color: 'var(--text-secondary)', fontWeight: 600, textTransform: 'uppercase' }}>
              Username
            </span>
            <div style={{ fontSize: '1rem', fontWeight: 700, fontFamily: 'monospace', color: 'var(--text-primary)', marginTop: '2px' }}>
              {onboardCredentials?.username}
            </div>
          </div>

          <div>
            <span style={{ fontSize: '0.75rem', color: 'var(--text-secondary)', fontWeight: 600, textTransform: 'uppercase' }}>
              Initial Password
            </span>
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginTop: '2px' }}>
              <span style={{ fontSize: '1.125rem', fontWeight: 800, fontFamily: 'monospace', color: 'var(--teal-primary)' }}>
                {onboardCredentials?.initialPassword}
              </span>
              <button
                type="button"
                className="btn btn-outline btn-sm"
                onClick={() => {
                  navigator.clipboard.writeText(onboardCredentials?.initialPassword || '');
                  setCopiedPassword(true);
                  setTimeout(() => setCopiedPassword(false), 2000);
                }}
                style={{ display: 'flex', alignItems: 'center', gap: '4px' }}
              >
                {copiedPassword ? <Check size={14} color="var(--status-success-text)" /> : <Copy size={14} />}
                <span>{copiedPassword ? 'Copied' : 'Copy'}</span>
              </button>
            </div>
          </div>
        </div>

        <div style={{ fontSize: '0.75rem', color: 'var(--text-secondary)', lineHeight: 1.5, marginBottom: '1.25rem' }}>
          * For security, the initial password is hash-encrypted in the database. The user will be asked to update their password upon first login.
        </div>

        <button
          type="button"
          className="btn btn-primary"
          style={{ width: '100%' }}
          onClick={() => {
            setOnboardCredentials(null);
            setCopiedPassword(false);
          }}
        >
          Done
        </button>
      </Modal>

      {/* ==================================================================== */}
      {/* MODAL 3: Reset Credentials                                           */}
      {/* ==================================================================== */}
      <Modal
        isOpen={isResetCredsModalOpen}
        onClose={() => setIsResetCredsModalOpen(false)}
        title={`Reset Credentials — ${selectedOrg?.name || ''}`}
        maxWidth="500px"
      >
        <form onSubmit={handleSubmitResetCreds} style={{ display: 'flex', flexDirection: 'column', gap: '1rem' }}>
          <div>
            <label className="form-label">New Username (Optional)</label>
            <input
              type="text"
              className="form-input"
              placeholder="e.g. spice_admin_new"
              value={resetCredsForm.newUsername}
              onChange={(e) => setResetCredsForm({ ...resetCredsForm, newUsername: e.target.value })}
            />
          </div>

          <div>
            <label className="form-label">New Password (Optional)</label>
            <input
              type="password"
              className="form-input"
              placeholder="Minimum 6 characters"
              value={resetCredsForm.newPassword}
              onChange={(e) => setResetCredsForm({ ...resetCredsForm, newPassword: e.target.value })}
            />
          </div>

          <div>
            <label className="form-label">New Contact Phone (Optional)</label>
            <input
              type="text"
              className="form-input"
              placeholder="e.g. 9876543210"
              value={resetCredsForm.newPhone}
              onChange={(e) => setResetCredsForm({ ...resetCredsForm, newPhone: e.target.value })}
            />
          </div>

          <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', marginTop: '0.25rem' }}>
            <input
              type="checkbox"
              id="unlockCheckbox"
              checked={resetCredsForm.unlock}
              onChange={(e) => setResetCredsForm({ ...resetCredsForm, unlock: e.target.checked })}
            />
            <label htmlFor="unlockCheckbox" style={{ fontSize: '0.875rem', color: 'var(--text-primary)', cursor: 'pointer' }}>
              Unlock account (clear failed attempts and lock period)
            </label>
          </div>

          <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '0.75rem', marginTop: '1rem' }}>
            <button
              type="button"
              className="btn btn-outline"
              onClick={() => setIsResetCredsModalOpen(false)}
            >
              Cancel
            </button>
            <button
              type="submit"
              className="btn btn-primary"
              disabled={resetCredsMutation.isPending}
            >
              {resetCredsMutation.isPending ? 'Updating...' : 'Update Credentials'}
            </button>
          </div>
        </form>
      </Modal>

      {/* ==================================================================== */}
      {/* MODAL 4: Renew / Switch Subscription Plan                            */}
      {/* ==================================================================== */}
      <Modal
        isOpen={isRenewModalOpen}
        onClose={() => setIsRenewModalOpen(false)}
        title={`Renew / Switch Plan — ${selectedOrg?.name || ''}`}
        maxWidth="500px"
      >
        <form onSubmit={handleSubmitRenewPlan} style={{ display: 'flex', flexDirection: 'column', gap: '1rem' }}>
          <div>
            <label className="form-label">
              Select New Subscription Plan <span style={{ color: 'var(--status-danger-text)' }}>*</span>
            </label>
            {activePlans.length === 0 ? (
              <div style={{ fontSize: '0.8125rem', color: 'var(--status-warning-text)' }}>
                No active subscription plans found. Please create one in Subscription Plans first.
              </div>
            ) : (
              <select
                className="form-select"
                value={renewPlanForm.planId}
                onChange={(e) => setRenewPlanForm({ planId: e.target.value })}
                required
              >
                {activePlans.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.name} — ₹{Number(p.price).toLocaleString('en-IN')} ({formatPlanDuration(p.validityDuration, p.billingPeriodUnit || 'Month')})
                  </option>
                ))}
              </select>
            )}
            <div style={{ fontSize: '0.75rem', color: 'var(--text-secondary)', marginTop: '4px' }}>
              The franchise expiration date will be extended based on the selected plan duration.
            </div>
          </div>

          <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '0.75rem', marginTop: '1rem' }}>
            <button
              type="button"
              className="btn btn-outline"
              onClick={() => setIsRenewModalOpen(false)}
            >
              Cancel
            </button>
            <button
              type="submit"
              className="btn btn-primary"
              disabled={renewPlanMutation.isPending || activePlans.length === 0}
            >
              {renewPlanMutation.isPending ? 'Renewing...' : 'Renew / Switch Plan'}
            </button>
          </div>
        </form>
      </Modal>

      {/* ==================================================================== */}
      {/* MODAL 5: Business Details View                                       */}
      {/* ==================================================================== */}
      <Modal
        isOpen={isDetailModalOpen}
        onClose={() => setIsDetailModalOpen(false)}
        title={`Business Details — ${selectedOrg?.name || ''}`}
        maxWidth="580px"
      >
        {selectedOrg && (
          <div style={{ display: 'flex', flexDirection: 'column', gap: '1rem' }}>
            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '1rem' }}>
              <div>
                <span style={{ fontSize: '0.75rem', color: 'var(--text-secondary)', fontWeight: 600 }}>BUSINESS NAME</span>
                <div style={{ fontSize: '1rem', fontWeight: 700, color: 'var(--text-primary)' }}>{selectedOrg.name}</div>
              </div>
              <div>
                <span style={{ fontSize: '0.75rem', color: 'var(--text-secondary)', fontWeight: 600 }}>ADMINISTRATOR</span>
                <div style={{ fontSize: '1rem', fontWeight: 600, color: 'var(--text-primary)' }}>
                  {selectedOrg.ownerName || selectedOrg.adminUser?.name || 'Admin'}
                </div>
              </div>
            </div>

            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '1rem' }}>
              <div>
                <span style={{ fontSize: '0.75rem', color: 'var(--text-secondary)', fontWeight: 600 }}>PHONE</span>
                <div style={{ fontSize: '0.9375rem', fontFamily: 'monospace' }}>{selectedOrg.phone || '—'}</div>
              </div>
              <div>
                <span style={{ fontSize: '0.75rem', color: 'var(--text-secondary)', fontWeight: 600 }}>EMAIL</span>
                <div style={{ fontSize: '0.9375rem' }}>{selectedOrg.email || '—'}</div>
              </div>
            </div>

            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '1rem' }}>
              <div>
                <span style={{ fontSize: '0.75rem', color: 'var(--text-secondary)', fontWeight: 600 }}>PLAN</span>
                <div style={{ fontSize: '0.9375rem', fontWeight: 600, color: 'var(--teal-primary)' }}>
                  {selectedOrg.planName || 'Standard Plan'}
                </div>
              </div>
              <div>
                <span style={{ fontSize: '0.75rem', color: 'var(--text-secondary)', fontWeight: 600 }}>EXPIRATION DATE</span>
                <div style={{ fontSize: '0.9375rem' }}>
                  {selectedOrg.subscriptionEndDate
                    ? new Date(selectedOrg.subscriptionEndDate).toLocaleDateString()
                    : 'Active'}
                </div>
              </div>
            </div>

            {selectedOrg.outlets && selectedOrg.outlets.length > 0 && (
              <div style={{ borderTop: '1px solid var(--border-subtle)', paddingTop: '0.75rem' }}>
                <span style={{ fontSize: '0.75rem', color: 'var(--text-secondary)', fontWeight: 600, textTransform: 'uppercase' }}>
                  Registered Outlets ({selectedOrg.outlets.length})
                </span>
                <div style={{ display: 'flex', flexDirection: 'column', gap: '0.5rem', marginTop: '0.5rem' }}>
                  {selectedOrg.outlets.map((out) => (
                    <div
                      key={out.id}
                      style={{
                        padding: '0.625rem',
                        backgroundColor: 'var(--bg-app)',
                        borderRadius: '6px',
                        display: 'flex',
                        justifyContent: 'space-between',
                        alignItems: 'center',
                      }}
                    >
                      <div>
                        <div style={{ fontWeight: 600, fontSize: '0.875rem' }}>{out.name}</div>
                        <div style={{ fontSize: '0.75rem', color: 'var(--text-secondary)' }}>
                          Hours: {out.openingTime || '09:00 AM'} - {out.closingTime || '11:00 PM'} {out.phone ? `• Phone: ${out.phone}` : ''}
                        </div>
                      </div>
                      <Badge variant={out.isOpen ? 'success' : 'neutral'}>
                        {out.isOpen ? 'Open' : 'Closed'}
                      </Badge>
                    </div>
                  ))}
                </div>
              </div>
            )}

            <div style={{ display: 'flex', justifyContent: 'flex-end', marginTop: '0.5rem' }}>
              <button
                type="button"
                className="btn btn-outline"
                onClick={() => setIsDetailModalOpen(false)}
              >
                Close
              </button>
            </div>
          </div>
        )}
      </Modal>

      {/* ==================================================================== */}
      {/* MODAL 6: Delete Confirmation                                         */}
      {/* ==================================================================== */}
      <Modal
        isOpen={Boolean(deletingOrg)}
        onClose={() => setDeletingOrg(null)}
        title="Delete OrderEasy Organization"
        maxWidth="440px"
      >
        <div style={{ textAlign: 'center', marginBottom: '1.25rem' }}>
          <AlertTriangle size={36} color="var(--status-danger-text)" style={{ margin: '0 auto 0.5rem' }} />
          <h3 style={{ margin: 0, fontSize: '1.125rem', fontWeight: 700, color: 'var(--text-primary)' }}>
            Confirm Deletion
          </h3>
          <p style={{ fontSize: '0.875rem', color: 'var(--text-secondary)', marginTop: '0.5rem' }}>
            Are you sure you want to delete <strong>{deletingOrg?.name}</strong> from Final QMS? This action cannot be undone.
          </p>
        </div>

        <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '0.75rem' }}>
          <button
            type="button"
            className="btn btn-outline"
            onClick={() => setDeletingOrg(null)}
          >
            Cancel
          </button>
          <button
            type="button"
            className="btn btn-danger"
            onClick={handleDeleteOrg}
            disabled={deleteOrgMutation.isPending}
          >
            {deleteOrgMutation.isPending ? 'Deleting...' : 'Delete Organization'}
          </button>
        </div>
      </Modal>
    </div>
  );
}
