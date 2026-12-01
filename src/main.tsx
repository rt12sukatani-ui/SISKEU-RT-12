import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { registerSW } from 'virtual:pwa-register';
import App from './App.tsx';
import { ErrorBoundary } from './components/ErrorBoundary.tsx';
import './index.css';

registerSW({ immediate: true });

if (typeof document !== 'undefined') {
  const markTouched = (el: EventTarget | null) => {
    if (el instanceof HTMLInputElement || el instanceof HTMLTextAreaElement) {
      el.setAttribute('data-field-touched', 'true');
    }
  };
  const syncTouchedByValue = (el: EventTarget | null) => {
    if (el instanceof HTMLInputElement || el instanceof HTMLTextAreaElement) {
      if (el.value.trim().length > 0) {
        el.setAttribute('data-field-touched', 'true');
      } else {
        el.removeAttribute('data-field-touched');
      }
    }
  };
  document.addEventListener('pointerdown', (e) => markTouched(e.target), true);
  document.addEventListener('focusin', (e) => markTouched(e.target), true);
  document.addEventListener('input', (e) => syncTouchedByValue(e.target), true);
  document.addEventListener('change', (e) => syncTouchedByValue(e.target), true);
}

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <ErrorBoundary>
      <App />
    </ErrorBoundary>
  </StrictMode>
);
