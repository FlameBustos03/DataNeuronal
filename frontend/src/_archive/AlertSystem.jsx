import React, { useState, useEffect } from 'react';
import styled, { keyframes } from 'styled-components';
import { AlertCircle, TrendingUp, TrendingDown, Bell, X, Trash2 } from 'lucide-react';
import { theme } from '../styles/theme';
import NotificationManager from '../utils/notificationManager';

const slideIn = keyframes`
  from {
    transform: translateY(-20px);
    opacity: 0;
  }
  to {
    transform: translateY(0);
    opacity: 1;
  }
`;

const AlertsContainer = styled.div`
  position: fixed;
  top: 80px;
  right: 20px;
  z-index: 1000;
  width: 380px;
  max-height: 600px;
  overflow-y: auto;
  display: flex;
  flex-direction: column;
  gap: 10px;

  @media (max-width: 768px) {
    width: calc(100% - 40px);
    right: 20px;
    left: 20px;
  }

  &::-webkit-scrollbar {
    width: 6px;
  }

  &::-webkit-scrollbar-thumb {
    background: var(--primary);
    border-radius: 3px;
  }
`;

const AlertBox = styled.div`
  background: ${({ type }) => {
    if (type === 'price-up') return 'linear-gradient(135deg, rgba(38, 166, 154, 0.2), rgba(0, 212, 170, 0.08))';
    if (type === 'price-down') return 'linear-gradient(135deg, rgba(239, 83, 80, 0.2), rgba(255, 107, 107, 0.08))';
    return 'linear-gradient(135deg, rgba(30, 144, 255, 0.2), rgba(0, 212, 170, 0.08))';
  }};
  border: 1px solid ${({ type }) => {
    if (type === 'price-up') return 'rgba(38, 166, 154, 0.5)';
    if (type === 'price-down') return 'rgba(239, 83, 80, 0.5)';
    return 'rgba(30, 144, 255, 0.4)';
  }};
  border-radius: 14px;
  padding: 16px;
  animation: ${slideIn} 0.5s cubic-bezier(0.34, 1.56, 0.64, 1);
  backdrop-filter: blur(15px);
  display: flex;
  gap: 12px;
  align-items: flex-start;
  position: relative;
  overflow: hidden;
  box-shadow: 0 8px 24px rgba(0, 0, 0, 0.2), inset 0 1px 1px rgba(255, 255, 255, 0.1);
  transition: all 0.3s cubic-bezier(0.34, 1.56, 0.64, 1);

  &::before {
    content: '';
    position: absolute;
    left: 0;
    top: 0;
    bottom: 0;
    width: 3px;
    border-radius: 14px 0 0 14px;
    background: ${({ type }) => {
      if (type === 'price-up') return 'rgba(38, 166, 154, 1)';
      if (type === 'price-down') return 'rgba(239, 83, 80, 1)';
      return 'rgba(30, 144, 255, 1)';
    }};
  }

  &::after {
    content: '';
    position: absolute;
    inset: 0;
    background: radial-gradient(circle at top right, rgba(255, 255, 255, 0.1), transparent);
    opacity: 0;
    transition: opacity 0.3s;
    pointer-events: none;
  }

  &:hover {
    transform: translateX(4px);
    box-shadow: 0 12px 32px rgba(0, 0, 0, 0.3), inset 0 1px 1px rgba(255, 255, 255, 0.15);
    
    &::after {
      opacity: 1;
    }
  }
`;

const IconWrapper = styled.div`
  flex-shrink: 0;
  display: flex;
  align-items: center;
  justify-content: center;
  width: 32px;
  height: 32px;
  border-radius: 8px;
  background: ${({ type }) => {
    if (type === 'price-up') return 'rgba(38, 166, 154, 0.2)';
    if (type === 'price-down') return 'rgba(239, 83, 80, 0.2)';
    return 'rgba(30, 144, 255, 0.2)';
  }};

  svg {
    color: ${({ type }) => {
      if (type === 'price-up') return '#26A69A';
      if (type === 'price-down') return '#EF5350';
      return 'var(--primary)';
    }};
  }
`;

const AlertContent = styled.div`
  flex: 1;
  min-width: 0;
`;

const AlertTitle = styled.div`
  font-weight: 600;
  font-size: 13px;
  color: var(--text);
  margin-bottom: 4px;
`;

const AlertMessage = styled.div`
  font-size: 12px;
  color: var(--text-secondary);
  line-height: 1.4;
`;

const AlertTime = styled.div`
  font-size: 11px;
  color: var(--text-muted);
  margin-top: 6px;
`;

const CloseBtn = styled.button`
  background: none;
  border: none;
  color: var(--text-muted);
  cursor: pointer;
  padding: 0;
  display: flex;
  align-items: center;
  justify-content: center;
  transition: color 0.2s;

  &:hover {
    color: var(--danger);
  }

  svg {
    width: 16px;
    height: 16px;
  }
`;

export const AlertSystem = ({ alerts = [], onRemoveAlert = () => {} }) => {
  const [displayAlerts, setDisplayAlerts] = useState([]);

  // Auto-dismiss alerts después de 4 segundos y guardar en storage
  useEffect(() => {
    if (alerts.length > 0) {
      const newAlert = alerts[alerts.length - 1];
      
      // Guardar notificación en storage
      NotificationManager.add(newAlert);
      
      // Agregar a display
      setDisplayAlerts(prev => [...prev, newAlert]);
      
      // Auto-remove después de 4 segundos
      const timer = setTimeout(() => {
        setDisplayAlerts(prev => prev.filter(a => a.id !== newAlert.id));
      }, 4000);
      
      return () => clearTimeout(timer);
    }
  }, [alerts]);

  const handleRemoveAlert = (id) => {
    setDisplayAlerts(displayAlerts.filter(alert => alert.id !== id));
    onRemoveAlert(id);
  };

  return (
    <AlertsContainer>
      {displayAlerts.map((alert) => (
        <AlertBox key={alert.id} type={alert.type}>
          <IconWrapper type={alert.type}>
            {alert.type === 'price-up' && <TrendingUp size={18} />}
            {alert.type === 'price-down' && <TrendingDown size={18} />}
            {alert.type === 'news' && <Bell size={18} />}
            {!['price-up', 'price-down', 'news'].includes(alert.type) && <AlertCircle size={18} />}
          </IconWrapper>

          <AlertContent>
            <AlertTitle>{alert.title}</AlertTitle>
            <AlertMessage>{alert.message}</AlertMessage>
            <AlertTime>{alert.time}</AlertTime>
          </AlertContent>

          <CloseBtn onClick={() => handleRemoveAlert(alert.id)}>
            <X />
          </CloseBtn>
        </AlertBox>
      ))}
    </AlertsContainer>
  );
};

/**
 * Notification Center - Ver notificaciones almacenadas
 */
const NotificationCenterContainer = styled.div`
  padding: ${theme.spacing.lg};
  height: calc(100vh - 125px);
  overflow-y: auto;
`;

const NotificationHeader = styled.div`
  display: flex;
  justify-content: space-between;
  align-items: center;
  margin-bottom: ${theme.spacing.lg};

  h1 {
    font-size: ${theme.fonts.size['3xl']};
    font-weight: ${theme.fonts.weight.bold};
    color: var(--text);
  }

  button {
    padding: ${theme.spacing.md} ${theme.spacing.lg};
    background: var(--danger);
    color: white;
    border: none;
    border-radius: ${theme.radius.md};
    cursor: pointer;
    font-weight: ${theme.fonts.weight.semibold};
    transition: all ${theme.transitions.fast};

    &:hover {
      background: rgba(239, 83, 80, 0.85);
      transform: translateY(-2px);
    }
  }
`;

const NotificationsList = styled.div`
  display: flex;
  flex-direction: column;
  gap: ${theme.spacing.md};
`;

const NotificationItem = styled.div`
  background: var(--surface);
  border: 1px solid var(--border);
  border-left: 4px solid ${({ type }) => {
    if (type === 'price-up') return '#26A69A';
    if (type === 'price-down') return '#EF5350';
    return 'var(--primary)';
  }};
  border-radius: ${theme.radius.lg};
  padding: ${theme.spacing.lg};
  transition: all ${theme.transitions.base};
  display: flex;
  justify-content: space-between;
  align-items: flex-start;

  &:hover {
    border-color: var(--primary);
    box-shadow: 0 0 20px rgba(30, 144, 255, 0.1);
  }
`;

const NotificationContent = styled.div`
  flex: 1;
`;

const NotificationActions = styled.div`
  display: flex;
  gap: ${theme.spacing.md};
  margin-left: ${theme.spacing.lg};
`;

const NotificationBtn = styled.button`
  background: none;
  border: none;
  cursor: pointer;
  color: var(--text-muted);
  transition: all ${theme.transitions.fast};
  padding: 4px 8px;

  &:hover {
    color: var(--text);
    transform: scale(1.2);
  }

  svg {
    width: 16px;
    height: 16px;
  }
`;

const EmptyState = styled.div`
  text-align: center;
  padding: ${theme.spacing.xl};
  color: var(--text-muted);

  svg {
    width: 48px;
    height: 48px;
    margin-bottom: ${theme.spacing.lg};
    opacity: 0.5;
  }
`;

export const NotificationCenter = () => {
  const [notifications, setNotifications] = useState([]);

  useEffect(() => {
    // Inicializar cleanup automático
    NotificationManager.initAutoCleanup();
    
    // Cargar notificaciones recientes
    const recent = NotificationManager.getRecent();
    setNotifications(recent.reverse()); // Mostrar más recientes primero
  }, []);

  const handleDelete = (id) => {
    NotificationManager.remove(id);
    setNotifications(notifications.filter(n => n.id !== id));
  };

  const handleClearAll = () => {
    if (window.confirm('¿Estás seguro? Se borrarán todas las notificaciones.')) {
      NotificationManager.clearAll();
      setNotifications([]);
    }
  };

  const formatTime = (timestamp) => {
    const now = new Date();
    const notifTime = new Date(timestamp);
    const diffMs = now - notifTime;
    const diffMins = Math.floor(diffMs / 60000);
    const diffHours = Math.floor(diffMs / 3600000);
    const diffDays = Math.floor(diffMs / 86400000);

    if (diffMins < 1) return 'Ahora';
    if (diffMins < 60) return `Hace ${diffMins}m`;
    if (diffHours < 24) return `Hace ${diffHours}h`;
    return `Hace ${diffDays}d`;
  };

  return (
    <NotificationCenterContainer>
      <NotificationHeader>
        <h1>🔔 Centro de Notificaciones</h1>
        {notifications.length > 0 && (
          <button onClick={handleClearAll}>
            <Trash2 size={16} style={{ marginRight: '8px' }} />
            Borrar todo
          </button>
        )}
      </NotificationHeader>

      {notifications.length === 0 ? (
        <EmptyState>
          <Bell />
          <p>No hay notificaciones</p>
        </EmptyState>
      ) : (
        <NotificationsList>
          {notifications.map((notif) => (
            <NotificationItem key={notif.id} type={notif.type}>
              <NotificationContent>
                <AlertTitle>{notif.title}</AlertTitle>
                <AlertMessage>{notif.message}</AlertMessage>
                <AlertTime>{formatTime(notif.timestamp)}</AlertTime>
              </NotificationContent>
              <NotificationActions>
                <NotificationBtn onClick={() => handleDelete(notif.id)} title="Borrar">
                  <Trash2 />
                </NotificationBtn>
              </NotificationActions>
            </NotificationItem>
          ))}
        </NotificationsList>
      )}
    </NotificationCenterContainer>
  );
};

export default AlertSystem;
