import { AppChrome } from '@bga/components/app-chrome';
import type { ReactNode } from 'react';

interface MainLayoutProps {
  children: ReactNode;
}

const MainLayout = ({ children }: MainLayoutProps) => <AppChrome>{children}</AppChrome>;

export default MainLayout;
