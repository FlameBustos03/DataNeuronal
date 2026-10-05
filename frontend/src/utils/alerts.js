/**
 * Terminal notifications via react-hot-toast.
 * Flat surfaces, no emoji theater. Requires <Toaster /> in App.
 */

import toast from 'react-hot-toast';

const baseStyle = {
  background: 'var(--surface, #1E222D)',
  color: 'var(--text, #D1D4DC)',
  fontSize: '12px',
  padding: '10px 12px',
  borderRadius: '4px',
  border: '1px solid var(--border, #2A2E39)',
  boxShadow: '0 8px 24px rgba(0,0,0,0.35)',
  maxWidth: '360px',
};

export const AlertType = {
  SUCCESS: 'success',
  ERROR: 'error',
  WARNING: 'warning',
  INFO: 'info',
};

export const AlertManager = {
  success: (message, duration = 2800) => {
    toast.success(message, {
      duration,
      position: 'top-right',
      style: { ...baseStyle, borderColor: 'color-mix(in srgb, #089981 50%, #2A2E39)' },
    });
  },

  error: (message, duration = 4000) => {
    toast.error(message, {
      duration,
      position: 'top-right',
      style: { ...baseStyle, borderColor: 'color-mix(in srgb, #F23645 50%, #2A2E39)' },
    });
  },

  warning: (message, duration = 3200) => {
    toast(message, {
      duration,
      position: 'top-right',
      icon: '⚠',
      style: { ...baseStyle, borderColor: 'color-mix(in srgb, #FF9800 50%, #2A2E39)' },
    });
  },

  info: (message, duration = 2800) => {
    toast(message, {
      duration,
      position: 'top-right',
      style: { ...baseStyle, borderColor: 'color-mix(in srgb, #2962FF 45%, #2A2E39)' },
    });
  },

  loading: (message) =>
    toast.loading(message, {
      position: 'top-right',
      style: baseStyle,
    }),

  dismiss: (toastId) => toast.dismiss(toastId),

  confirm: (message, onConfirm, onCancel) => {
    // Native confirm — reliable, no broken custom toast JSX host
    if (window.confirm(message)) onConfirm?.();
    else onCancel?.();
  },
};

export const Validation = {
  isValidQuantity: (q) => Number.isFinite(q) && q > 0,
  isValidPrice: (p) => Number.isFinite(p) && p > 0,
};

export const ErrorHandler = {
  handleValidationError: (message) => AlertManager.error(String(message || 'Validation error')),
  handleApiError: (error) => {
    const status = error?.response?.status;
    const message = error?.response?.data?.message || error?.message || 'Request failed';
    if (status === 401) AlertManager.error('Unauthorized');
    else if (status === 404) AlertManager.error(`Not found: ${message}`);
    else if (status >= 500) AlertManager.error('Server error — try later');
    else if (error?.code === 'ERR_CANCELED') return;
    else AlertManager.error(message);
  },
};

export default AlertManager;
