import '@fontsource-variable/bricolage-grotesque';
import '@fontsource-variable/instrument-sans';
import '@fontsource-variable/jetbrains-mono';
import './index.css';
import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { BrowserRouter } from 'react-router';
import App from './App';
import { OturumSaglayici } from './auth/oturum';
import { BildirimSaglayici } from './components/bildirim';

createRoot(document.getElementById('kok')!).render(
  <StrictMode>
    <BrowserRouter>
      <BildirimSaglayici>
        <OturumSaglayici>
          <App />
        </OturumSaglayici>
      </BildirimSaglayici>
    </BrowserRouter>
  </StrictMode>,
);
