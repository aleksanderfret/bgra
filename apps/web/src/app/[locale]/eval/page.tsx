import { EvalPageGate } from '@bga/pages/eval';
import { notFound } from 'next/navigation';
import { isLocale } from '@/i18n/settings';

const EvalRoute = async ({ params }: PageProps<'/[locale]/eval'>) => {
  const { locale } = await params;

  if (!isLocale(locale)) {
    notFound();
  }

  return <EvalPageGate />;
};

export default EvalRoute;
