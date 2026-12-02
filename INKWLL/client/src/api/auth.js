import api from './client';

export async function signupUser(payload) {
  const { data } = await api.post('/auth/signup', payload);
  return data;
}

export async function loginUser(payload) {
  const { data } = await api.post('/auth/login', payload);
  return data;
}

export async function fetchCurrentUser() {
  const { data } = await api.get('/auth/me');
  return data.user;
}
