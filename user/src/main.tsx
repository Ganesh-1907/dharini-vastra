import { QueryClientProvider } from '@tanstack/react-query';
import { MotionConfig } from 'framer-motion';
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
      <MotionConfig reducedMotion="user" transition={{ ease: [0.22, 0.8, 0.24, 1] }}><RouterProvider router={router} /></MotionConfig>
    </QueryClientProvider>
  </StrictMode>,
);
