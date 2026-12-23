import { redirect } from 'next/navigation';

export default function AdminBannersRedirectPage() {
  redirect('/news?tab=banners');
}
