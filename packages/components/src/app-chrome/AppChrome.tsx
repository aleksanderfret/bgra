'use client';

import { type AppView, activeViewFromPathname, pathForView } from '@bga/components/app-views';
import { DEFAULT_LOCALE } from '@bga/utils/locale';
import { localeFromPathname } from '@bga/utils/locale-routing';
import {
  ActionIcon,
  AppShell,
  NavLink,
  Stack,
  Tooltip,
  UnstyledButton,
  useMantineTheme,
} from '@mantine/core';
import { useMediaQuery } from '@mantine/hooks';
import {
  IconBookUpload,
  IconLayoutSidebarLeftCollapse,
  IconLayoutSidebarLeftExpand,
  IconMessageQuestion,
  IconSchool,
  IconSettings,
} from '@tabler/icons-react';
import { usePathname, useRouter } from 'next/navigation';
import { type FC, type MouseEvent, type ReactNode, useState } from 'react';
import { useTranslation } from 'react-i18next';
import classes from './AppChrome.module.css';
import { loadSidebarCollapsed, saveSidebarCollapsed } from './sidebar-prefs';

export interface AppChromeProps {
  children: ReactNode;
}

interface NavItemConfig {
  view: AppView;
  labelKey: 'learn' | 'checkRule' | 'addGame' | 'settings';
  Icon: typeof IconSchool;
}

const NAV_ITEMS: readonly NavItemConfig[] = [
  { view: 'learn', labelKey: 'learn', Icon: IconSchool },
  { view: 'check-rule', labelKey: 'checkRule', Icon: IconMessageQuestion },
  { view: 'add-game', labelKey: 'addGame', Icon: IconBookUpload },
  { view: 'settings', labelKey: 'settings', Icon: IconSettings },
];

const NAVBAR_EXPANDED = 220;
const NAVBAR_COLLAPSED = 76;
const FOOTER_HEIGHT = 68;

interface SideNavItemProps {
  view: AppView;
  label: string;
  href: string;
  selected: boolean;
  collapsed: boolean;
  Icon: typeof IconSchool;
  onNavigate: (view: AppView) => void;
}

const SideNavItem: FC<SideNavItemProps> = ({
  view,
  label,
  href,
  selected,
  collapsed,
  Icon,
  onNavigate,
}) => {
  const handleClick = (event: MouseEvent<HTMLAnchorElement>): void => {
    event.preventDefault();
    onNavigate(view);
  };

  return (
    <Tooltip label={label} disabled={!collapsed} position="right">
      <NavLink
        href={href}
        label={collapsed ? undefined : label}
        leftSection={<Icon size={22} stroke={1.75} />}
        active={selected}
        onClick={handleClick}
        aria-label={label}
        variant="subtle"
        color="gray"
      />
    </Tooltip>
  );
};

interface BottomNavItemProps {
  view: AppView;
  label: string;
  selected: boolean;
  Icon: typeof IconSchool;
  onNavigate: (view: AppView) => void;
}

const BottomNavItem: FC<BottomNavItemProps> = ({ view, label, selected, Icon, onNavigate }) => {
  const handleClick = (): void => {
    onNavigate(view);
  };

  const tabClass = selected ? `${classes.bottomTab} ${classes.bottomTabActive}` : classes.bottomTab;

  return (
    <UnstyledButton
      type="button"
      className={tabClass}
      aria-label={label}
      aria-current={selected ? 'page' : undefined}
      onClick={handleClick}
    >
      <Icon size={22} stroke={1.75} aria-hidden />
      <span>{label}</span>
    </UnstyledButton>
  );
};

export const AppChrome: FC<AppChromeProps> = ({ children }) => {
  const { t } = useTranslation();
  const theme = useMantineTheme();
  const router = useRouter();
  const pathname = usePathname();
  const locale = localeFromPathname(pathname) ?? DEFAULT_LOCALE;
  const active = activeViewFromPathname(pathname);
  const isDesktop = useMediaQuery(`(min-width: ${theme.breakpoints.md})`, true, {
    getInitialValueInEffect: false,
  });
  const [collapsed, setCollapsed] = useState(loadSidebarCollapsed);

  const handleCollapseToggle = (): void => {
    const next = !collapsed;
    setCollapsed(next);
    saveSidebarCollapsed(next);
  };

  const handleNavigate = (view: AppView): void => {
    const next = pathForView(locale, view);
    if (next !== pathname) {
      router.push(next);
    }
  };

  const collapseLabel = collapsed ? t('appChrome.expandNav') : t('appChrome.collapseNav');
  const CollapseIcon = collapsed ? IconLayoutSidebarLeftExpand : IconLayoutSidebarLeftCollapse;

  return (
    <AppShell
      className={classes.shell}
      classNames={{
        root: classes.shellRoot,
        navbar: classes.navbar,
        main: classes.main,
        footer: classes.footer,
      }}
      padding="md"
      navbar={
        isDesktop
          ? {
              width: collapsed ? NAVBAR_COLLAPSED : NAVBAR_EXPANDED,
              breakpoint: 'md',
              collapsed: { mobile: true, desktop: false },
            }
          : { width: 0, breakpoint: 'md', collapsed: { mobile: true, desktop: true } }
      }
      footer={{
        height: FOOTER_HEIGHT,
        collapsed: isDesktop === true,
      }}
      withBorder={false}
    >
      {isDesktop ? (
        <AppShell.Navbar p="sm" aria-label={t('appNav.label')}>
          <Stack className={classes.navStack} justify="space-between" gap="sm">
            <Stack gap={4}>
              {NAV_ITEMS.map(({ view, labelKey, Icon }) => (
                <SideNavItem
                  key={view}
                  view={view}
                  label={t(`appNav.${labelKey}`)}
                  href={pathForView(locale, view)}
                  selected={active === view}
                  collapsed={collapsed}
                  Icon={Icon}
                  onNavigate={handleNavigate}
                />
              ))}
            </Stack>
            <Tooltip label={collapseLabel} position="right">
              <ActionIcon
                type="button"
                variant="subtle"
                size="lg"
                aria-label={collapseLabel}
                onClick={handleCollapseToggle}
                mih={44}
                miw={44}
              >
                <CollapseIcon size={22} stroke={1.75} />
              </ActionIcon>
            </Tooltip>
          </Stack>
        </AppShell.Navbar>
      ) : null}

      <AppShell.Main>{children}</AppShell.Main>

      {isDesktop ? null : (
        <AppShell.Footer p="xs" withBorder={false}>
          <nav className={classes.bottomTabs} aria-label={t('appNav.label')}>
            {NAV_ITEMS.map(({ view, labelKey, Icon }) => (
              <BottomNavItem
                key={view}
                view={view}
                label={t(`appNav.${labelKey}`)}
                selected={active === view}
                Icon={Icon}
                onNavigate={handleNavigate}
              />
            ))}
          </nav>
        </AppShell.Footer>
      )}
    </AppShell>
  );
};
