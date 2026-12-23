'use client';
import { Suspense, useCallback, useEffect, useRef, useState, type PointerEvent as ReactPointerEvent } from 'react';
import Link from 'next/link';
import { useRouter, useSearchParams } from 'next/navigation';
import { apiFetch } from '@/lib/api-client';
import { DEAL_STATUS, financeError, todayVN, vnd } from '@/lib/hati-finance.mjs';
import { Badge, Notice, useFinance } from '../parts';
import s from '../finance.module.css';

type RoomOpt = { id: string; room_code: string; room_name: string; price: number };
type DepositDetail = {
  id: string; code: string; visit_id: string; visit_code?: string; status: string; deal_date: string; lease_months: number;
  room_code?: string; room_name: string; customer_name: string; customer_phone: string;
  rent: number; deposit: number; gross: number; support: number; net: number;
  payroll_eligible: boolean; admin_commission_override: number | null;
  customer_signature?: string | null; customer_signed_at?: string | null;
  review_note?: string; saler?: string; ctv?: string; created_by?: string;
};

function SignaturePad({ onChange }: { onChange: (dataUrl: string | null) => void }) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const drawing = useRef(false);
  const [signed, setSigned] = useState(false);

  const getPos = (e: ReactPointerEvent<HTMLCanvasElement>) => {
    const c = canvasRef.current!;
    const rect = c.getBoundingClientRect();
    const scaleX = c.width / rect.width;
    const scaleY = c.height / rect.height;
    return { x: (e.clientX - rect.left) * scaleX, y: (e.clientY - rect.top) * scaleY };
  };

  const start = (e: ReactPointerEvent<HTMLCanvasElement>) => {
    const ctx = canvasRef.current?.getContext('2d');
    if (!ctx) return;
    drawing.current = true;
    e.currentTarget.setPointerCapture(e.pointerId);
    const { x, y } = getPos(e);
    ctx.lineWidth = 2.4;
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    ctx.strokeStyle = '#0f172a';
    ctx.beginPath();
    ctx.moveTo(x, y);
  };

  const move = (e: ReactPointerEvent<HTMLCanvasElement>) => {
    if (!drawing.current) return;
    const ctx = canvasRef.current?.getContext('2d');
    if (!ctx) return;
    const { x, y } = getPos(e);
    ctx.lineTo(x, y);
    ctx.stroke();
    if (!signed) setSigned(true);
  };

  const end = () => {
    if (!drawing.current) return;
    drawing.current = false;
    const c = canvasRef.current;
    if (c) onChange(c.toDataURL('image/png'));
  };

  const clear = () => {
    const c = canvasRef.current;
    const ctx = c?.getContext('2d');
    if (c && ctx) ctx.clearRect(0, 0, c.width, c.height);
    setSigned(false);
    onChange(null);
  };

  return (
    <div style={{ marginTop: 14 }}>
      <div className={s.row} style={{ justifyContent: 'space-between', marginBottom: 6 }}>
        <label className={s.field} style={{ margin: 0 }}>
          <span>Chữ ký xác nhận của khách hàng</span>
        </label>
        <div className={s.row}>
          <span className={s.muted} style={{ color: signed ? '#166534' : undefined, fontWeight: signed ? 700 : 400 }}>
            {signed ? '✓ Đã ký' : 'Chưa ký'}
          </span>
          <button type="button" className={s.btn} onClick={clear} disabled={!signed}>Xóa chữ ký</button>
        </div>
      </div>
      <div style={{ border: '1.5px dashed #94a3b8', borderRadius: 12, background: '#fff', overflow: 'hidden', touchAction: 'none' }}>
        <canvas
          ref={canvasRef}
          width={640}
          height={200}
          onPointerDown={start}
          onPointerMove={move}
          onPointerUp={end}
          onPointerCancel={end}
          onPointerLeave={end}
          style={{ width: '100%', height: 180, display: 'block', cursor: 'crosshair', touchAction: 'none' }}
          aria-label="Vùng ký tên khách hàng"
        />
      </div>
      <small className={s.muted}>Khách hàng ký trực tiếp bằng tay (điện thoại/tablet) hoặc chuột máy tính.</small>
    </div>
  );
}

function DepositDetailView({ id }: { id: string }) {
  const { call } = useFinance();
  const [item, setItem] = useState<DepositDetail | null>(null);
  const [isAdmin, setIsAdmin] = useState(false);
  const [overrideInput, setOverrideInput] = useState('');
  const [note, setNote] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [success, setSuccess] = useState('');

  const load = useCallback(async () => {
    setError('');
    try {
      const [r, opts] = await Promise.all([
        call<DepositDetail>('detail', { id }),
        call<{ me: { role: string } }>('options').catch(() => null),
      ]);
      setItem(r);
      setIsAdmin(opts?.me?.role === 'admin');
      setOverrideInput(r.admin_commission_override != null ? String(r.admin_commission_override) : '');
    } catch (err) { setError(financeError(err)); }
  }, [call, id]);

  useEffect(() => { load(); }, [load]);

  async function act(op: 'approve' | 'reject' | 'cancel' | 'configure_deal', payload: Record<string, unknown> = {}) {
    setBusy(true); setError(''); setSuccess('');
    try {
      await call(op, { id, ...payload });
      setSuccess('Đã cập nhật trạng thái giao dịch.');
      await load();
    } catch (err) { setError(financeError(err)); }
    setBusy(false);
  }

  return <main className={s.shell}>
    <header className={s.header}>
      <div><p className={s.eyebrow}>HATI FINANCE</p><h1>Chi tiết giao dịch {item?.code ?? ''}</h1></div>
      <div className={s.row}>
        <Link className={s.btn} href="/finance?tab=deals">← Giao dịch</Link>
        <Link className={s.btn} href="/visits">Lịch dẫn</Link>
      </div>
    </header>
    <Notice error={error} success={success} />
    {item && <section className={s.card}>
      <div className={s.row} style={{ justifyContent: 'space-between', marginBottom: 12 }}>
        <strong>{item.room_code ? `${item.room_code} · ` : ''}{item.room_name}</strong>
        <Badge status={item.status} label={DEAL_STATUS[item.status as keyof typeof DEAL_STATUS] ?? item.status} />
      </div>
      <div className={s.grid2}>
        <p><b>Khách hàng:</b> {item.customer_name} ({item.customer_phone})</p>
        <p><b>Ngày chốt / Hạn thuê:</b> {item.deal_date} · {item.lease_months} tháng</p>
        <p><b>Giá thuê chốt:</b> {vnd(item.rent)}</p>
        <p><b>Tiền cọc Saler thu trực tiếp:</b> {vnd(item.deposit)}</p>
        <p><b>Hoa hồng chủ nhà:</b> {vnd(item.gross)} (Hỗ trợ: {vnd(item.support)}, Net: {vnd(item.net)})</p>
        <p><b>Saler / CTV:</b> {item.saler ?? '—'} / {item.ctv ?? '—'}</p>
        <p><b>Tính lương:</b> {item.payroll_eligible ? 'Có tính cuối tháng' : 'Không tính'}</p>
        <p><b>Override hoa hồng:</b> {item.admin_commission_override != null ? vnd(item.admin_commission_override) : 'Theo rule cấp bậc'}</p>
      </div>
      {item.customer_signature && (
        <div style={{ marginTop: 14, padding: 12, border: '1px solid #e2e8f0', borderRadius: 12, background: '#f8fafc' }}>
          <b style={{ display: 'block', marginBottom: 6 }}>Chữ ký xác nhận của khách hàng</b>
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img
            src={item.customer_signature}
            alt="Chữ ký khách hàng"
            style={{ maxWidth: 360, width: '100%', height: 'auto', background: '#fff', border: '1px solid #cbd5e1', borderRadius: 8 }}
          />
          {item.customer_signed_at && (
            <small className={s.muted} style={{ display: 'block', marginTop: 6 }}>
              Thời điểm ký: {new Date(item.customer_signed_at).toLocaleString('vi-VN', { timeZone: 'Asia/Ho_Chi_Minh' })}
            </small>
          )}
        </div>
      )}
      {item.review_note && <p className={s.muted}>Ghi chú duyệt: {item.review_note}</p>}
      {isAdmin && <>
        <hr style={{ margin: '14px 0', borderColor: '#e2e8f0' }} />
        <div className={s.grid2}>
          <label className={s.field}>Override hoa hồng (VND, bỏ trống = theo rule)
            <input type="number" min={0} value={overrideInput} onChange={e => setOverrideInput(e.target.value)} />
          </label>
          <label className={s.field}>Ghi chú duyệt / từ chối
            <input value={note} onChange={e => setNote(e.target.value)} placeholder="Tùy chọn…" />
          </label>
        </div>
        <div className={s.row} style={{ marginTop: 12 }}>
          <button type="button" className={s.btn} disabled={busy} onClick={() => act('configure_deal', {
            payroll_eligible: !item.payroll_eligible,
          })}>{item.payroll_eligible ? 'Tắt tính lương' : 'Bật tính lương'}</button>
          <button type="button" className={s.btn} disabled={busy} onClick={() => act('configure_deal', {
            admin_commission_override: overrideInput.trim() === '' ? null : Number(overrideInput),
          })}>Lưu override</button>
          {item.status === 'submitted' && <>
            <button type="button" className={s.primary} disabled={busy} onClick={() => act('approve', { reason: note })}>Duyệt đặt cọc</button>
            <button type="button" className={s.danger} disabled={busy} onClick={() => act('reject', { reason: note })}>Từ chối</button>
          </>}
          {item.status === 'approved' && <button type="button" className={s.danger} disabled={busy} onClick={() => act('cancel', { reason: note })}>Hủy cọc</button>}
        </div>
      </>}
    </section>}
  </main>;
}

function DepositForm() {
  const params = useSearchParams();
  const router = useRouter();
  const { call } = useFinance();
  const id = params.get('id') ?? '';
  const visitId = params.get('visit') ?? '';
  const [rooms, setRooms] = useState<RoomOpt[]>([]);
  const [roomId, setRoomId] = useState('');
  const [customerName, setCustomerName] = useState('');
  const [customerPhone, setCustomerPhone] = useState('');
  const [dealDate, setDealDate] = useState(() => todayVN());
  const [leaseMonths, setLeaseMonths] = useState('12');
  const [rentPrice, setRentPrice] = useState('');
  const [depositAmount, setDepositAmount] = useState('');
  const [gross, setGross] = useState('');
  const [support, setSupport] = useState('0');
  const [signature, setSignature] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [success, setSuccess] = useState('');

  useEffect(() => {
    if (id) return;
    apiFetch<RoomOpt[]>('/api/v1/rooms?status=available&approval=approved')
      .then(data => { if (Array.isArray(data)) setRooms(data); })
      .catch(() => {});
  }, [id]);

  if (id) return <DepositDetailView id={id} />;

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true); setError(''); setSuccess('');
    try {
      const r = await call<{ id: string; code: string }>('save', {
        visit_id: visitId || null,
        room_id: roomId || null,
        customer_name: customerName,
        customer_phone: customerPhone,
        deal_date: dealDate,
        lease_months: Number(leaseMonths),
        rent_price: Number(rentPrice),
        deposit_amount: Number(depositAmount || 0),
        landlord_commission_gross: Number(gross),
        customer_support_cost: Number(support || 0),
        customer_signature: signature,
      });
      setSuccess(`Đã khai báo đặt cọc ${r.code} thành công! Chờ Admin kiểm tra & duyệt.`);
      setTimeout(() => router.push('/visits'), 1200);
    } catch (err) { setError(financeError(err)); }
    setBusy(false);
  }

  return <main className={s.shell}>
    <header className={s.header}>
      <div><p className={s.eyebrow}>HATI FINANCE</p><h1>Khai báo chốt phòng &amp; Đặt cọc</h1></div>
      <Link className={s.btn} href="/visits">← Lịch dẫn</Link>
    </header>
    <p className={s.banner}>Khách chuyển tiền cọc trực tiếp cho Saler (không thanh toán qua web). Saler khai báo giao dịch và cho khách ký xác nhận ngay bên dưới.</p>
    <Notice error={error} success={success} />
    <form className={s.card} onSubmit={submit}>
      <div className={s.grid2}>
        {!visitId && <>
          <label className={s.field}>Phòng chốt<select required value={roomId} onChange={e => {
            setRoomId(e.target.value);
            const found = rooms.find(x => x.id === e.target.value);
            if (found && !rentPrice) setRentPrice(String(found.price));
          }}><option value="">Chọn phòng...</option>{rooms.map(r => <option key={r.id} value={r.id}>{r.room_code} · {r.room_name}</option>)}</select></label>
          <label className={s.field}>Tên khách hàng *<input required value={customerName} onChange={e => setCustomerName(e.target.value)} /></label>
          <label className={s.field}>SĐT khách hàng *<input required type="tel" value={customerPhone} onChange={e => setCustomerPhone(e.target.value)} /></label>
        </>}
        {visitId && <p className={s.muted}>Đang khai báo đặt cọc cho lịch dẫn <code>{visitId}</code>.</p>}
        <label className={s.field}>Ngày chốt cọc<input type="date" required value={dealDate} onChange={e => setDealDate(e.target.value)} /></label>
        <label className={s.field}>Thời hạn thuê (tháng)<input type="number" min={1} max={120} required value={leaseMonths} onChange={e => setLeaseMonths(e.target.value)} /></label>
        <label className={s.field}>Giá thuê chốt (VND)<input type="number" min={1} required value={rentPrice} onChange={e => setRentPrice(e.target.value)} /></label>
        <label className={s.field}>Tiền cọc đã nhận (VND)<input type="number" min={0} required value={depositAmount} onChange={e => setDepositAmount(e.target.value)} /></label>
        <label className={s.field}>Hoa hồng chủ nhà (VND)<input type="number" min={0} required value={gross} onChange={e => setGross(e.target.value)} /></label>
        <label className={s.field}>Hỗ trợ khách (VND)<input type="number" min={0} value={support} onChange={e => setSupport(e.target.value)} /></label>
      </div>
      <SignaturePad onChange={setSignature} />
      <div className={s.row} style={{ marginTop: 14 }}>
        <button type="submit" className={s.primary} disabled={busy}>{busy ? 'Đang gửi…' : 'Gửi khai báo đặt cọc'}</button>
      </div>
    </form>
  </main>;
}

export default function DepositPage() {
  return <Suspense fallback={<main className={s.shell}><p className={s.muted}>Đang tải…</p></main>}><DepositForm /></Suspense>;
}
