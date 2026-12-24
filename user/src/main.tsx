import { QueryClientProvider } from '@tanstack/react-query';
import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { RouterProvider } from 'react-router/dom';
import { router } from './App';
import { queryClient } from './lib/query';
import { startNative } from './native/app';
import { useSession } from './stores/session';
import { applyTheme, systemDark, useUi } from './stores/ui';
import './styles.css';

systemDark().addEventListener('change', () => applyTheme(useUi.getState().theme));
void useSession.getState().start();
void startNative(router);

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <QueryClientProvider client={queryClient}>
      <RouterProvider router={router} />
    </QueryClientProvider>
  </StrictMode>,
);
