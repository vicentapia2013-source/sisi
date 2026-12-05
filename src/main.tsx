import { createRoot } from 'react-dom/client';
import App from './App.tsx';
import './index.css';

(window as unknown as { __GAME_BOOTED__?: boolean }).__GAME_BOOTED__ = true;

createRoot(document.getElementById('root')!).render(<App />);
