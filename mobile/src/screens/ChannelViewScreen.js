import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  View,
  Text,
  FlatList,
  TextInput,
  TouchableOpacity,
  StyleSheet,
  KeyboardAvoidingView,
  Platform,
  ActivityIndicator,
} from 'react-native';
import * as messagesApi from '../api/messages';
import { useAuth } from '../context/AuthContext';
import { useSocket } from '../context/SocketContext';
import MessageBubble from '../components/MessageBubble';
import TypingIndicator from '../components/TypingIndicator';

const TYPING_STOP_DELAY = 2000; // ms of input inactivity before we emit typing:stop
const TYPING_EXPIRE_MS = 5000; // clear a stale "is typing" if no update arrives in time

export default function ChannelViewScreen({ route, navigation }) {
  const { channelId, channelName } = route.params;
  const { user } = useAuth();
  const { socket, connected, reconnectSignal, joinChannel, leaveChannel } = useSocket();

  const [messages, setMessages] = useState([]); // newest-first, matches REST + inverted FlatList
  const [loadingInitial, setLoadingInitial] = useState(true);
  const [loadingMore, setLoadingMore] = useState(false);
  const [hasMore, setHasMore] = useState(true);
  const [input, setInput] = useState('');
  const [typingUsers, setTypingUsers] = useState({}); // userId -> { username, expiresAt }

  const isTypingRef = useRef(false);
  const typingStopTimerRef = useRef(null);
  const typingExpiryIntervalRef = useRef(null);

  navigation.setOptions?.({ title: `#${channelName}` });

  const mergeMessages = useCallback((incoming, prevList) => {
    const byId = new Map(prevList.map((m) => [m.id, m]));
    incoming.forEach((m) => byId.set(m.id, m));
    return Array.from(byId.values()).sort((a, b) => new Date(b.created_at) - new Date(a.created_at));
  }, []);

  const loadInitial = useCallback(async () => {
    setLoadingInitial(true);
    try {
      const data = await messagesApi.getMessages(channelId, { limit: 50 });
      setMessages(data);
      setHasMore(data.length === 50);
    } finally {
      setLoadingInitial(false);
    }
  }, [channelId]);

  // Initial mount: fetch history + join the socket room.
  useEffect(() => {
    loadInitial();
  }, [loadInitial]);

  useEffect(() => {
    joinChannel(channelId);
    return () => leaveChannel(channelId);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [channelId, connected]);

  // Reconnection contract: re-join the room and re-fetch recent messages to fill
  // any gap that opened up while the socket was disconnected.
  const isFirstReconnectRef = useRef(true);
  useEffect(() => {
    if (isFirstReconnectRef.current) {
      isFirstReconnectRef.current = false;
      return;
    }
    joinChannel(channelId);
    messagesApi.getMessages(channelId, { limit: 50 }).then((data) => {
      setMessages((prev) => mergeMessages(data, prev));
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [reconnectSignal]);

  // Socket event listeners
  useEffect(() => {
    if (!socket) return;

    const onNew = (msg) => {
      if (msg.channelId !== channelId) return;
      setMessages((prev) => {
        if (prev.some((m) => m.id === msg.id)) return prev;
        return [{ ...msg, created_at: msg.created_at }, ...prev];
      });
    };

    const onUpdated = (upd) => {
      if (upd.channelId !== channelId) return;
      setMessages((prev) => prev.map((m) => (m.id === upd.id ? { ...m, content: upd.content, edited_at: upd.edited_at } : m)));
    };

    const onDeleted = (del) => {
      if (del.channelId !== channelId) return;
      setMessages((prev) => prev.filter((m) => m.id !== del.id));
    };

    const onTyping = ({ channelId: cid, userId, username, isTyping }) => {
      if (cid !== channelId || userId === user.id) return;
      setTypingUsers((prev) => {
        const next = { ...prev };
        if (isTyping) {
          next[userId] = { username, expiresAt: Date.now() + TYPING_EXPIRE_MS };
        } else {
          delete next[userId];
        }
        return next;
      });
    };

    socket.on('message:new', onNew);
    socket.on('message:updated', onUpdated);
    socket.on('message:deleted', onDeleted);
    socket.on('typing:update', onTyping);

    return () => {
      socket.off('message:new', onNew);
      socket.off('message:updated', onUpdated);
      socket.off('message:deleted', onDeleted);
      socket.off('typing:update', onTyping);
    };
  }, [socket, channelId, user.id]);

  // Expire stale typing indicators (e.g. if a typing:stop event never arrived).
  useEffect(() => {
    typingExpiryIntervalRef.current = setInterval(() => {
      setTypingUsers((prev) => {
        const now = Date.now();
        const next = {};
        let changed = false;
        Object.entries(prev).forEach(([uid, v]) => {
          if (v.expiresAt > now) next[uid] = v;
          else changed = true;
        });
        return changed ? next : prev;
      });
    }, 1000);
    return () => clearInterval(typingExpiryIntervalRef.current);
  }, []);

  const loadMore = async () => {
    if (loadingMore || !hasMore || messages.length === 0) return;
    setLoadingMore(true);
    try {
      const oldest = messages[messages.length - 1];
      const data = await messagesApi.getMessages(channelId, { before: oldest.id, limit: 50 });
      setMessages((prev) => mergeMessages(data, prev));
      setHasMore(data.length === 50);
    } finally {
      setLoadingMore(false);
    }
  };

  const stopTyping = () => {
    if (isTypingRef.current) {
      isTypingRef.current = false;
      socket?.emit('typing:stop', { channelId });
    }
    if (typingStopTimerRef.current) clearTimeout(typingStopTimerRef.current);
  };

  const handleChangeText = (text) => {
    setInput(text);
    if (text.length === 0) {
      stopTyping();
      return;
    }
    if (!isTypingRef.current) {
      isTypingRef.current = true;
      socket?.emit('typing:start', { channelId });
    }
    if (typingStopTimerRef.current) clearTimeout(typingStopTimerRef.current);
    typingStopTimerRef.current = setTimeout(stopTyping, TYPING_STOP_DELAY);
  };

  const handleSend = async () => {
    const content = input.trim();
    if (!content) return;
    setInput('');
    stopTyping();

    if (socket && connected) {
      socket.emit('message:send', { channelId, content });
    } else {
      // Fallback REST send per spec, for when the socket is briefly down.
      try {
        const msg = await messagesApi.sendMessageRest(channelId, content);
        setMessages((prev) => (prev.some((m) => m.id === msg.id) ? prev : [msg, ...prev]));
      } catch (err) {
        // best-effort MVP: restore the input so the user can retry
        setInput(content);
      }
    }
  };

  const handleDelete = async (messageId) => {
    setMessages((prev) => prev.filter((m) => m.id !== messageId));
    try {
      await messagesApi.deleteMessage(messageId);
    } catch (err) {
      // if it fails, a refresh will bring it back; acceptable for MVP
    }
  };

  const typingNames = Object.values(typingUsers).map((v) => v.username);

  return (
    <KeyboardAvoidingView style={styles.container} behavior={Platform.OS === 'ios' ? 'padding' : undefined} keyboardVerticalOffset={90}>
      {!connected && (
        <View style={styles.reconnectBanner}>
          <Text style={styles.reconnectText}>Reconnecting...</Text>
        </View>
      )}

      {loadingInitial ? (
        <ActivityIndicator style={{ flex: 1 }} color="#fff" />
      ) : (
        <FlatList
          data={messages}
          keyExtractor={(item) => item.id}
          inverted
          contentContainerStyle={styles.list}
          renderItem={({ item }) => (
            <MessageBubble message={item} isOwn={item.userId === user.id || item.user_id === user.id} onDelete={handleDelete} />
          )}
          onEndReached={loadMore}
          onEndReachedThreshold={0.3}
          ListFooterComponent={loadingMore ? <ActivityIndicator color="#888" style={{ marginVertical: 12 }} /> : null}
        />
      )}

      <TypingIndicator usernames={typingNames} />

      <View style={styles.inputRow}>
        <TextInput
          style={styles.input}
          value={input}
          onChangeText={handleChangeText}
          placeholder={`Message #${channelName}`}
          placeholderTextColor="#888"
          multiline
        />
        <TouchableOpacity style={styles.sendButton} onPress={handleSend} disabled={!input.trim()}>
          <Text style={styles.sendButtonText}>Send</Text>
        </TouchableOpacity>
      </View>
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: '#1E1F22' },
  list: { paddingVertical: 12 },
  reconnectBanner: { backgroundColor: '#F0B232', paddingVertical: 6, alignItems: 'center' },
  reconnectText: { color: '#1E1F22', fontWeight: '600', fontSize: 12 },
  inputRow: { flexDirection: 'row', alignItems: 'flex-end', padding: 12, gap: 8, borderTopWidth: 1, borderTopColor: '#2B2D31' },
  input: { flex: 1, backgroundColor: '#2B2D31', color: '#fff', borderRadius: 20, paddingHorizontal: 16, paddingVertical: 10, fontSize: 15, maxHeight: 120 },
  sendButton: { backgroundColor: '#5865F2', borderRadius: 20, paddingHorizontal: 16, paddingVertical: 10 },
  sendButtonText: { color: '#fff', fontWeight: '600' },
});
