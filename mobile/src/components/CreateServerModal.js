import React, { useState } from 'react';
import { Modal, View, Text, TextInput, TouchableOpacity, StyleSheet, ActivityIndicator } from 'react-native';

export default function CreateServerModal({ visible, onClose, onCreate }) {
  const [name, setName] = useState('');
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);

  const reset = () => {
    setName('');
    setError('');
    setLoading(false);
  };

  const submit = async () => {
    setError('');
    setLoading(true);
    try {
      await onCreate(name.trim());
      reset();
    } catch (err) {
      setError(err?.response?.data?.message || 'Failed to create server');
    } finally {
      setLoading(false);
    }
  };

  return (
    <Modal visible={visible} transparent animationType="fade" onRequestClose={onClose}>
      <View style={styles.backdrop}>
        <View style={styles.card}>
          <Text style={styles.title}>Create a server</Text>
          {error ? <Text style={styles.error}>{error}</Text> : null}
          <TextInput
            style={styles.input}
            placeholder="Server name"
            placeholderTextColor="#888"
            value={name}
            onChangeText={setName}
            autoFocus
          />
          <View style={styles.row}>
            <TouchableOpacity style={styles.secondaryButton} onPress={() => { reset(); onClose(); }}>
              <Text style={styles.secondaryButtonText}>Cancel</Text>
            </TouchableOpacity>
            <TouchableOpacity style={styles.primaryButton} onPress={submit} disabled={loading || !name.trim()}>
              {loading ? <ActivityIndicator color="#fff" /> : <Text style={styles.primaryButtonText}>Create</Text>}
            </TouchableOpacity>
          </View>
        </View>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  backdrop: { flex: 1, backgroundColor: 'rgba(0,0,0,0.6)', justifyContent: 'center', padding: 24 },
  card: { backgroundColor: '#2B2D31', borderRadius: 12, padding: 20 },
  title: { color: '#fff', fontSize: 18, fontWeight: '700', marginBottom: 16 },
  input: { backgroundColor: '#1E1F22', color: '#fff', borderRadius: 8, paddingHorizontal: 14, paddingVertical: 12, fontSize: 16, marginBottom: 16 },
  row: { flexDirection: 'row', justifyContent: 'flex-end', gap: 12 },
  primaryButton: { backgroundColor: '#5865F2', borderRadius: 8, paddingVertical: 10, paddingHorizontal: 18, alignItems: 'center' },
  primaryButtonText: { color: '#fff', fontWeight: '600' },
  secondaryButton: { paddingVertical: 10, paddingHorizontal: 18, alignItems: 'center' },
  secondaryButtonText: { color: '#aaa', fontWeight: '600' },
  error: { color: '#F23F42', marginBottom: 12 },
});
