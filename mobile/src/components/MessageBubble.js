import React from 'react';
import { View, Text, StyleSheet, TouchableOpacity, Alert } from 'react-native';

function formatTime(iso) {
  const d = new Date(iso);
  return d.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
}

export default function MessageBubble({ message, isOwn, onDelete }) {
  const handleLongPress = () => {
    if (!isOwn) return;
    Alert.alert('Message options', message.content, [
      { text: 'Cancel', style: 'cancel' },
      { text: 'Delete', style: 'destructive', onPress: () => onDelete(message.id) },
    ]);
  };

  return (
    <TouchableOpacity activeOpacity={isOwn ? 0.6 : 1} onLongPress={handleLongPress} style={styles.row}>
      <View style={styles.avatar}>
        <Text style={styles.avatarText}>{message.username?.slice(0, 2).toUpperCase()}</Text>
      </View>
      <View style={{ flex: 1 }}>
        <View style={styles.headerRow}>
          <Text style={styles.username}>{message.username}</Text>
          <Text style={styles.time}>{formatTime(message.created_at)}</Text>
          {message.edited_at ? <Text style={styles.edited}>(edited)</Text> : null}
        </View>
        <Text style={styles.content}>{message.content}</Text>
      </View>
    </TouchableOpacity>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', paddingHorizontal: 16, paddingVertical: 6 },
  avatar: { width: 36, height: 36, borderRadius: 18, backgroundColor: '#5865F2', alignItems: 'center', justifyContent: 'center', marginRight: 12 },
  avatarText: { color: '#fff', fontWeight: '700', fontSize: 12 },
  headerRow: { flexDirection: 'row', alignItems: 'baseline', gap: 8 },
  username: { color: '#fff', fontWeight: '600', fontSize: 14 },
  time: { color: '#777', fontSize: 11 },
  edited: { color: '#777', fontSize: 11, fontStyle: 'italic' },
  content: { color: '#dcddde', fontSize: 15, marginTop: 2 },
});
