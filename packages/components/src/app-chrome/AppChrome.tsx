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
  type Icon as TablerIcon,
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
  Icon: TablerIcon;
}

const NAV_ITEMS: readonly NavItemConfig[] = [
  { view: 'learn', labelKey: 'learn', Icon: IconSchool },
  { view: 'check-rule', labelKey: 'checkRule', Icon: IconMessageQuestion },
  { view: 'add-game', labelKey: 'addGame', Icon: IconBookUpload },
  { view: 'settings', labelKey: 'settings', Icon: IconSettings },
];

/** Nav chrome gutters (multiples of 4); icon size is a multiple of 2. */
const CHROME_GAP_PX = 12;
const NAV_TILE_PX = 44;
const NAVBAR_EXPANDED = 220;
/** Desktop: left gap + tile + right gap (divider sits on the navbar’s right edge). */
const NAVBAR_COLLAPSED = CHROME_GAP_PX + NAV_TILE_PX + CHROME_GAP_PX;
const FOOTER_HEIGHT = CHROME_GAP_PX + NAV_TILE_PX + CHROME_GAP_PX;
const NAV_ICON_SIZE = 22;

const glyphProps = (selected: boolean) => ({
  size: NAV_ICON_SIZE,
  stroke: selected ? 1.5 : 1.75,
  /** Same glyph — only outline vs filled, never a different icon. */
  fill: selected ? ('currentColor' as const) : ('none' as const),
  'aria-hidden': true as const,
});

interface SideNavItemProps {
  view: AppView;
  label: string;
  href: string;
  selected: boolean;
  collapsed: boolean;
  Icon: TablerIcon;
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
    <Tooltip label={label} disabled={!collapsed} position="right" radius="md">
      <NavLink
        href={href}
        label={label}
        leftSection={<Icon {...glyphProps(selected)} />}
        active={selected}
        onClick={handleClick}
        aria-label={label}
        variant="subtle"
        color="navy"
        className={classes.navItem}
        data-collapsed={collapsed ? 'true' : undefined}
      />
    </Tooltip>
  );
};

interface BottomNavItemProps {
  view: AppView;
  label: string;
  selected: boolean;
  Icon: TablerIcon;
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
      <Icon {...glyphProps(selected)} />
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
  const navbarClass = collapsed ? `${classes.navbar} ${classes.navbarCollapsed}` : classes.navbar;

  return (
    <AppShell
      className={classes.shell}
      classNames={{
        root: classes.shellRoot,
        navbar: navbarClass,
        main: classes.main,
        footer: classes.footer,
      }}
      padding={0}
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
        <AppShell.Navbar withBorder={false} aria-label={t('appNav.label')}>
          <Stack className={classes.navStack} justify="space-between" gap="sm">
            <Stack className={classes.navList} gap={4}>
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
            <Tooltip label={collapseLabel} position="right" radius="md">
              <ActionIcon
                type="button"
                variant="subtle"
                color="navy"
                size="lg"
                aria-label={collapseLabel}
                onClick={handleCollapseToggle}
                className={classes.collapseToggle}
              >
                <CollapseIcon size={NAV_ICON_SIZE} stroke={1.75} />
              </ActionIcon>
            </Tooltip>
          </Stack>
        </AppShell.Navbar>
      ) : null}

      <AppShell.Main>
        <div className={classes.stage} data-bga-stage="">
          {children}
        </div>
      </AppShell.Main>

      {isDesktop ? null : (
        <AppShell.Footer withBorder={false}>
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
