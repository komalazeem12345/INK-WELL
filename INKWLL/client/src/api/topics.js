import api from './client';

export async function getTopics({ search = '', tag = '', page = 1, limit = 9 } = {}) {
  const params = { page, limit };
  if (search.trim()) params.search = search.trim();
  if (tag.trim()) params.tag = tag.trim();
  const { data } = await api.get('/topics', { params });
  return data;
}

export async function getTopic(id) {
  const { data } = await api.get(`/topics/${id}`);
  return data.topic;
}

export async function createTopic(payload) {
  const { data } = await api.post('/topics', payload);
  return data.topic;
}

export async function updateTopic(id, payload) {
  const { data } = await api.put(`/topics/${id}`, payload);
  return data.topic;
}

export async function deleteTopic(id) {
  const { data } = await api.delete(`/topics/${id}`);
  return data;
}

export async function generateTopicQuiz(id, { regenerate = false } = {}) {
  const { data } = await api.post(`/topics/${id}/quiz`, { regenerate });
  return data;
}
