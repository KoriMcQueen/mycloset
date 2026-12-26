import '@fontsource-variable/assistant/index.css';
import '@fontsource/bellefair/400.css';
import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { purgeDeleted } from './db';
import { App } from './App';
import { sweepTiny } from './lib/photos';
import { resumeQueue } from './lib/upload';
import './styles.css';
import { isDemo } from './ui/env';

createRoot(document.getElementById('root')!).render(<StrictMode><App /></StrictMode>);
if (isDemo) void import('./demo').then((m) => m.loadDemo()).catch(console.warn);
void purgeDeleted().then(resumeQueue);
setTimeout(() => void sweepTiny().catch(console.warn), 4000);
