'use client';
import { monthLabel, vnd } from '@/lib/hati-finance.mjs';
import { Tiles } from './parts';
import RevenueCharts from './RevenueCharts';
import type { FinanceOverview } from './page';
import s from './finance.module.css';

export default function Overview({ data }: { data: FinanceOverview }) {
  const a = data.approved;
  return <>
    <section className={s.hero}>
      <small>Doanh thu hoa hồng đã duyệt · {monthLabel(data.month)}</small>
      <strong>{vnd(a.gross)}</strong>
      <p>{data.counts.approved} giao dịch đã duyệt · {data.counts.submitted} chờ duyệt · {data.counts.cancelled} đã hủy/từ chối</p>
    </section>

    <RevenueCharts />

    <h2 className={s.section}>Tổng quan hệ thống</h2>
    <Tiles items={[
      { label: 'Phòng đang trống (đã duyệt)', value: data.rooms.available },
      { label: 'Phòng chờ duyệt', value: data.rooms.pending_approval },
      { label: 'Phòng đã cho thuê', value: data.rooms.rented },
      { label: 'Cộng tác viên hoạt động', value: data.actors.ctv_active },
      { label: 'Saler hoạt động', value: data.actors.saler_active },
    ]} />

    <h2 className={s.section}>Doanh thu &amp; Tiền cọc tháng</h2>
    <Tiles items={[
      { label: 'Tổng HH chủ nhà (đã duyệt)', value: vnd(a.gross) },
      { label: 'Hỗ trợ khách', value: vnd(a.support) },
      { label: 'Doanh thu thuần (căn cứ tính lương)', value: vnd(a.net) },
      { label: 'Tiền khách đặt cọc (Saler giữ)', value: vnd(a.deposit) },
    ]} />
  </>;
}
