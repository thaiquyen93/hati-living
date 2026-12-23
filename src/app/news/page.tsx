import {Suspense} from 'react';
import {NewsPage} from '@/components/livo-news/News';
export default function Page(){return <Suspense fallback={<p>Đang tải bản tin…</p>}><NewsPage/></Suspense>;}
