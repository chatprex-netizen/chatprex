import { BACKEND_URL, CRM_API_BASE } from '../config';

const API_BASE_URL = CRM_API_BASE;

export function getStoredAuthToken(): string | null {
  if (typeof window === 'undefined') return null;
  return localStorage.getItem('casaya_auth_token') || localStorage.getItem('prexup_auth_token');
}

export function getAuthHeaders(extra: Record<string, string> = {}): Record<string, string> {
  const token = getStoredAuthToken();
  const headers: Record<string, string> = { ...extra };
  if (token) {
    headers['Authorization'] = `Bearer ${token}`;
  }
  return headers;
}

export async function fetchPublicApi<T>(endpoint: string): Promise<T> {
  const primaryUrl = `${BACKEND_URL}/api/public${endpoint}`;
  let response: Response;
  try {
    response = await fetch(primaryUrl, { headers: { 'Content-Type': 'application/json' } });
  } catch {
    if (typeof window !== 'undefined' && BACKEND_URL !== window.location.origin) {
      response = await fetch(`${window.location.origin}/api/public${endpoint}`, {
        headers: { 'Content-Type': 'application/json' },
      });
    } else {
      throw new Error('Error de conexión con el servidor público');
    }
  }
  if (!response.ok) {
    throw new ApiError(response.status, `Error ${response.status}`);
  }
  return response.json();
}

interface FetchOptions extends Omit<RequestInit, 'body'> {
  body?: any;
}

export class ApiError extends Error {
  constructor(public status: number, message: string) {
    super(message);
    this.name = 'ApiError';
  }
}

async function doFetch(url: string, options: FetchOptions = {}) {
  const headers = new Headers(options.headers);
  if (!headers.has('Content-Type') && !(options.body instanceof FormData)) {
    headers.set('Content-Type', 'application/json');
  }

  // Inyectar token JWT automáticamente
  const token = localStorage.getItem('casaya_auth_token') || localStorage.getItem('prexup_auth_token');
  if (token && !headers.has('Authorization')) {
    headers.set('Authorization', `Bearer ${token}`);
  }

  const config: RequestInit = {
    ...options,
    headers,
  };

  if (options.body && !(options.body instanceof FormData)) {
    config.body = JSON.stringify(options.body);
  } else if (options.body instanceof FormData) {
    config.body = options.body;
  }

  return fetch(url, config);
}

async function fetchApi<T>(endpoint: string, options: FetchOptions = {}): Promise<T> {
  const primaryUrl = `${API_BASE_URL}${endpoint}`;
  
  let response: Response;
  try {
    response = await doFetch(primaryUrl, options);
  } catch (initialErr) {
    // Si falla el fetch principal hacia api.casaya.pe (ej. DNS pendiente o caída de red),
    // reintentamos automáticamente hacia el backend local del mismo host si existe
    if (typeof window !== 'undefined' && API_BASE_URL !== `${window.location.origin}/api/crm`) {
      try {
        const fallbackUrl = `${window.location.origin}/api/crm${endpoint}`;
        response = await doFetch(fallbackUrl, options);
      } catch {
        throw new Error(initialErr instanceof Error ? initialErr.message : 'Error de conexión con el servidor de base de datos');
      }
    } else {
      throw new Error(initialErr instanceof Error ? initialErr.message : 'Error de conexión con el servidor de base de datos');
    }
  }

  // Si la respuesta no es OK, arrojar error con mensaje del servidor o status
  if (!response.ok) {
    let errorMessage = `Error ${response.status}`;
    try {
      const errorData = await response.json();
      if (errorData.details && Array.isArray(errorData.details)) {
        errorMessage = errorData.details.join(', ');
      } else {
        errorMessage = errorData.error || errorData.message || errorMessage;
      }
    } catch {
      const text = await response.text();
      if (text) errorMessage = text;
    }
    throw new ApiError(response.status, errorMessage);
  }

  // Comprobar si la respuesta está vacía (e.g. DELETE)
  const contentType = response.headers.get('content-type');
  if (contentType && contentType.includes('application/json')) {
    return await response.json();
  }
  
  return {} as T;
}

export const apiClient = {
  get: <T>(endpoint: string, options?: Omit<FetchOptions, 'method' | 'body'>) => 
    fetchApi<T>(endpoint, { ...options, method: 'GET' }),
    
  post: <T>(endpoint: string, data?: any, options?: Omit<FetchOptions, 'method' | 'body'>) => 
    fetchApi<T>(endpoint, { ...options, method: 'POST', body: data }),
    
  put: <T>(endpoint: string, data?: any, options?: Omit<FetchOptions, 'method' | 'body'>) => 
    fetchApi<T>(endpoint, { ...options, method: 'PUT', body: data }),
    
  delete: <T>(endpoint: string, options?: Omit<FetchOptions, 'method' | 'body'>) => 
    fetchApi<T>(endpoint, { ...options, method: 'DELETE' }),
};
