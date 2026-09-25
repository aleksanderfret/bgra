import { SetupPage } from '@bga/pages/setup';
import { notFound } from 'next/navigation';
import { isLocale } from '@/i18n/settings';

const InitRoute = async ({ params }: PageProps<'/[locale]/init'>) => {
  const { locale } = await params;

  if (!isLocale(locale)) {
    notFound();
  }

  return <SetupPage />;
};

export default InitRoute;
