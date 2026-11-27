// ==============================================================================
// Central Subscription Plans Management — QMS
// Unified plan lifecycle stored in PostgreSQL; single source of truth for all products
// ==============================================================================

import React, { useState, useMemo } from 'react';
import {
  CreditCard,
  Plus,
  RefreshCw,
  Edit,
  Trash2,
  CheckCircle2,
  XCircle,
  Search,
  Filter,
  Calendar,
  Check,
  ShieldCheck,
  Loader2,
  AlertTriangle,
} from 'lucide-react';
import {
  useSubscriptionPlans,
  useCreateSubscriptionPlan,
  useUpdateSubscriptionPlan,
  useToggleSubscriptionPlanStatus,
  useDeleteSubscriptionPlan,
} from '../hooks/useSubscriptions';
import { useToast } from '../context/ToastContext';
import { formatPlanDuration } from '../utils/subscriptionCalculator';
import Skeleton from '../components/common/Skeleton';
import Badge from '../components/common/Badge';
import Modal from '../components/common/Modal';

export default function SubscriptionPlans() {
  const { showSuccess, showError } = useToast();

  const [searchQuery, setSearchQuery] = useState('');
  const [productFilter, setProductFilter] = useState('ALL');
  const [statusFilter, setStatusFilter] = useState('ALL');

  // Queries
  const {
    data: plans = [],
    isLoading,
    isFetching,
    isError,
    error,
    refetch,
  } = useSubscriptionPlans(statusFilter);

  // Mutations
  const createPlanMutation = useCreateSubscriptionPlan();
  const updatePlanMutation = useUpdateSubscriptionPlan();
  const toggleStatusMutation = useToggleSubscriptionPlanStatus();
  const deletePlanMutation = useDeleteSubscriptionPlan();

  // Modal states
  const [isCreateModalOpen, setIsCreateModalOpen] = useState(false);
  const [editingPlan, setEditingPlan] = useState(null);
  const [deletingPlan, setDeletingPlan] = useState(null);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [togglingPlanId, setTogglingPlanId] = useState(null);

  // Initial Form State
  const initialFormState = {
    name: '',
    description: '',
    price: '',
    validityDuration: '1',
    billingPeriodUnit: 'Month',
    status: 'Active',
  };

  const [formData, setFormData] = useState(initialFormState);

  // Filter plans by search query and product
  const filteredPlans = useMemo(() => {
    const list = Array.isArray(plans) ? plans : [];
    return list.filter((plan) => {
      if (!plan) return false;
      const name = plan.name || '';
      const desc = plan.description || '';
      const matchesSearch =
        name.toLowerCase().includes(searchQuery.toLowerCase()) ||
        desc.toLowerCase().includes(searchQuery.toLowerCase());

      const matchesProduct =
        productFilter === 'ALL' ||
        (productFilter === 'COMMON' && (!plan.product || plan.product === 'COMMON')) ||
        (productFilter === 'ORDEREASY' && plan.product === 'ORDEREASY');

      return matchesSearch && matchesProduct;
    });
  }, [plans, searchQuery, productFilter]);

  // Open Create Form
  const handleOpenCreate = () => {
    setFormData(initialFormState);
    setIsCreateModalOpen(true);
  };

  // Open Edit Form
  const handleOpenEdit = (plan) => {
    setEditingPlan(plan);
    setFormData({
      name: plan.name || '',
      description: plan.description || '',
      price: plan.price !== undefined ? String(plan.price) : '',
      validityDuration: plan.validityDuration !== undefined ? String(plan.validityDuration) : '1',
      billingPeriodUnit: 'Month',
      status: plan.status || 'Active',
    });
  };

  // Form Validation
  const validateForm = () => {
    if (!formData.name.trim()) {
      showError('Plan Name is required.');
      return false;
    }
    if (formData.name.trim().length < 2) {
      showError('Plan Name must be at least 2 characters.');
      return false;
    }
    if (formData.price === '' || formData.price === null) {
      showError('Price / Amount (₹) is required.');
      return false;
    }
    const numPrice = parseFloat(formData.price);
    if (isNaN(numPrice) || numPrice < 0) {
      showError('Price must be a valid non-negative amount.');
      return false;
    }
    if (!formData.validityDuration) {
      showError('Validity Duration is required.');
      return false;
    }
    const numDuration = parseInt(formData.validityDuration, 10);
    if (isNaN(numDuration) || numDuration <= 0) {
      showError('Validity Duration must be a positive whole number of months (e.g. 1, 3, 6, 12).');
      return false;
    }
    if (!['Active', 'Inactive'].includes(formData.status)) {
      showError("Plan Status must be 'Active' or 'Inactive'.");
      return false;
    }
    return true;
  };

  // Submit Create Plan
  const handleCreateSubmit = async (e) => {
    e.preventDefault();
    if (!validateForm() || isSubmitting) return;

    setIsSubmitting(true);
    try {
      const payload = {
        name: formData.name.trim(),
        description: formData.description.trim() || null,
        price: parseFloat(formData.price),
        validityDuration: parseInt(formData.validityDuration, 10),
        billingPeriodUnit: 'Month',
        status: formData.status,
      };

      const created = await createPlanMutation.mutateAsync(payload);
      showSuccess(`Subscription plan '${created.name}' created successfully.`);
      setIsCreateModalOpen(false);
      setFormData(initialFormState);
    } catch (err) {
      showError(err.message || 'Failed to create subscription plan.');
    } finally {
      setIsSubmitting(false);
    }
  };

  // Submit Edit Plan
  const handleEditSubmit = async (e) => {
    e.preventDefault();
    if (!editingPlan || !validateForm() || isSubmitting) return;

    setIsSubmitting(true);
    try {
      const payload = {
        name: formData.name.trim(),
        description: formData.description.trim() || null,
        price: parseFloat(formData.price),
        validityDuration: parseInt(formData.validityDuration, 10),
        billingPeriodUnit: 'Month',
        status: formData.status,
      };

      const updated = await updatePlanMutation.mutateAsync({ id: editingPlan.id, payload });
      showSuccess(`Subscription plan '${updated.name}' updated successfully.`);
      setEditingPlan(null);
    } catch (err) {
      showError(err.message || 'Failed to update subscription plan.');
    } finally {
      setIsSubmitting(false);
    }
  };

  // Toggle Plan Status (Active <-> Inactive) with Optimistic UI & Inflight Protection
  const handleToggleStatus = async (plan) => {
    if (togglingPlanId) return; // Prevent concurrent/duplicate clicks
    const nextStatus = plan.status === 'Active' ? 'Inactive' : 'Active';
    setTogglingPlanId(plan.id);
    try {
      await toggleStatusMutation.mutateAsync({ id: plan.id, status: nextStatus });
      showSuccess(`Plan '${plan.name}' is now ${nextStatus}.`);
    } catch (err) {
      showError(err.message || 'Failed to update plan status.');
    } finally {
      setTogglingPlanId(null);
    }
  };

  // Delete Plan
  const handleDeleteSubmit = async () => {
    if (!deletingPlan || isSubmitting) return;

    setIsSubmitting(true);
    try {
      await deletePlanMutation.mutateAsync(deletingPlan.id);
      showSuccess(`Plan '${deletingPlan.name}' deleted successfully.`);
      setDeletingPlan(null);
    } catch (err) {
      showError(err.message || 'Failed to delete subscription plan.');
    } finally {
      setIsSubmitting(false);
    }
  };

  // Shared Form Fields component
  const renderPlanFormFields = () => (
    <>
      {/* Plan Name */}
      <div className="form-group">
        <label htmlFor="plan-name" className="form-label">
          Plan Name *
        </label>
        <input
          id="plan-name"
          type="text"
          className="form-input"
          placeholder="e.g. Standard Medical Tier, Enterprise Annual"
          value={formData.name}
          onChange={(e) => setFormData({ ...formData, name: e.target.value })}
          required
          autoFocus
        />
        <div className="form-help">Enter a distinctive name for this subscription plan.</div>
      </div>

      {/* Description */}
      <div className="form-group">
        <label htmlFor="plan-description" className="form-label">
          Description (Optional)
        </label>
        <textarea
          id="plan-description"
          className="form-textarea"
          rows={3}
          placeholder="Describe the plan benefits, duration privileges, or tenant entitlements..."
          value={formData.description}
          onChange={(e) => setFormData({ ...formData, description: e.target.value })}
        />
      </div>

      {/* Price / Amount (₹) */}
      <div className="form-group">
        <label htmlFor="plan-price" className="form-label">
          Price / Amount (₹) *
        </label>
        <div style={{ position: 'relative', display: 'flex', alignItems: 'center' }}>
          <span
            style={{
              position: 'absolute',
              left: '0.875rem',
              color: '#475569',
              fontWeight: 600,
              fontSize: '1rem',
              pointerEvents: 'none',
            }}
          >
            ₹
          </span>
          <input
            id="plan-price"
            type="number"
            min="0"
            step="0.01"
            className="form-input"
            style={{ paddingLeft: '2.25rem' }}
            placeholder="e.g. 4999.00"
            value={formData.price}
            onChange={(e) => setFormData({ ...formData, price: e.target.value })}
            required
          />
        </div>
        <div className="form-help">Enter valid non-negative subscription amount in INR (₹).</div>
      </div>

      {/* Validity Duration (Months) */}
      <div className="form-grid-2">
        <div className="form-group">
          <label htmlFor="plan-validity-duration" className="form-label">
            Validity Duration (Months) *
          </label>
          <input
            id="plan-validity-duration"
            type="number"
            min="1"
            step="1"
            className="form-input"
            placeholder="e.g. 1, 3, 6, 12"
            value={formData.validityDuration}
            onChange={(e) => setFormData({ ...formData, validityDuration: e.target.value })}
            required
          />
          <div className="form-help">Number of months the subscription remains active.</div>
        </div>

        <div className="form-group">
          <label className="form-label">Billing Unit</label>
          <input
            type="text"
            className="form-input"
            value="Month(s)"
            disabled
            style={{ backgroundColor: '#f8fafc', color: '#64748b' }}
          />
          <div className="form-help">Fixed unit.</div>
        </div>
      </div>

      {/* Validity Preview Chip */}
      {formData.validityDuration && parseInt(formData.validityDuration, 10) > 0 && (
        <div
          style={{
            marginTop: '-0.25rem',
            marginBottom: '1rem',
            padding: '0.5rem 0.75rem',
            backgroundColor: '#eff6ff',
            border: '1px solid #bfdbfe',
            borderRadius: '6px',
            fontSize: '0.8125rem',
            color: '#1d4ed8',
            display: 'flex',
            alignItems: 'center',
            gap: '0.5rem',
          }}
        >
          <span>Calculated Subscription Term:</span>
          <strong>{formatPlanDuration(formData.validityDuration, 'Month')}</strong>
        </div>
      )}

      {/* Standard Inclusions Note */}
      <div
        style={{
          marginBottom: '1rem',
          padding: '0.75rem',
          backgroundColor: '#f8fafc',
          border: '1px solid #e2e8f0',
          borderRadius: '8px',
          fontSize: '0.8125rem',
          color: '#334155',
        }}
      >
        <div style={{ fontWeight: 600, marginBottom: '0.25rem', display: 'flex', alignItems: 'center', gap: '0.35rem' }}>
          <ShieldCheck size={15} color="#059669" />
          Standard Inclusions (All Plans):
        </div>
        <ul style={{ margin: 0, paddingLeft: '1.25rem', lineHeight: '1.5' }}>
          <li>Unlimited staff and user accounts</li>
          <li>Complete product feature access (no artificial caps)</li>
        </ul>
      </div>

      {/* Plan Status */}
      <div className="form-group">
        <label htmlFor="plan-status" className="form-label">
          Plan Status *
        </label>
        <select
          id="plan-status"
          className="form-select"
          value={formData.status}
          onChange={(e) => setFormData({ ...formData, status: e.target.value })}
          required
        >
          <option value="Active">Active (Available for assignment)</option>
          <option value="Inactive">Inactive (Hidden from assignment dropdowns)</option>
        </select>
        <div className="form-help">
          Only active plans can be assigned to organizations in MediScan, RedCarpet, and OrderEasy.
        </div>
      </div>
    </>
  );

  return (
    <div>
      {/* Page Header */}
      <div className="page-header" style={{ marginBottom: '1.5rem' }}>
        <div>
          <div style={{ display: 'flex', alignItems: 'center', gap: '0.75rem' }}>
            <div
              style={{
                width: '36px',
                height: '36px',
                borderRadius: '8px',
                backgroundColor: 'var(--status-info-bg)',
                border: '1px solid var(--status-info-border)',
                color: 'var(--teal-primary)',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                boxShadow: 'var(--shadow-xs)',
              }}
            >
              <CreditCard size={20} />
            </div>
            <div>
              <h2 className="page-title" style={{ margin: 0 }}>Subscription Plans</h2>
              <div style={{ fontSize: '0.8125rem', color: 'var(--text-secondary)', marginTop: '0.125rem' }}>
                Single source of truth for MediScan, RedCarpet, and OrderEasy subscriptions
              </div>
            </div>
          </div>
        </div>

        <div className="page-header-actions" style={{ display: 'flex', gap: '0.75rem', alignItems: 'center' }}>
          <button
            type="button"
            className="btn btn-secondary btn-sm"
            onClick={() => refetch()}
            disabled={isLoading || isFetching}
            title="Refresh plans from database"
          >
            <RefreshCw size={14} className={(isLoading || isFetching) ? 'spinner' : ''} />
            {(isLoading || isFetching) ? 'Refreshing...' : 'Refresh'}
          </button>
          <button
            type="button"
            className="btn btn-primary"
            onClick={handleOpenCreate}
            id="create-subscription-plan-btn"
          >
            <Plus size={16} />
            Create Plan
          </button>
        </div>
      </div>

      {/* Search & Filter Toolbar */}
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
              color: '#94a3b8',
              pointerEvents: 'none',
            }}
          >
            <Search size={16} />
          </div>
          <input
            type="text"
            className="form-input"
            style={{ paddingLeft: '2.25rem' }}
            placeholder="Search plans by name or description..."
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
          />
        </div>

        <div style={{ display: 'flex', alignItems: 'center', gap: '0.75rem', flexWrap: 'wrap' }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', fontSize: '0.875rem', color: '#64748b' }}>
            <span>Product:</span>
          </div>
          <select
            className="form-select"
            style={{ width: 'auto', padding: '0.5rem 2rem 0.5rem 0.75rem' }}
            value={productFilter}
            onChange={(e) => setProductFilter(e.target.value)}
          >
            <option value="ALL">All Products (MediScan • RedCarpet • OrderEasy)</option>
            <option value="COMMON">Common Plans</option>
            <option value="ORDEREASY">OrderEasy Plans</option>
          </select>

          <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', fontSize: '0.875rem', color: '#64748b', marginLeft: '0.5rem' }}>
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
            <option value="Active">Active Plans Only</option>
            <option value="Inactive">Inactive Plans Only</option>
          </select>
        </div>
      </div>

      {/* Plans Listing / Cards View */}
      {isError ? (
        <div
          className="card"
          style={{
            padding: '2.5rem 2rem',
            textAlign: 'center',
            backgroundColor: '#fff5f5',
            border: '1px solid #fed7d7',
            borderRadius: '12px',
            marginBottom: '1.5rem',
          }}
        >
          <div
            style={{
              width: '42px',
              height: '42px',
              borderRadius: '50%',
              backgroundColor: '#fed7d7',
              color: '#c53030',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              margin: '0 auto 1rem',
            }}
          >
            <AlertTriangle size={22} />
          </div>
          <h3 style={{ fontSize: '1.125rem', fontWeight: 600, color: '#9b2c2c', marginBottom: '0.5rem' }}>
            Unable to load subscription plans
          </h3>
          <p style={{ maxWidth: '500px', margin: '0 auto 1.25rem', fontSize: '0.875rem', color: '#742a2a' }}>
            {error?.message || 'Database connection error. Neon PostgreSQL may be resuming from standby.'}
          </p>
          <button
            type="button"
            className="btn btn-secondary"
            onClick={() => refetch()}
            disabled={isFetching}
          >
            <RefreshCw size={14} className={isFetching ? 'spinner' : ''} />
            {isFetching ? 'Retrying...' : 'Retry Loading Plans'}
          </button>
        </div>
      ) : isLoading ? (
        <div className="plans-grid">
          {[1, 2, 3].map((i) => (
            <div key={i} className="card" style={{ padding: '1.5rem', minHeight: '230px' }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: '1rem' }}>
                <Skeleton width="60%" height="1.5rem" />
                <Skeleton width="64px" height="1.25rem" />
              </div>
              <Skeleton width="45%" height="2rem" style={{ marginBottom: '0.75rem' }} />
              <Skeleton width="40%" height="1.25rem" style={{ marginBottom: '1rem' }} />
              <Skeleton width="100%" height="2.5rem" style={{ marginBottom: '1.25rem' }} />
              <Skeleton width="100%" height="2.25rem" />
            </div>
          ))}
        </div>
      ) : filteredPlans.length > 0 ? (
        <div className="plans-grid">
          {filteredPlans.map((plan) => (
            <div
              key={plan.id}
              className="card"
              style={{
                display: 'flex',
                flexDirection: 'column',
                justifyContent: 'space-between',
                padding: '1.5rem',
                borderRadius: '12px',
                border: plan.status === 'Active' ? '1px solid var(--border-default)' : '1px dashed var(--border-default)',
                backgroundColor: plan.status === 'Active' ? 'var(--bg-surface)' : 'var(--bg-surface-alt)',
                boxShadow: plan.status === 'Active' ? 'var(--shadow-xs)' : 'none',
                transition: 'all 0.2s ease',
              }}
            >
              <div>
                {/* Header: Plan Name & Status Badge */}
                <div
                  style={{
                    display: 'flex',
                    justifyContent: 'space-between',
                    alignItems: 'flex-start',
                    gap: '0.75rem',
                    marginBottom: '0.75rem',
                  }}
                >
                  <h3
                    style={{
                      fontSize: '1.125rem',
                      fontWeight: 700,
                      color: plan.status === 'Active' ? 'var(--text-primary)' : 'var(--text-secondary)',
                      margin: 0,
                      letterSpacing: '-0.01em',
                      lineHeight: 1.3,
                      wordBreak: 'break-word',
                    }}
                  >
                    {plan.name}
                  </h3>
                  <div style={{ display: 'flex', gap: '0.35rem', alignItems: 'center' }}>
                    {plan.product === 'ORDEREASY' ? (
                      <Badge variant="warning">OrderEasy</Badge>
                    ) : (
                      <Badge variant="info">All Products (MediScan • RedCarpet • OrderEasy)</Badge>
                    )}
                    <Badge variant={plan.status === 'Active' ? 'success' : 'neutral'}>
                      {plan.status === 'Active' ? 'Active' : 'Inactive'}
                    </Badge>
                  </div>
                </div>

                {/* Price / Amount (₹) */}
                <div style={{ marginBottom: '0.75rem' }}>
                  <div style={{ display: 'flex', alignItems: 'baseline', gap: '0.35rem', flexWrap: 'wrap' }}>
                    <span
                      style={{
                        fontSize: '1.625rem',
                        fontWeight: 700,
                        color: plan.status === 'Active' ? 'var(--text-primary)' : 'var(--text-secondary)',
                        letterSpacing: '-0.02em',
                        lineHeight: 1.2,
                      }}
                    >
                      ₹ {(Number(plan.price) || 0).toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                    </span>
                    <span style={{ fontSize: '0.8125rem', color: 'var(--text-secondary)', fontWeight: 500 }}>
                      {plan.product === 'ORDEREASY' && plan.durationDays
                        ? `/ ${plan.durationDays} Days`
                        : `/ ${formatPlanDuration(plan.validityDuration, plan.billingPeriodUnit || 'Month')}`}
                    </span>
                  </div>
                </div>

                {/* Validity Duration Tag */}
                <div style={{ marginBottom: '0.875rem' }}>
                  <span
                    style={{
                      display: 'inline-flex',
                      alignItems: 'center',
                      gap: '0.35rem',
                      fontSize: '0.75rem',
                      fontWeight: 600,
                      color: 'var(--teal-primary)',
                      backgroundColor: 'var(--status-info-bg)',
                      border: '1px solid var(--status-info-border)',
                      padding: '0.25rem 0.625rem',
                      borderRadius: '6px',
                    }}
                  >
                    <Calendar size={13} />
                    <span>
                      Validity:{' '}
                      {plan.product === 'ORDEREASY' && plan.durationDays
                        ? `${plan.durationDays} Days`
                        : formatPlanDuration(plan.validityDuration, plan.billingPeriodUnit || 'Month')}
                    </span>
                  </span>
                </div>

                {/* Description */}
                <div
                  style={{
                    fontSize: '0.875rem',
                    color: 'var(--text-secondary)',
                    lineHeight: 1.5,
                    marginBottom: '1rem',
                    wordBreak: 'break-word',
                    minHeight: '2.5rem',
                  }}
                >
                  {plan.description || (
                    <span style={{ color: 'var(--text-secondary)', fontStyle: 'italic', opacity: 0.8 }}>No description provided.</span>
                  )}
                </div>

                {/* Features Checklist */}
                <div
                  style={{
                    padding: '0.75rem',
                    backgroundColor: 'var(--bg-surface-alt)',
                    borderRadius: '8px',
                    marginBottom: '1.25rem',
                    fontSize: '0.8125rem',
                    color: 'var(--text-primary)',
                  }}
                >
                  <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', marginBottom: '0.35rem' }}>
                    <Check size={14} color="var(--status-success-text)" />
                    <span>Unlimited staff accounts</span>
                  </div>
                  <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
                    <Check size={14} color="var(--status-success-text)" />
                    <span>Full product feature access</span>
                  </div>
                </div>
              </div>

              {/* Card Footer Actions */}
              <div
                style={{
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'space-between',
                  gap: '0.5rem',
                  paddingTop: '1rem',
                  borderTop: '1px solid var(--border-subtle)',
                  marginTop: 'auto',
                }}
              >
                <div style={{ display: 'flex', gap: '0.5rem', alignItems: 'center' }}>
                  {/* Edit Button */}
                  <button
                    type="button"
                    className="btn btn-secondary btn-sm"
                    onClick={() => handleOpenEdit(plan)}
                    title="Edit Plan"
                  >
                    <Edit size={13} />
                    Edit
                  </button>

                  {/* Activate / Deactivate Toggle Button */}
                  <button
                    type="button"
                    className="btn btn-secondary btn-sm"
                    onClick={() => handleToggleStatus(plan)}
                    disabled={togglingPlanId === plan.id}
                    title={plan.status === 'Active' ? 'Deactivate Plan' : 'Activate Plan'}
                    style={{
                      opacity: togglingPlanId === plan.id ? 0.7 : 1,
                      cursor: togglingPlanId === plan.id ? 'not-allowed' : 'pointer',
                    }}
                  >
                    {togglingPlanId === plan.id ? (
                      <>
                        <Loader2 size={13} className="spinner" />
                        <span>Updating...</span>
                      </>
                    ) : plan.status === 'Active' ? (
                      <>
                        <XCircle size={13} color="#dc2626" />
                        Deactivate
                      </>
                    ) : (
                      <>
                        <CheckCircle2 size={13} color="#16a34a" />
                        Activate
                      </>
                    )}
                  </button>
                </div>

                {/* Delete Button */}
                <button
                  type="button"
                  className="btn btn-sm"
                  style={{
                    color: '#dc2626',
                    backgroundColor: 'transparent',
                    border: '1px solid #fecaca',
                    padding: '0.35rem 0.65rem',
                  }}
                  onClick={() => setDeletingPlan(plan)}
                  title="Delete Plan"
                >
                  <Trash2 size={13} />
                </button>
              </div>
            </div>
          ))}
        </div>
      ) : (
        <div
          className="card"
          style={{
            padding: '3rem 2rem',
            textAlign: 'center',
            color: '#64748b',
          }}
        >
          <CreditCard size={40} style={{ margin: '0 auto 1rem', opacity: 0.5 }} />
          <h3 style={{ fontSize: '1.125rem', fontWeight: 600, color: '#334155', marginBottom: '0.5rem' }}>
            No subscription plans found
          </h3>
          <p style={{ maxWidth: '400px', margin: '0 auto 1.5rem', fontSize: '0.875rem' }}>
            {searchQuery
              ? `No plans match your search "${searchQuery}". Try a different keyword.`
              : "Get started by creating your first subscription plan. It will be immediately available for your selected product organizations."}
          </p>
          <button type="button" className="btn btn-primary" onClick={handleOpenCreate}>
            <Plus size={16} />
            Create First Plan
          </button>
        </div>
      )}

      {/* Modal: Create Plan */}
      <Modal
        isOpen={isCreateModalOpen}
        onClose={() => !isSubmitting && setIsCreateModalOpen(false)}
        title="Create Subscription Plan"
      >
        <form onSubmit={handleCreateSubmit}>
          {renderPlanFormFields()}
          <div className="modal-actions" style={{ display: 'flex', justifyContent: 'flex-end', gap: '0.75rem', marginTop: '1.5rem' }}>
            <button
              type="button"
              className="btn btn-secondary"
              onClick={() => setIsCreateModalOpen(false)}
              disabled={isSubmitting}
            >
              Cancel
            </button>
            <button
              type="submit"
              className="btn btn-primary"
              disabled={isSubmitting}
              id="submit-create-plan-btn"
            >
              {isSubmitting ? (
                <>
                  <RefreshCw size={14} className="spinner" />
                  Creating...
                </>
              ) : (
                'Create Plan'
              )}
            </button>
          </div>
        </form>
      </Modal>

      {/* Modal: Edit Plan */}
      <Modal
        isOpen={Boolean(editingPlan)}
        onClose={() => !isSubmitting && setEditingPlan(null)}
        title={`Edit Plan — ${editingPlan?.name || ''}`}
      >
        <form onSubmit={handleEditSubmit}>
          {renderPlanFormFields()}
          <div className="modal-actions" style={{ display: 'flex', justifyContent: 'flex-end', gap: '0.75rem', marginTop: '1.5rem' }}>
            <button
              type="button"
              className="btn btn-secondary"
              onClick={() => setEditingPlan(null)}
              disabled={isSubmitting}
            >
              Cancel
            </button>
            <button
              type="submit"
              className="btn btn-primary"
              disabled={isSubmitting}
              id="submit-edit-plan-btn"
            >
              {isSubmitting ? (
                <>
                  <RefreshCw size={14} className="spinner" />
                  Updating...
                </>
              ) : (
                'Save Changes'
              )}
            </button>
          </div>
        </form>
      </Modal>

      {/* Modal: Delete Plan Confirmation */}
      <Modal
        isOpen={Boolean(deletingPlan)}
        onClose={() => !isSubmitting && setDeletingPlan(null)}
        title="Delete Subscription Plan"
      >
        <div>
          <p style={{ color: '#334155', lineHeight: 1.6, marginBottom: '1rem' }}>
            Are you sure you want to delete the plan <strong>{deletingPlan?.name}</strong>?
          </p>
          <div
            style={{
              padding: '0.75rem',
              backgroundColor: '#fef2f2',
              border: '1px solid #fecaca',
              borderRadius: '6px',
              fontSize: '0.8125rem',
              color: '#991b1b',
              marginBottom: '1.5rem',
            }}
          >
            <strong>Note:</strong> If this plan is currently assigned to any active organizations, deletion will be prevented.
          </div>

          <div className="modal-actions" style={{ display: 'flex', justifyContent: 'flex-end', gap: '0.75rem' }}>
            <button
              type="button"
              className="btn btn-secondary"
              onClick={() => setDeletingPlan(null)}
              disabled={isSubmitting}
            >
              Cancel
            </button>
            <button
              type="button"
              className="btn btn-danger"
              onClick={handleDeleteSubmit}
              disabled={isSubmitting}
            >
              {isSubmitting ? 'Deleting...' : 'Delete Plan'}
            </button>
          </div>
        </div>
      </Modal>
    </div>
  );
}
