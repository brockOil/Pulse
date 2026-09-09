import React, { createContext, useContext, useEffect, useMemo, useRef, useState } from 'react';
import { AppState } from 'react-native';
import { io } from 'socket.io-client';
import { SOCKET_URL } from '../config/env';
import { useAuth } from './AuthContext';

const SocketContext = createContext(null);

export function SocketProvider({ children }) {
  const { token } = useAuth();
  const [connected, setConnected] = useState(false);
  // Increments every time the socket (re)connects after the very first connect,
  // so screens can distinguish "just opened" from "came back after a drop" and
  // re-fetch history to fill any gap, per the reconnection contract in the spec.
  const [reconnectSignal, setReconnectSignal] = useState(0);
  const socketRef = useRef(null);
  const hasConnectedOnceRef = useRef(false);

  useEffect(() => {
    if (!token) {
      socketRef.current?.disconnect();
      socketRef.current = null;
      hasConnectedOnceRef.current = false;
      setConnected(false);
      return;
    }

    const socket = io(SOCKET_URL, {
      auth: { token },
      transports: ['websocket'],
      reconnection: true,
      reconnectionDelay: 1000,
      reconnectionDelayMax: 10000,
    });
    socketRef.current = socket;

    socket.on('connect', () => {
      setConnected(true);
      if (hasConnectedOnceRef.current) {
        setReconnectSignal((n) => n + 1);
      }
      hasConnectedOnceRef.current = true;
    });

    socket.on('disconnect', () => setConnected(false));
    socket.on('connect_error', (err) => console.warn('socket connect_error:', err.message));

    return () => {
      socket.disconnect();
      socketRef.current = null;
    };
  }, [token]);

  // Mobile OS can freeze JS timers while backgrounded, which can leave the
  // underlying transport stale. Nudge a reconnect attempt when the app returns
  // to the foreground and the socket isn't connected.
  useEffect(() => {
    const sub = AppState.addEventListener('change', (state) => {
      if (state === 'active' && socketRef.current && !socketRef.current.connected) {
        socketRef.current.connect();
      }
    });
    return () => sub.remove();
  }, []);

  const joinChannel = (channelId) => {
    socketRef.current?.emit('channel:join', { channelId });
  };

  const leaveChannel = (channelId) => {
    socketRef.current?.emit('channel:leave', { channelId });
  };

  const value = useMemo(
    () => ({
      socket: socketRef.current,
      connected,
      reconnectSignal,
      joinChannel,
      leaveChannel,
    }),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [connected, reconnectSignal, token]
  );

  return <SocketContext.Provider value={value}>{children}</SocketContext.Provider>;
}

export function useSocket() {
  const ctx = useContext(SocketContext);
  if (!ctx) throw new Error('useSocket must be used within SocketProvider');
  return ctx;
}
