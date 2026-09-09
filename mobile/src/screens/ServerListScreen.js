import React, { useCallback, useState } from 'react';
import { View, Text, FlatList, TouchableOpacity, StyleSheet, RefreshControl } from 'react-native';
import { useFocusEffect } from '@react-navigation/native';
import * as serversApi from '../api/servers';
import { useAuth } from '../context/AuthContext';
import CreateServerModal from '../components/CreateServerModal';
import JoinServerModal from '../components/JoinServerModal';

export default function ServerListScreen({ navigation }) {
  const { user, logout } = useAuth();
  const [servers, setServers] = useState([]);
  const [refreshing, setRefreshing] = useState(false);
  const [createVisible, setCreateVisible] = useState(false);
  const [joinVisible, setJoinVisible] = useState(false);

  const load = useCallback(async () => {
    const data = await serversApi.listServers();
    setServers(data);
  }, []);

  useFocusEffect(
    useCallback(() => {
      load();
    }, [load])
  );

  const onRefresh = async () => {
    setRefreshing(true);
    try {
      await load();
    } finally {
      setRefreshing(false);
    }
  };

  const handleCreate = async (name) => {
    const server = await serversApi.createServer({ name });
    setCreateVisible(false);
    await load();
    navigation.navigate('ChannelList', { serverId: server.id, serverName: server.name });
  };

  const handleJoin = async (invite_code) => {
    const server = await serversApi.joinServer({ invite_code });
    setJoinVisible(false);
    await load();
    navigation.navigate('ChannelList', { serverId: server.id, serverName: server.name });
  };

  return (
    <View style={styles.container}>
      <View style={styles.header}>
        <Text style={styles.headerTitle}>Servers</Text>
        <Text style={styles.headerUser}>{user?.username}</Text>
        <TouchableOpacity onPress={logout}>
          <Text style={styles.logout}>Log out</Text>
        </TouchableOpacity>
      </View>

      <FlatList
        data={servers}
        keyExtractor={(item) => item.id}
        contentContainerStyle={styles.list}
        refreshControl={<RefreshControl refreshing={refreshing} onRefresh={onRefresh} tintColor="#fff" />}
        renderItem={({ item }) => (
          <TouchableOpacity
            style={styles.serverRow}
            onPress={() => navigation.navigate('ChannelList', { serverId: item.id, serverName: item.name })}
          >
            <View style={styles.serverIcon}>
              <Text style={styles.serverIconText}>{item.name.slice(0, 2).toUpperCase()}</Text>
            </View>
            <View style={{ flex: 1 }}>
              <Text style={styles.serverName}>{item.name}</Text>
              <Text style={styles.serverMeta}>{item.my_role === 'owner' ? 'Owner' : 'Member'} · Invite: {item.invite_code}</Text>
            </View>
          </TouchableOpacity>
        )}
        ListEmptyComponent={
          <Text style={styles.empty}>No servers yet. Create one or join with an invite code.</Text>
        }
      />

      <View style={styles.footer}>
        <TouchableOpacity style={styles.footerButton} onPress={() => setJoinVisible(true)}>
          <Text style={styles.footerButtonText}>Join Server</Text>
        </TouchableOpacity>
        <TouchableOpacity style={[styles.footerButton, styles.footerButtonPrimary]} onPress={() => setCreateVisible(true)}>
          <Text style={styles.footerButtonText}>Create Server</Text>
        </TouchableOpacity>
      </View>

      <CreateServerModal visible={createVisible} onClose={() => setCreateVisible(false)} onCreate={handleCreate} />
      <JoinServerModal visible={joinVisible} onClose={() => setJoinVisible(false)} onJoin={handleJoin} />
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: '#1E1F22' },
  header: { flexDirection: 'row', alignItems: 'center', paddingTop: 56, paddingHorizontal: 20, paddingBottom: 16, gap: 12 },
  headerTitle: { color: '#fff', fontSize: 22, fontWeight: '700', flex: 1 },
  headerUser: { color: '#aaa' },
  logout: { color: '#F23F42', marginLeft: 12 },
  list: { paddingHorizontal: 16, paddingBottom: 100 },
  serverRow: { flexDirection: 'row', alignItems: 'center', backgroundColor: '#2B2D31', borderRadius: 10, padding: 14, marginBottom: 10 },
  serverIcon: { width: 44, height: 44, borderRadius: 22, backgroundColor: '#5865F2', alignItems: 'center', justifyContent: 'center', marginRight: 14 },
  serverIconText: { color: '#fff', fontWeight: '700' },
  serverName: { color: '#fff', fontSize: 16, fontWeight: '600' },
  serverMeta: { color: '#999', fontSize: 12, marginTop: 2 },
  empty: { color: '#888', textAlign: 'center', marginTop: 40 },
  footer: { position: 'absolute', bottom: 0, left: 0, right: 0, flexDirection: 'row', padding: 16, gap: 12, backgroundColor: '#1E1F22', borderTopWidth: 1, borderTopColor: '#2B2D31' },
  footerButton: { flex: 1, backgroundColor: '#2B2D31', borderRadius: 8, paddingVertical: 14, alignItems: 'center' },
  footerButtonPrimary: { backgroundColor: '#5865F2' },
  footerButtonText: { color: '#fff', fontWeight: '600' },
});
