import React from 'react';
import ReactDOM from 'react-dom/client';
import { App } from './App';
import { ThemeProvider } from './context/ThemeContext';
import { CRMProvider } from './context/CRMContext';
import { ErrorBoundary } from './components/common/ErrorBoundary';
import './index.css';

// Auto-recuperación ante despliegues nuevos (chunk hash obsoleto en pestañas abiertas)
const CHUNK_RELOAD_KEY = 'casaya_chunk_reload_at';
window.addEventListener('vite:preloadError', (event) => {
  event.preventDefault();
  try {
    const last = Number(sessionStorage.getItem(CHUNK_RELOAD_KEY) || '0');
    if (Date.now() - last > 15000) {
      sessionStorage.setItem(CHUNK_RELOAD_KEY, String(Date.now()));
      window.location.reload();
    }
  } catch {
    window.location.reload();
  }
});

ReactDOM.createRoot(document.getElementById('root')!).render(
  <React.StrictMode>
    <ThemeProvider>
      <CRMProvider>
        <ErrorBoundary>
          <App />
        </ErrorBoundary>
      </CRMProvider>
    </ThemeProvider>
  </React.StrictMode>
);
