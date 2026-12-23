import Link from 'next/link';
import { CalendarPlus } from 'lucide-react';
import styles from './report-visit.module.css';

export function ReportVisitLink({ roomId }: { roomId: string }) {
  return (
    <Link className={styles.visit} href={`/visits?room=${encodeURIComponent(roomId)}`} prefetch={false}>
      <CalendarPlus size={20} aria-hidden="true" />
      BÁO DẪN KHÁCH
    </Link>
  );
}
