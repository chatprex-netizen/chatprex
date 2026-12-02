import { BACKEND_URL } from '../config';
import { AIConfig } from '../types';
import { getAuthHeaders } from './api-client';

const AI_API_BASE = `${BACKEND_URL}/api/ai`;

async function fetchAiWithFallback(path: string, init: RequestInit): Promise<Response> {
  try {
    return await fetch(`${AI_API_BASE}${path}`, init);
  } catch (err) {
    if (typeof window !== 'undefined' && BACKEND_URL !== window.location.origin) {
      return await fetch(`${window.location.origin}/api/ai${path}`, init);
    }
    throw err;
  }
}

export const getAIConfigFromServer = async (): Promise<{
  provider: 'deepseek' | 'openai' | 'groq';
  model: string;
  configured: boolean;
  source: string;
}> => {
  const response = await fetchAiWithFallback('/config', {
    method: 'GET',
    headers: getAuthHeaders({ 'Content-Type': 'application/json' }),
  });

  if (!response.ok) {
    throw new Error('No se pudo obtener la configuración de IA del servidor.');
  }

  return response.json();
};

export const saveAIConfigToServer = async (config: Partial<AIConfig>): Promise<void> => {
  const response = await fetchAiWithFallback('/config', {
    method: 'POST',
    headers: getAuthHeaders({ 'Content-Type': 'application/json' }),
    body: JSON.stringify(config),
  });

  if (!response.ok) {
    const errData = await response.json().catch(() => ({}));
    throw new Error(errData.error || 'No se pudo guardar la configuración de IA.');
  }
};

export const generateCopy = async (prompt: string, aiConfig: AIConfig): Promise<string> => {
  const response = await fetchAiWithFallback('/generate', {
    method: 'POST',
    headers: getAuthHeaders({ 'Content-Type': 'application/json' }),
    body: JSON.stringify({
      prompt,
      provider: aiConfig.provider,
      model: aiConfig.model,
      temperature: 0.7,
    }),
  });

  if (!response.ok) {
    const errData = await response.json().catch(() => ({}));
    throw new Error(errData.error || `Error en el servidor de IA (${response.status})`);
  }

  const data = await response.json();
  return data.content || 'No se pudo generar respuesta.';
};
