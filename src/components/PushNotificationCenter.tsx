import { FormEvent, useState } from 'react';
import { BellRing, CheckCircle2, Loader2, Send, Smartphone, Users } from 'lucide-react';
import { PushNotificationItem, Technician, Ticket } from '../types/service';
import { formatThaiDateTime } from '../lib/serviceRepository';

interface PushNotificationCenterProps {
  tickets: Ticket[];
  technicians: Technician[];
  notifications: PushNotificationItem[];
  onDispatchNotification: (input: {
    ticket_id: string | null;
    channel: 'line_customer' | 'tech_app';
    recipient_name: string;
    recipient_id: string;
    message: string;
    scheduled_for: string;
  }) => Promise<{ delivered: boolean; mode: 'live' | 'sandbox' }>;
}

export function PushNotificationCenter({
  tickets,
  technicians,
  notifications,
  onDispatchNotification,
}: PushNotificationCenterProps) {
  const [selectedTicketId, setSelectedTicketId] = useState<string>(tickets[0]?.id ?? '');
  const [channel, setChannel] = useState<'line_customer' | 'tech_app'>('tech_app');
  const [customMessage, setCustomMessage] = useState(
    'แจ้งเตือนนัดหมายเข้าหน้างานล่วงหน้า 30 นาที กรุณาตรวจสอบเส้นทาง GPS และเตรียมอุปกรณ์ให้พร้อม'
  );
  const [scheduledFor, setScheduledFor] = useState(() => {
    const d = new Date(Date.now() + 30 * 60 * 1000);
    const pad = (n: number) => String(n).padStart(2, '0');
    return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(
      d.getHours()
    )}:${pad(d.getMinutes())}`;
  });
  const [isSending, setIsSending] = useState(false);
  const [lastResult, setLastResult] = useState<string | null>(null);

  const selectedTicket = tickets.find((t) => t.id === selectedTicketId) ?? tickets[0] ?? null;
  const assignedTech = selectedTicket?.technician_id
    ? technicians.find((tech) => tech.id === selectedTicket.technician_id) ?? technicians[0]
    : technicians[0];

  const handleSend = async (e: FormEvent) => {
    e.preventDefault();
    if (!customMessage.trim()) return;

    setIsSending(true);
    setLastResult(null);
    try {
      const recipientName =
        channel === 'tech_app'
          ? assignedTech
            ? `ช่าง ${assignedTech.full_name} (${assignedTech.code})`
            : 'ทีมช่างภาคสนาม'
          : selectedTicket?.customer_name ?? 'ลูกค้าผู้แจ้งซ่อม';

      const recipientId =
        channel === 'tech_app'
          ? assignedTech?.line_user_id ?? 'TECH_APP_BROADCAST'
          : selectedTicket?.customer_line_id ?? 'U_CUSTOMER_LINE';

      const prefix = selectedTicket ? `[${selectedTicket.ticket_no}] ` : '';
      const res = await onDispatchNotification({
        ticket_id: selectedTicket?.id ?? null,
        channel,
        recipient_name: recipientName,
        recipient_id: recipientId,
        message: `${prefix}${customMessage.trim()}`,
        scheduled_for: new Date(scheduledFor).toISOString(),
      });

      setLastResult(
        `ส่งแจ้งเตือนไปยัง ${recipientName} สำเร็จ (${
          res.mode === 'live' ? 'LINE API จริง' : 'บันทึกคิวและแจ้งเตือนในระบบ'
        })`
      );
    } finally {
      setIsSending(false);
    }
  };

  return (
    <div className="grid grid-cols-1 xl:grid-cols-12 gap-6 items-start">
      {/* Left: Dispatch Form */}
      <div className="xl:col-span-5 bg-white border border-slate-200 rounded-xl overflow-hidden">
        <div className="px-5 py-4 border-b border-slate-200 bg-slate-50 flex items-center gap-2.5">
          <BellRing className="w-5 h-5 text-sky-700" />
          <div>
            <h2 className="text-sm font-semibold text-slate-900">
              ส่ง Push Notification แจ้งเตือนเวลานัดหมาย
            </h2>
            <p className="text-xs text-slate-500">
              รองรับทั้งการเตือนเข้าแอปช่างภาคสนาม และแจ้งเตือนผ่าน LINE ลูกค้า
            </p>
          </div>
        </div>

        <form onSubmit={handleSend} className="p-5 space-y-4">
          {lastResult && (
            <div className="p-3 rounded-lg bg-emerald-50 border border-emerald-200 text-xs text-emerald-800 flex items-start gap-2">
              <CheckCircle2 className="w-4 h-4 shrink-0 mt-0.5" />
              <span>{lastResult}</span>
            </div>
          )}

          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1.5">
              ช่องทางการแจ้งเตือน
            </label>
            <div className="grid grid-cols-2 gap-2">
              <button
                type="button"
                onClick={() => setChannel('tech_app')}
                className={`flex items-center justify-center gap-1.5 px-3 py-2.5 text-xs font-medium rounded-lg border transition-colors cursor-pointer ${
                  channel === 'tech_app'
                    ? 'bg-slate-900 text-white border-slate-900'
                    : 'bg-white text-slate-700 border-slate-200 hover:bg-slate-50'
                }`}
              >
                <Smartphone className="w-3.5 h-3.5" />
                <span>แจ้งเตือนแอปช่าง</span>
              </button>
              <button
                type="button"
                onClick={() => setChannel('line_customer')}
                className={`flex items-center justify-center gap-1.5 px-3 py-2.5 text-xs font-medium rounded-lg border transition-colors cursor-pointer ${
                  channel === 'line_customer'
                    ? 'bg-emerald-700 text-white border-emerald-700'
                    : 'bg-white text-slate-700 border-slate-200 hover:bg-slate-50'
                }`}
              >
                <Users className="w-3.5 h-3.5" />
                <span>ส่ง LINE ลูกค้า</span>
              </button>
            </div>
          </div>

          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1.5">
              อ้างอิงใบงานนัดหมาย
            </label>
            <select
              value={selectedTicketId}
              onChange={(e) => setSelectedTicketId(e.target.value)}
              className="w-full px-3 py-2 text-xs bg-white border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-sky-500/30"
            >
              {tickets.map((tk) => (
                <option key={tk.id} value={tk.id}>
                  {tk.ticket_no} · {tk.title} ({tk.customer_name})
                </option>
              ))}
            </select>
          </div>

          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1.5">
              ตั้งเวลาแจ้งเตือน
            </label>
            <input
              type="datetime-local"
              value={scheduledFor}
              onChange={(e) => setScheduledFor(e.target.value)}
              className="w-full px-3 py-2 text-xs bg-white border border-slate-300 rounded-lg font-mono-tabular focus:outline-none focus:ring-2 focus:ring-sky-500/30"
            />
          </div>

          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1.5">
              ข้อความแจ้งเตือน
            </label>
            <textarea
              rows={3}
              value={customMessage}
              onChange={(e) => setCustomMessage(e.target.value)}
              className="w-full px-3 py-2 text-xs bg-white border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-sky-500/30"
            />
          </div>

          <button
            type="submit"
            disabled={isSending}
            className="w-full inline-flex items-center justify-center gap-2 px-4 py-2.5 text-xs font-medium text-white bg-slate-900 hover:bg-slate-800 rounded-lg transition-colors disabled:opacity-50 cursor-pointer"
          >
            {isSending ? <Loader2 className="w-4 h-4 animate-spin" /> : <Send className="w-4 h-4" />}
            <span>ส่ง Push Notification ทันที</span>
          </button>
        </form>
      </div>

      {/* Right: Notification Dispatch History */}
      <div className="xl:col-span-7 bg-white border border-slate-200 rounded-xl overflow-hidden">
        <div className="px-5 py-4 border-b border-slate-200 flex items-center justify-between">
          <div>
            <h3 className="text-sm font-semibold text-slate-900">
              คิวและประวัติการส่งแจ้งเตือนนัดหมาย
            </h3>
            <p className="text-xs text-slate-500">
              บันทึกข้อมูลลงตาราง push_notifications เพื่อติดตามสถานะการส่ง
            </p>
          </div>
          <span className="text-xs text-slate-500 font-mono-tabular">
            {notifications.length} รายการ
          </span>
        </div>

        <div className="divide-y divide-slate-100 max-h-[540px] overflow-y-auto">
          {notifications.length === 0 ? (
            <div className="p-8 text-center text-xs text-slate-500">
              ยังไม่มีรายการแจ้งเตือนนัดหมาย
            </div>
          ) : (
            notifications.map((item) => (
              <div key={item.id} className="p-4 flex flex-col sm:flex-row sm:items-start justify-between gap-3">
                <div className="space-y-1">
                  <div className="flex items-center gap-2 text-xs">
                    <span
                      className={`font-semibold ${
                        item.channel === 'line_customer' ? 'text-emerald-700' : 'text-sky-700'
                      }`}
                    >
                      {item.channel === 'line_customer' ? 'LINE ลูกค้า' : 'แอปช่างภาคสนาม'}
                    </span>
                    <span className="text-slate-300">·</span>
                    <span className="font-medium text-slate-900">{item.recipient_name}</span>
                  </div>
                  <p className="text-xs text-slate-700 leading-relaxed">{item.message}</p>
                  <div className="text-[11px] text-slate-400 font-mono-tabular">
                    เวลานัดส่ง: {formatThaiDateTime(item.scheduled_for)} · UID: {item.recipient_id || '-'}
                  </div>
                </div>

                <div className="shrink-0 text-right">
                  <span
                    className={`text-xs font-medium ${
                      item.status === 'sent'
                        ? 'text-emerald-700'
                        : item.status === 'pending'
                        ? 'text-amber-700'
                        : 'text-rose-700'
                    }`}
                  >
                    {item.status === 'sent'
                      ? 'ส่งแล้ว'
                      : item.status === 'pending'
                      ? 'รอถึงเวลานัด'
                      : 'ส่งไม่สำเร็จ'}
                  </span>
                </div>
              </div>
            ))
          )}
        </div>
      </div>
    </div>
  );
}
