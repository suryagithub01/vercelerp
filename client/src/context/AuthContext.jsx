import React, { createContext, useContext, useEffect, useState } from 'react';
import { api, getToken, setToken, setActiveWorkspaceId } from '../api.js';

const AuthContext = createContext(null);

export function AuthProvider({ children }) {
  const [user, setUser] = useState(null);
  const [workspace, setWorkspace] = useState(null);
  const [loading, setLoading] = useState(true);

  const refreshMe = async () => {
    if (!getToken()) {
      setLoading(false);
      return;
    }
    try {
      const data = await api('/auth/me');
      setUser(data.user);
      setWorkspace(data.workspace || null);
    } catch {
      setToken(null);
      setActiveWorkspaceId(null);
      setUser(null);
      setWorkspace(null);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    refreshMe();
  }, []);

  // Live backend sync: SSE on local persistent Node server + window-focus & 30s polling on Vercel Serverless
  useEffect(() => {
    if (!user) return;
    let es;
    const isLocalHost =
      typeof window !== 'undefined' &&
      (window.location.hostname === 'localhost' || window.location.hostname === '127.0.0.1');

    if (isLocalHost) {
      try {
        es = new EventSource('/api/events');
        es.onmessage = (evt) => {
          try {
            const msg = JSON.parse(evt.data);
            if (msg.type === 'workspace_updated' && workspace && Number(msg.workspaceId) === Number(workspace.id)) {
              if (msg.workspace) {
                if (user.role !== 'super_admin' && msg.workspace.status !== 'active') {
                  setToken(null);
                  setActiveWorkspaceId(null);
                  setUser(null);
                  setWorkspace(null);
                  return;
                }
                setWorkspace(msg.workspace);
              } else {
                refreshMe();
              }
            }
          } catch {}
        };
        es.onerror = () => {
          if (es) es.close();
        };
      } catch {}
    }

    const onFocus = () => {
      if (getToken()) refreshMe();
    };
    window.addEventListener('focus', onFocus);
    const poll = setInterval(() => {
      if (document.visibilityState === 'visible' && getToken()) refreshMe();
    }, 30000);

    return () => {
      if (es) es.close();
      window.removeEventListener('focus', onFocus);
      clearInterval(poll);
    };
  }, [user?.id, workspace?.id]);

  const login = async (email, password) => {
    setActiveWorkspaceId(null);
    const data = await api('/auth/login', {
      method: 'POST',
      body: { email, password },
    });
    setToken(data.token);
    setUser(data.user);
    setWorkspace(data.workspace || null);
    return data;
  };

  const registerWorkspace = async (payload) => {
    setActiveWorkspaceId(null);
    const data = await api('/auth/register-workspace', {
      method: 'POST',
      body: payload,
    });
    setToken(data.token);
    setUser(data.user);
    setWorkspace(data.workspace);
    return data;
  };

  const enterWorkspace = (ws) => {
    setActiveWorkspaceId(ws.id);
    setWorkspace(ws);
  };

  const exitWorkspace = () => {
    setActiveWorkspaceId(null);
    setWorkspace(null);
  };

  const logout = () => {
    setToken(null);
    setActiveWorkspaceId(null);
    setUser(null);
    setWorkspace(null);
  };

  // Alias settings to workspace fields so existing print templates & pages stay super clean
  const settings = workspace
    ? {
        business_name: workspace.name,
        clinic_subtitle: workspace.subtitle,
        address: workspace.address,
        phone: workspace.phone,
        email: workspace.owner_email,
        gstin: workspace.gstin,
        reg_number: workspace.reg_number || '',
        logo_url: workspace.logo_url || '',
        brand_color: workspace.brand_color || (workspace.category === 'healthcare' ? 'teal' : 'indigo'),
        print_footer: workspace.print_footer || `Thank you for choosing ${workspace.name}.`,
        upi_id: workspace.upi_id || '',
        upi_name: workspace.upi_name || workspace.name || '',
        rx_config: workspace.rx_config || {},
        currency_symbol: workspace.currency_symbol || '₹',
        default_consultation_fee: workspace.default_consultation_fee ?? 500,
      }
    : {
        business_name: 'Veralica ERP',
        clinic_subtitle: 'Part of Veralica',
        currency_symbol: '₹',
        default_consultation_fee: 500,
      };

  return (
    <AuthContext.Provider
      value={{
        user,
        workspace,
        setWorkspace,
        settings,
        loading,
        login,
        registerWorkspace,
        enterWorkspace,
        exitWorkspace,
        logout,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  return useContext(AuthContext);
}
