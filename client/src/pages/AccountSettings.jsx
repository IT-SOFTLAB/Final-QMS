// ==============================================================================
// Super Admin Account Settings — QMS
// Profile Information, Dynamic Initials/Custom Avatar, & Secure Password Change
// ==============================================================================

import React, { useState, useEffect } from 'react';
import {
  User,
  Mail,
  Camera,
  Trash2,
  Lock,
  Eye,
  EyeOff,
  CheckCircle2,
  Shield,
  AlertCircle,
  Save,
} from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { useToast } from '../context/ToastContext';
import { accountService } from '../services/accountService';

export default function AccountSettings() {
  const { user, updateUser } = useAuth();
  const { showSuccess, showError } = useToast();

  // Profile Information State
  const [name, setName] = useState(user?.name || '');
  const [email, setEmail] = useState(user?.email || '');
  const [isSavingProfile, setIsSavingProfile] = useState(false);

  // Profile Picture Upload State
  const [isUploadingAvatar, setIsUploadingAvatar] = useState(false);

  // Change Password State
  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [showCurrentPassword, setShowCurrentPassword] = useState(false);
  const [showNewPassword, setShowNewPassword] = useState(false);
  const [showConfirmPassword, setShowConfirmPassword] = useState(false);
  const [isChangingPassword, setIsChangingPassword] = useState(false);
  const [passwordSuccessMessage, setPasswordSuccessMessage] = useState('');

  // Keep state in sync with user changes
  useEffect(() => {
    if (user) {
      setName(user.name || '');
      setEmail(user.email || '');
    }
  }, [user]);

  // Compute initials dynamically based on the current name input (live preview)
  const getInitials = (str) => {
    if (!str || !str.trim()) return 'SA';
    const parts = str.trim().split(/\s+/);
    if (parts.length === 1) return parts[0].substring(0, 2).toUpperCase();
    return (parts[0][0] + parts[parts.length - 1][0]).toUpperCase();
  };

  // ----------------------------------------------------------------------------
  // Handle Profile Information Update
  // ----------------------------------------------------------------------------
  const handleSaveProfile = async (e) => {
    e.preventDefault();
    if (!name.trim()) {
      showError('Name cannot be empty.');
      return;
    }
    if (!email.trim() || !/\S+@\S+\.\S+/.test(email)) {
      showError('Please enter a valid email address.');
      return;
    }

    setIsSavingProfile(true);
    try {
      const result = await accountService.updateProfile(name.trim(), email.trim());
      updateUser(result.admin);
      showSuccess('Profile information successfully saved.');
    } catch (err) {
      showError(err.message || 'Failed to update profile information.');
    } finally {
      setIsSavingProfile(false);
    }
  };

  // ----------------------------------------------------------------------------
  // Handle Custom Profile Picture Upload
  // ----------------------------------------------------------------------------
  const handleAvatarFileChange = async (e) => {
    const file = e.target.files && e.target.files[0];
    if (!file) return;

    // Validate type
    const validTypes = ['image/jpeg', 'image/png', 'image/webp'];
    if (!validTypes.includes(file.type)) {
      showError('Invalid image format. Please select a JPEG, PNG, or WebP image.');
      return;
    }

    // Validate size (2MB limit)
    if (file.size > 2 * 1024 * 1024) {
      showError('Image file size must be less than 2MB.');
      return;
    }

    setIsUploadingAvatar(true);
    try {
      const result = await accountService.uploadAvatar(file);
      updateUser(result.admin);
      showSuccess('Profile picture updated successfully.');
    } catch (err) {
      showError(err.message || 'Failed to upload profile picture.');
    } finally {
      setIsUploadingAvatar(false);
      // Clear file input value so re-selecting same file triggers change
      e.target.value = '';
    }
  };

  // ----------------------------------------------------------------------------
  // Handle Remove Custom Picture (Revert to dynamic initials avatar)
  // ----------------------------------------------------------------------------
  const handleRemoveAvatar = async () => {
    try {
      const result = await accountService.removeAvatar();
      updateUser(result.admin);
      showSuccess('Custom profile picture removed. Reverted to initials avatar.');
    } catch (err) {
      showError(err.message || 'Failed to remove profile picture.');
    }
  };

  // ----------------------------------------------------------------------------
  // Handle Password Change
  // ----------------------------------------------------------------------------
  const handleChangePassword = async (e) => {
    e.preventDefault();
    setPasswordSuccessMessage('');

    if (!currentPassword) {
      showError('Please enter your current password.');
      return;
    }

    if (!newPassword || newPassword.length < 8) {
      showError('New password must be at least 8 characters long.');
      return;
    }

    if (!/[A-Z]/.test(newPassword) || !/[0-9]/.test(newPassword)) {
      showError('New password must include at least one uppercase letter and one number.');
      return;
    }

    if (newPassword === currentPassword) {
      showError('New password must be different from the current password.');
      return;
    }

    if (newPassword !== confirmPassword) {
      showError('Confirmation password does not match new password.');
      return;
    }

    setIsChangingPassword(true);
    try {
      const result = await accountService.changePassword(
        currentPassword,
        newPassword,
        confirmPassword
      );
      setPasswordSuccessMessage('Your password has been changed successfully.');
      showSuccess('Password updated successfully.');
      setCurrentPassword('');
      setNewPassword('');
      setConfirmPassword('');
    } catch (err) {
      showError(err.message || 'Failed to change password.');
    } finally {
      setIsChangingPassword(false);
    }
  };

  return (
    <div style={{ maxWidth: '840px' }}>
      {/* Header */}
      <div className="page-header">
        <div>
          <h2 className="page-title">Account Settings</h2>
          <p className="page-description">
            Manage your Super Admin credentials, profile identity, and security access controls.
          </p>
        </div>
      </div>

      {/* Section 1: Profile Information & Avatar */}
      <div className="card" style={{ marginBottom: '2rem' }}>
        <h3 className="section-title" style={{ display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
          <User size={18} color="var(--teal-primary)" />
          Profile Information
        </h3>

        {/* Avatar Display & Actions */}
        <div
          style={{
            display: 'flex',
            alignItems: 'center',
            gap: '1.5rem',
            padding: '1.25rem 0',
            borderBottom: '1px solid var(--border-subtle)',
            marginBottom: '1.5rem',
            flexWrap: 'wrap',
          }}
        >
          {/* Avatar Container */}
          <div
            style={{
              width: '80px',
              height: '80px',
              borderRadius: '50%',
              backgroundColor: 'var(--teal-primary)',
              color: '#ffffff',
              fontSize: '1.75rem',
              fontWeight: 700,
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              overflow: 'hidden',
              boxShadow: 'var(--shadow-md)',
              border: '3px solid var(--bg-surface)',
              outline: '2px solid var(--border-default)',
              flexShrink: 0,
            }}
          >
            {user?.avatarUrl ? (
              <img
                src={user.avatarUrl}
                alt={user.name}
                style={{ width: '100%', height: '100%', objectFit: 'cover' }}
              />
            ) : (
              getInitials(name)
            )}
          </div>

          <div>
            <div style={{ fontWeight: 600, color: 'var(--text-primary)', marginBottom: '0.25rem' }}>
              Super Admin Profile Picture
            </div>
            <div style={{ fontSize: '0.8125rem', color: 'var(--text-secondary)' }}>
              Showing dynamic initials avatar (updates automatically with your name).
            </div>

            {user?.avatarUrl && (
              <div style={{ marginTop: '0.625rem' }}>
                <button
                  type="button"
                  className="btn btn-outline btn-sm"
                  onClick={handleRemoveAvatar}
                  title="Revert to initials avatar"
                >
                  <Trash2 size={14} color="var(--status-danger-text)" />
                  Remove Photo
                </button>
              </div>
            )}
          </div>
        </div>

        {/* Profile Info Form */}
        <form onSubmit={handleSaveProfile}>
          <div className="form-grid-2">
            <div className="form-group">
              <label htmlFor="admin-name" className="form-label">
                Full Name *
              </label>
              <input
                id="admin-name"
                type="text"
                className="form-input"
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="Super Administrator"
                required
              />
              <div className="form-help">Your initials avatar updates as you type.</div>
            </div>

            <div className="form-group">
              <label htmlFor="admin-email" className="form-label">
                Super Admin Email Address *
              </label>
              <input
                id="admin-email"
                type="email"
                className="form-input"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="superadmin@qms.local"
                required
              />
              <div className="form-help">Used to log into this portal.</div>
            </div>
          </div>

          <div style={{ display: 'flex', justifyContent: 'flex-end', marginTop: '1rem' }}>
            <button
              type="submit"
              className="btn btn-primary"
              disabled={isSavingProfile}
              id="save-profile-btn"
            >
              <Save size={16} />
              {isSavingProfile ? 'Saving Changes...' : 'Save Profile Changes'}
            </button>
          </div>
        </form>
      </div>

      {/* Section 2: Change Password */}
      <div className="card">
        <h3 className="section-title" style={{ display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
          <Lock size={18} color="var(--teal-primary)" />
          Security & Password Change
        </h3>

        <p style={{ color: 'var(--text-secondary)', fontSize: '0.875rem', marginTop: '-0.5rem', marginBottom: '1.5rem' }}>
          Ensure your Super Admin account remains protected with a strong, distinct password.
        </p>

        {passwordSuccessMessage && (
          <div
            style={{
              display: 'flex',
              alignItems: 'center',
              gap: '0.5rem',
              backgroundColor: 'var(--status-success-bg)',
              border: '1px solid var(--status-success-border)',
              borderRadius: '8px',
              padding: '0.75rem 1rem',
              color: 'var(--status-success-text)',
              fontSize: '0.875rem',
              marginBottom: '1.5rem',
            }}
          >
            <CheckCircle2 size={18} color="var(--status-success-text)" />
            <span>{passwordSuccessMessage}</span>
          </div>
        )}

        <form onSubmit={handleChangePassword}>
          {/* Current Password */}
          <div className="form-group">
            <label htmlFor="current-password" className="form-label">
              Current Password *
            </label>
            <div className="password-input-wrapper">
              <input
                id="current-password"
                type={showCurrentPassword ? 'text' : 'password'}
                className="form-input"
                value={currentPassword}
                onChange={(e) => setCurrentPassword(e.target.value)}
                placeholder="Enter your existing Super Admin password"
                required
              />
              <button
                type="button"
                className="password-toggle-btn"
                onClick={() => setShowCurrentPassword(!showCurrentPassword)}
                aria-label="Toggle current password visibility"
                tabIndex={-1}
              >
                {showCurrentPassword ? <EyeOff size={16} /> : <Eye size={16} />}
              </button>
            </div>
            <div className="form-help">Verified before applying new credentials.</div>
          </div>

          <div className="form-grid-2">
            {/* New Password */}
            <div className="form-group">
              <label htmlFor="new-password" className="form-label">
                New Password *
              </label>
              <div className="password-input-wrapper">
                <input
                  id="new-password"
                  type={showNewPassword ? 'text' : 'password'}
                  className="form-input"
                  value={newPassword}
                  onChange={(e) => setNewPassword(e.target.value)}
                  placeholder="Minimum 8 characters with 1 capital and 1 number"
                  required
                />
                <button
                  type="button"
                  className="password-toggle-btn"
                  onClick={() => setShowNewPassword(!showNewPassword)}
                  aria-label="Toggle new password visibility"
                  tabIndex={-1}
                >
                  {showNewPassword ? <EyeOff size={16} /> : <Eye size={16} />}
                </button>
              </div>
            </div>

            {/* Confirm New Password */}
            <div className="form-group">
              <label htmlFor="confirm-password" className="form-label">
                Confirm New Password *
              </label>
              <div className="password-input-wrapper">
                <input
                  id="confirm-password"
                  type={showConfirmPassword ? 'text' : 'password'}
                  className="form-input"
                  value={confirmPassword}
                  onChange={(e) => setConfirmPassword(e.target.value)}
                  placeholder="Re-type new password"
                  required
                />
                <button
                  type="button"
                  className="password-toggle-btn"
                  onClick={() => setShowConfirmPassword(!showConfirmPassword)}
                  aria-label="Toggle confirm password visibility"
                  tabIndex={-1}
                >
                  {showConfirmPassword ? <EyeOff size={16} /> : <Eye size={16} />}
                </button>
              </div>
            </div>
          </div>

          <div style={{ display: 'flex', justifyContent: 'flex-end', marginTop: '1rem' }}>
            <button
              type="submit"
              className="btn btn-primary"
              disabled={isChangingPassword}
              id="change-password-btn"
            >
              <Lock size={16} />
              {isChangingPassword ? 'Updating Password...' : 'Update Password'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
