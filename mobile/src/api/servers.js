import client from './client';

export function listServers() {
  return client.get('/servers').then((r) => r.data);
}

export function getServer(serverId) {
  return client.get(`/servers/${serverId}`).then((r) => r.data);
}

export function createServer({ name, icon_url }) {
  return client.post('/servers', { name, icon_url }).then((r) => r.data);
}

export function joinServer({ invite_code }) {
  return client.post('/servers/join', { invite_code }).then((r) => r.data);
}

export function leaveServer(serverId) {
  return client.delete(`/servers/${serverId}/leave`).then((r) => r.data);
}

export function regenerateInvite(serverId) {
  return client.post(`/servers/${serverId}/invite`).then((r) => r.data);
}

export function createChannel(serverId, { name }) {
  return client.post(`/servers/${serverId}/channels`, { name }).then((r) => r.data);
}

export function listChannels(serverId) {
  return client.get(`/servers/${serverId}/channels`).then((r) => r.data);
}
