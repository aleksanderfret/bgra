import { AppChrome } from '@bga/components/app-chrome';
import { AssistantReadyGate } from '@bga/components/assistant-ready-gate';
import type { ReactNode } from 'react';

interface MainLayoutProps {
  children: ReactNode;
}

/** Boot wait stays inside the chrome so the side/bottom nav never disappears. */
const MainLayout = ({ children }: MainLayoutProps) => (
  <AppChrome>
    <AssistantReadyGate>{children}</AssistantReadyGate>
  </AppChrome>
);

export default MainLayout;
