import { ssmediaService } from '../services/ssmedia';
import React from 'react';
import { Navigate, Outlet } from 'react-router-dom';
import { useSigmaStore } from '../store/SigmaStore';

export const ProtectedRoute: React.FC = () => {
  const { isAuthenticated, isLoadingLive } = useSigmaStore();

  const hasValidBackendSession = typeof window !== 'undefined' && Boolean(
    localStorage.getItem('sigma_session_token') &&
    localStorage.getItem('sigma_session_user')
  );

  if (!isAuthenticated && !hasValidBackendSession && !isLoadingLive) {
    return <Navigate to="/login" replace />;
  }

  return <Outlet />;
};
