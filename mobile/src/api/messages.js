import client from './client';

export function getChannel(channelId) {
  return client.get(`/channels/${channelId}`).then((r) => r.data);
}

export function getMessages(channelId, { before, limit = 50 } = {}) {
  const params = { limit };
  if (before) params.before = before;
  return client.get(`/channels/${channelId}/messages`, { params }).then((r) => r.data);
}

export function sendMessageRest(channelId, content) {
  return client.post(`/channels/${channelId}/messages`, { content }).then((r) => r.data);
}

export function editMessage(messageId, content) {
  return client.patch(`/messages/${messageId}`, { content }).then((r) => r.data);
}

export function deleteMessage(messageId) {
  return client.delete(`/messages/${messageId}`).then((r) => r.data);
}
