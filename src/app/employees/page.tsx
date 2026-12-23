import { redirect } from 'next/navigation';

// Compatibility route: the Premium page retains its existing authorization.
export default async function LegacyRoute({ searchParams }: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const params = new URLSearchParams();
  for (const [key, value] of Object.entries(await searchParams)) {
    if (Array.isArray(value)) value.forEach(item => params.append(key, item));
    else if (value !== undefined) params.append(key, value);
  }
  const query = params.toString();
  redirect(query ? `/employees/premium?${query}` : '/employees/premium');
}
