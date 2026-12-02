import { INSTAGRAM_API_BASE } from '../../config';
import { getAuthHeaders } from '../api-client';

const BACKEND_API_BASE = INSTAGRAM_API_BASE;

export async function saveIntegrationConfig(config: {
  ig_account_id: string;
  access_token: string;
  verify_token?: string;
  app_secret?: string;
  app_id?: string;
}) {
  const res = await fetch(`${BACKEND_API_BASE}/config`, {
    method: 'POST',
    headers: getAuthHeaders({ 'Content-Type': 'application/json' }),
    body: JSON.stringify(config),
  });

  if (!res.ok) {
    const errorData = await res.json().catch(() => ({}));
    throw new Error(errorData.error || `Error del servidor: ${res.status}`);
  }

  return res.json();
}

export async function testBackendConnection(config: {
  ig_account_id: string;
  access_token: string;
}) {
  const res = await fetch(`${BACKEND_API_BASE}/config/test`, {
    method: 'POST',
    headers: getAuthHeaders({ 'Content-Type': 'application/json' }),
    body: JSON.stringify(config),
  });

  if (!res.ok) {
    const errorData = await res.json().catch(() => ({}));
    throw new Error(errorData.error || `Error del servidor: ${res.status}`);
  }

  return res.json();
}

export async function getIntegrationConfig() {
  const res = await fetch(`${BACKEND_API_BASE}/config`, {
    headers: getAuthHeaders(),
  });
  if (!res.ok) throw new Error('Error al obtener la configuración');
  return res.json();
}
