import React, { useCallback, useState } from 'react';
import { View, Text, FlatList, TouchableOpacity, StyleSheet, Modal, TextInput, ActivityIndicator, Share } from 'react-native';
import { useFocusEffect } from '@react-navigation/native';
import * as serversApi from '../api/servers';
import { useAuth } from '../context/AuthContext';

export default function ChannelListScreen({ route, navigation }) {
  const { serverId, serverName } = route.params;
  const { user } = useAuth();
  const [server, setServer] = useState(null);
  const [createVisible, setCreateVisible] = useState(false);
  const [channelName, setChannelName] = useState('');
  const [creating, setCreating] = useState(false);
  const [error, setError] = useState('');

  const load = useCallback(async () => {
    const data = await serversApi.getServer(serverId);
    setServer(data);
  }, [serverId]);

  useFocusEffect(
    useCallback(() => {
      load();
    }, [load])
  );

  const isOwner = server?.owner_id === user?.id;

  const handleCreateChannel = async () => {
    setError('');
    setCreating(true);
    try {
      await serversApi.createChannel(serverId, { name: channelName.trim() });
      setChannelName('');
      setCreateVisible(false);
      await load();
    } catch (err) {
      setError(err?.response?.data?.message || 'Failed to create channel');
    } finally {
      setCreating(false);
    }
  };

  const shareInvite = () => {
    if (server?.invite_code) {
      Share.share({ message: `Join my Pulse server "${server.name}" with invite code: ${server.invite_code}` });
    }
  };

  return (
    <View style={styles.container}>
      <View style={styles.header}>
        <TouchableOpacity onPress={() => navigation.goBack()}>
          <Text style={styles.back}>{'<'}</Text>
        </TouchableOpacity>
        <Text style={styles.headerTitle}>{serverName}</Text>
        <TouchableOpacity onPress={shareInvite}>
          <Text style={styles.invite}>Invite</Text>
        </TouchableOpacity>
      </View>

      {!server ? (
        <ActivityIndicator style={{ marginTop: 40 }} color="#fff" />
      ) : (
        <FlatList
          data={server.channels}
          keyExtractor={(item) => item.id}
          contentContainerStyle={styles.list}
          renderItem={({ item }) => (
            <TouchableOpacity
              style={styles.channelRow}
              onPress={() =>
                navigation.navigate('ChannelView', { channelId: item.id, channelName: item.name, serverId })
              }
            >
              <Text style={styles.channelHash}>#</Text>
              <Text style={styles.channelName}>{item.name}</Text>
            </TouchableOpacity>
          )}
          ListEmptyComponent={<Text style={styles.empty}>No channels yet.</Text>}
        />
      )}

      {isOwner && (
        <TouchableOpacity style={styles.fab} onPress={() => setCreateVisible(true)}>
          <Text style={styles.fabText}>+ New Channel</Text>
        </TouchableOpacity>
      )}

      <Modal visible={createVisible} transparent animationType="fade" onRequestClose={() => setCreateVisible(false)}>
        <View style={styles.backdrop}>
          <View style={styles.card}>
            <Text style={styles.cardTitle}>Create a channel</Text>
            {error ? <Text style={styles.error}>{error}</Text> : null}
            <TextInput
              style={styles.input}
              placeholder="channel-name"
              placeholderTextColor="#888"
              autoCapitalize="none"
              value={channelName}
              onChangeText={setChannelName}
              autoFocus
            />
            <View style={styles.row}>
              <TouchableOpacity onPress={() => { setCreateVisible(false); setError(''); }}>
                <Text style={styles.secondaryButtonText}>Cancel</Text>
              </TouchableOpacity>
              <TouchableOpacity style={styles.primaryButton} onPress={handleCreateChannel} disabled={creating || !channelName.trim()}>
                {creating ? <ActivityIndicator color="#fff" /> : <Text style={styles.primaryButtonText}>Create</Text>}
              </TouchableOpacity>
            </View>
          </View>
        </View>
      </Modal>
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: '#1E1F22' },
  header: { flexDirection: 'row', alignItems: 'center', paddingTop: 56, paddingHorizontal: 16, paddingBottom: 16, gap: 12 },
  back: { color: '#fff', fontSize: 20, marginRight: 4 },
  headerTitle: { color: '#fff', fontSize: 18, fontWeight: '700', flex: 1 },
  invite: { color: '#5865F2', fontWeight: '600' },
  list: { paddingHorizontal: 16 },
  channelRow: { flexDirection: 'row', alignItems: 'center', paddingVertical: 12, paddingHorizontal: 10, borderRadius: 8 },
  channelHash: { color: '#888', fontSize: 18, marginRight: 8, fontWeight: '600' },
  channelName: { color: '#ddd', fontSize: 16 },
  empty: { color: '#888', textAlign: 'center', marginTop: 40 },
  fab: { position: 'absolute', bottom: 24, left: 16, right: 16, backgroundColor: '#5865F2', borderRadius: 10, paddingVertical: 14, alignItems: 'center' },
  fabText: { color: '#fff', fontWeight: '700' },
  backdrop: { flex: 1, backgroundColor: 'rgba(0,0,0,0.6)', justifyContent: 'center', padding: 24 },
  card: { backgroundColor: '#2B2D31', borderRadius: 12, padding: 20 },
  cardTitle: { color: '#fff', fontSize: 18, fontWeight: '700', marginBottom: 16 },
  input: { backgroundColor: '#1E1F22', color: '#fff', borderRadius: 8, paddingHorizontal: 14, paddingVertical: 12, fontSize: 16, marginBottom: 16 },
  row: { flexDirection: 'row', justifyContent: 'flex-end', alignItems: 'center', gap: 16 },
  primaryButton: { backgroundColor: '#5865F2', borderRadius: 8, paddingVertical: 10, paddingHorizontal: 18, alignItems: 'center' },
  primaryButtonText: { color: '#fff', fontWeight: '600' },
  secondaryButtonText: { color: '#aaa', fontWeight: '600' },
  error: { color: '#F23F42', marginBottom: 12 },
});
