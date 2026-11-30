import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import './index.css';
import { AppProvider } from '@/lib/app-context';
import App from './App';
import { initBackend } from '@/lib/backend';

initBackend().then(() => createRoot(document.getElementById('root')!).render(<StrictMode><AppProvider><App /></AppProvider></StrictMode>));
