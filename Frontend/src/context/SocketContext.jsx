import { createContext, useContext, useEffect, useState } from 'react';
import { io } from 'socket.io-client';
import { useAuth } from './AuthContext';

const SocketContext = createContext({ socket: null, connected: false });

function resolveSocketUrl() {
  const explicitUrl = import.meta.env.VITE_SOCKET_URL;
  if (explicitUrl) {
    return explicitUrl.replace(/\/+$/, '');
  }
  const apiBase = import.meta.env.VITE_API_BASE_URL || 'http://localhost:5000/api';
  return apiBase.replace(/\/api\/?$/, '');
}

export function SocketProvider({ children }) {
  const { isAuthenticated } = useAuth();
  const [socketState, setSocketState] = useState({ socket: null, connected: false });

  useEffect(() => {
    if (!isAuthenticated) {
      return undefined;
    }

    const instance = io(resolveSocketUrl(), {
      withCredentials: true,
      transports: ['websocket', 'polling'],
    });

    const handleConnect = () => {
      setSocketState({ socket: instance, connected: true });
    };

    const handleDisconnect = () => {
      setSocketState((prev) =>
        prev.socket === instance ? { socket: instance, connected: false } : prev
      );
    };

    instance.on('connect', handleConnect);
    instance.on('disconnect', handleDisconnect);

    return () => {
      instance.off('connect', handleConnect);
      instance.off('disconnect', handleDisconnect);
      instance.disconnect();
      setSocketState({ socket: null, connected: false });
    };
  }, [isAuthenticated]);

  return (
    <SocketContext.Provider value={socketState}>
      {children}
    </SocketContext.Provider>
  );
}

export function useWorkspaceSocket() {
  return useContext(SocketContext);
}
