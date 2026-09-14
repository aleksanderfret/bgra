import '@mantine/core/styles.css';
import '@mantine/notifications/styles.css';

import { AssistantReadyGate } from '@bga/components/assistant-ready-gate';
import { DesktopGate } from '@bga/components/desktop-gate';
import { DesktopWindowInset } from '@bga/components/desktop-window-inset';
import { LibraryCatchUpBar } from '@bga/components/library-catch-up-bar';
import { mantineHtmlProps } from '@mantine/core';
import type { Metadata } from 'next';
import localFont from 'next/font/local';
import { notFound } from 'next/navigation';
import { MantineAppProvider } from '@/app/MantineAppProvider';
import { DEFAULT_COLOR_SCHEME, getMantineColorSchemeBootScript } from '@/app/theme';
import { I18nProvider } from '@/i18n/I18nProvider';
import { getTranslation } from '@/i18n/server';
import { isLocale, LOCALES } from '@/i18n/settings';

const plusJakarta = localFont({
  src: [
    { path: '../../fonts/PlusJakartaSans-Regular.woff2', weight: '400', style: 'normal' },
    { path: '../../fonts/PlusJakartaSans-Medium.woff2', weight: '500', style: 'normal' },
    { path: '../../fonts/PlusJakartaSans-SemiBold.woff2', weight: '600', style: 'normal' },
    { path: '../../fonts/PlusJakartaSans-Bold.woff2', weight: '700', style: 'normal' },
  ],
  variable: '--font-plus-jakarta',
  display: 'swap',
});

interface LocaleRouteParams {
  locale: string;
}

interface LocaleParams {
  params: Promise<LocaleRouteParams>;
}

export const generateStaticParams = (): LocaleRouteParams[] => {
  return LOCALES.map((locale) => ({ locale }));
};

export const generateMetadata = async ({ params }: LocaleParams): Promise<Metadata> => {
  const { locale } = await params;
  const t = getTranslation(isLocale(locale) ? locale : 'pl');

  return {
    title: t('metadata.title'),
    description: t('metadata.description'),
  };
};

export default async function RootLayout({ children, params }: LayoutProps<'/[locale]'>) {
  const { locale } = await params;

  // The proxy only routes known locales, but a direct hit must 404, not fall back.
  if (!isLocale(locale)) {
    notFound();
  }

  return (
    <html lang={locale} {...mantineHtmlProps} className={plusJakarta.variable}>
      <head>
        {/* Must run before first paint or a refresh flashes the wrong scheme. */}
        <script
          // biome-ignore lint/security/noDangerouslySetInnerHtml: pre-hydration color scheme boot (same as Mantine ColorSchemeScript)
          dangerouslySetInnerHTML={{
            __html: getMantineColorSchemeBootScript(DEFAULT_COLOR_SCHEME),
          }}
        />
      </head>
      <body>
        <I18nProvider locale={locale}>
          <MantineAppProvider>
            <DesktopGate locale={locale}>
              <DesktopWindowInset>
                <AssistantReadyGate>
                  {children}
                  <LibraryCatchUpBar />
                </AssistantReadyGate>
              </DesktopWindowInset>
            </DesktopGate>
          </MantineAppProvider>
        </I18nProvider>
      </body>
    </html>
  );
}
