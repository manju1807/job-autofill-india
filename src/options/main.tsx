import '@/styles/globals.css';
import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { App } from '@/app/App';
import { Toaster } from '@/components/ui/sonner';

const root = document.getElementById('root');
if (!root) throw new Error('Options root element missing');

createRoot(root).render(
  <StrictMode>
    <App surface="options" />
    <Toaster position="bottom-right" />
  </StrictMode>,
);
