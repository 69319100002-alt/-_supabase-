import { useMemo, useState } from 'react';
import {
  ArrowUpRight,
  CalendarClock,
  CheckCircle2,
  ClipboardList,
  Loader2,
  MapPin,
  Plus,
  Search,
  Wrench,
} from 'lucide-react';
import {
  BUSINESS_UNIT_LABELS,
  BusinessFilter,
  PRIORITY_LABELS,
  Technician,
  Ticket,
  TicketStatusCode,
  TicketStatusItem,
} from '../types/service';
import { formatThaiDateTime } from '../lib/serviceRepository';
import { SafeImage } from './SafeImage';

interface OverviewDashboardProps {
  tickets: Ticket[];
  technicians: Technician[];
  statuses: TicketStatusItem[];
  businessFilter: BusinessFilter;
  onChangeBusinessFilter: (filter: BusinessFilter) => void;
  isLoading: boolean;
  updatingTicketId: string | null;
  onSelectTicket: (ticket: Ticket) => void;
  onUpdateStatus: (ticketId: string, newStatus: TicketStatusCode) => Promise<void>;
  onNavigateTab: (tab: 'overview' | 'field_map' | 'line_liff' | 'notifications' | 'database') => void;
  onFocusTicketOnMap: (ticketId: string) => void;
}

export function OverviewDashboard({
  tickets,
  technicians,
  statuses,
  businessFilter,
  onChangeBusinessFilter,
  isLoading,
  updatingTicketId,
  onSelectTicket,
  onUpdateStatus,
  onNavigateTab,
  onFocusTicketOnMap,
}: OverviewDashboardProps) {
  const [searchQuery, setSearchQuery] = useState('');
  const [statusFilter, setStatusFilter] = useState<'all' | TicketStatusCode>('all');

  const filteredTickets = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return tickets.filter((tk) => {
      if (businessFilter !== 'all' && tk.business_unit !== businessFilter) return false;
      if (statusFilter !== 'all' && tk.status_code !== statusFilter) return false;
      if (!q) return true;
      return (
        tk.ticket_no.toLowerCase().includes(q) ||
        tk.title.toLowerCase().includes(q) ||
        tk.customer_name.toLowerCase().includes(q) ||
        tk.location_address.toLowerCase().includes(q)
      );
    });
  }, [tickets, businessFilter, statusFilter, searchQuery]);

  const businessScopedTickets = useMemo(() => {
    if (businessFilter === 'all') return tickets;
    return tickets.filter((tk) => tk.business_unit === businessFilter);
  }, [tickets, businessFilter]);

  const kpis = useMemo(() => {
    const total = businessScopedTickets.length;
    const pending = businessScopedTickets.filter(
      (t) => t.status_code === 'new' || t.status_code === 'assigned'
    ).length;
    const activeField = businessScopedTickets.filter(
      (t) => t.status_code === 'en_route' || t.status_code === 'in_progress'
    ).length;
    const completed = businessScopedTickets.filter((t) => t.status_code === 'completed').length;
    return { total, pending, activeField, completed };
  }, [businessScopedTickets]);

  const statusMap = useMemo(() => {
    const map = new Map<string, TicketStatusItem>();
    statuses.forEach((s) => map.set(s.code, s));
    return map;
  }, [statuses]);

  const techMap = useMemo(() => {
    const map = new Map<string, Technician>();
    technicians.forEach((t) => map.set(t.id, t));
    return map;
  }, [technicians]);

  return (
    <div className="space-y-6">
      {/* Business Unit Filter Bar */}
      <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-4 bg-white border border-slate-200 rounded-xl p-4">
        <div>
          <h2 className="text-base font-semibold text-slate-900">
            ภาพรวมศูนย์ปฏิบัติการแจ้งซ่อมและช่างภาคสนาม
          </h2>
          <p className="text-xs text-slate-500 mt-0.5">
            รองรับงานนิติบุคคลอาคารชุด ศูนย์บริการเครื่องใช้ไฟฟ้า และซ่อมบำรุงโรงงานอุตสาหกรรม
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-1.5 bg-slate-100 p-1 rounded-lg">
          {(
            [
              { id: 'all', label: 'ทุกกลุ่มธุรกิจ' },
              { id: 'condo', label: 'นิติบุคคลอาคารชุด' },
              { id: 'appliance', label: 'ศูนย์เครื่องใช้ไฟฟ้า' },
              { id: 'factory', label: 'ซ่อมบำรุงโรงงาน' },
            ] as const
          ).map((item) => (
            <button
              key={item.id}
              type="button"
              onClick={() => onChangeBusinessFilter(item.id)}
              className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                businessFilter === item.id
                  ? 'bg-white text-slate-900 shadow-sm'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              {item.label}
            </button>
          ))}
        </div>
      </div>

      {/* 4-Column KPI Grid */}
      <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
        <div className="bg-white border border-slate-200 rounded-xl p-5">
          <div className="flex items-center justify-between text-slate-500 text-xs font-medium">
            <span>ใบงานทั้งหมด</span>
            <ClipboardList className="w-4 h-4 text-slate-400" />
          </div>
          <div className="mt-2 flex items-baseline justify-between">
            <span className="text-3xl font-semibold text-slate-900 tabular-nums">{kpis.total}</span>
            <span className="text-xs text-slate-500">รายการในระบบ</span>
          </div>
        </div>

        <div className="bg-white border border-slate-200 rounded-xl p-5">
          <div className="flex items-center justify-between text-slate-500 text-xs font-medium">
            <span>รอรับงาน / นัดหมาย</span>
            <CalendarClock className="w-4 h-4 text-amber-600" />
          </div>
          <div className="mt-2 flex items-baseline justify-between">
            <span className="text-3xl font-semibold text-amber-700 tabular-nums">{kpis.pending}</span>
            <span className="text-xs text-slate-500">รอดำเนินการ</span>
          </div>
        </div>

        <div className="bg-white border border-slate-200 rounded-xl p-5">
          <div className="flex items-center justify-between text-slate-500 text-xs font-medium">
            <span>ช่างภาคสนามปฏิบัติงาน</span>
            <Wrench className="w-4 h-4 text-sky-600" />
          </div>
          <div className="mt-2 flex items-baseline justify-between">
            <span className="text-3xl font-semibold text-sky-700 tabular-nums">{kpis.activeField}</span>
            <span className="text-xs text-slate-500">เดินทาง / กำลังซ่อม</span>
          </div>
        </div>

        <div className="bg-white border border-slate-200 rounded-xl p-5">
          <div className="flex items-center justify-between text-slate-500 text-xs font-medium">
            <span>ปิดงานสำเร็จ</span>
            <CheckCircle2 className="w-4 h-4 text-emerald-600" />
          </div>
          <div className="mt-2 flex items-baseline justify-between">
            <span className="text-3xl font-semibold text-emerald-700 tabular-nums">{kpis.completed}</span>
            <span className="text-xs text-slate-500">แจ้งเตือน LINE แล้ว</span>
          </div>
        </div>
      </div>

      {/* Main Content Split: Ticket Queue Table + Technician Availability */}
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-6 items-start">
        {/* Ticket Queue Table */}
        <div className="xl:col-span-8 bg-white border border-slate-200 rounded-xl overflow-hidden">
          <div className="p-4 border-b border-slate-200 flex flex-col md:flex-row md:items-center justify-between gap-3">
            <div className="flex items-center gap-3">
              <h3 className="text-sm font-semibold text-slate-900">รายการแจ้งซ่อมล่าสุด</h3>
              <span className="text-xs text-slate-500 tabular-nums">
                แสดง {filteredTickets.length} รายการ
              </span>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <div className="relative">
                <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder="ค้นหาเลขที่งาน / ลูกค้า / สถานที่..."
                  className="pl-8 pr-3 py-1.5 text-xs bg-slate-50 border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-sky-500/30 focus:border-sky-500 w-56"
                />
              </div>

              <select
                value={statusFilter}
                onChange={(e) => setStatusFilter(e.target.value as 'all' | TicketStatusCode)}
                aria-label="กรองตามสถานะ"
                className="px-2.5 py-1.5 text-xs bg-slate-50 border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-sky-500/30"
              >
                <option value="all">ทุกสถานะ</option>
                {statuses.map((st) => (
                  <option key={st.code} value={st.code}>
                    {st.label_th}
                  </option>
                ))}
              </select>

              <button
                type="button"
                onClick={() => onNavigateTab('line_liff')}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-white bg-slate-900 hover:bg-slate-800 rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer"
              >
                <Plus className="w-3.5 h-3.5" />
                <span>เปิดใบงานใหม่</span>
              </button>
            </div>
          </div>

          {isLoading ? (
            <div className="p-8 space-y-3">
              {[1, 2, 3, 4].map((row) => (
                <div key={row} className="h-12 bg-slate-100 rounded-lg animate-pulse" />
              ))}
            </div>
          ) : filteredTickets.length === 0 ? (
            <div className="py-12 px-6 text-center">
              <p className="text-sm font-medium text-slate-700">ไม่พบใบงานที่ตรงกับเงื่อนไขการค้นหา</p>
              <p className="text-xs text-slate-500 mt-1">
                ลองเปลี่ยนตัวกรองกลุ่มธุรกิจ หรือแจ้งซ่อมใบงานใหม่ผ่านหน้าจอ LINE LIFF
              </p>
              <button
                type="button"
                onClick={() => {
                  setSearchQuery('');
                  setStatusFilter('all');
                  onChangeBusinessFilter('all');
                }}
                className="mt-4 px-4 py-2 text-xs font-medium text-slate-700 bg-slate-100 hover:bg-slate-200 rounded-lg transition-colors cursor-pointer"
              >
                ล้างตัวกรองทั้งหมด
              </button>
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="border-b border-slate-200 bg-slate-50/70 text-[11px] font-medium text-slate-500">
                    <th className="py-2.5 px-4 whitespace-nowrap">เลขที่ / ช่องทาง</th>
                    <th className="py-2.5 px-4">รายละเอียดอาการและลูกค้า</th>
                    <th className="py-2.5 px-4 whitespace-nowrap">ช่างผู้รับผิดชอบ</th>
                    <th className="py-2.5 px-4 whitespace-nowrap">สถานะ</th>
                    <th className="py-2.5 px-4 text-right whitespace-nowrap">จัดการ</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 text-xs">
                  {filteredTickets.map((tk) => {
                    const st = statusMap.get(tk.status_code);
                    const tech = tk.technician_id ? techMap.get(tk.technician_id) : null;
                    const pri = PRIORITY_LABELS[tk.priority];
                    const isUpdating = updatingTicketId === tk.id;

                    return (
                      <tr
                        key={tk.id}
                        className="hover:bg-slate-50/80 transition-colors group"
                      >
                        <td className="py-3 px-4 align-top whitespace-nowrap">
                          <button
                            type="button"
                            onClick={() => onSelectTicket(tk)}
                            className="font-mono-tabular font-semibold text-sky-700 hover:underline text-left cursor-pointer"
                          >
                            {tk.ticket_no}
                          </button>
                          <div className="text-[11px] text-slate-500 mt-0.5">
                            {tk.source === 'line_liff' ? 'LINE LIFF' : 'Web Portal'} · {BUSINESS_UNIT_LABELS[tk.business_unit].short}
                          </div>
                        </td>

                        <td className="py-3 px-4 align-top max-w-xs">
                          <button
                            type="button"
                            onClick={() => onSelectTicket(tk)}
                            className="font-medium text-slate-900 hover:text-sky-700 text-left line-clamp-1 cursor-pointer"
                          >
                            {tk.title}
                          </button>
                          <div className="text-[11px] text-slate-500 mt-0.5 line-clamp-1">
                            {tk.customer_name} · {tk.location_address}
                          </div>
                          <div className="text-[11px] text-slate-400 mt-0.5 tabular-nums">
                            นัดหมาย: {formatThaiDateTime(tk.appointment_at)} ·{' '}
                            <span style={{ color: pri.color }} className="font-medium">
                              ความเร่งด่วน: {pri.th}
                            </span>
                          </div>
                        </td>

                        <td className="py-3 px-4 align-top whitespace-nowrap">
                          {tech ? (
                            <div className="flex items-center gap-2">
                              <SafeImage
                                src={tech.avatar_url}
                                alt={tech.full_name}
                                className="w-7 h-7 rounded-full object-cover border border-slate-200"
                                fallbackLabel="ไม่มีรูป"
                                compact
                              />
                              <div>
                                <div className="font-medium text-slate-800">{tech.full_name}</div>
                                <div className="text-[11px] text-slate-500 font-mono-tabular">{tech.code}</div>
                              </div>
                            </div>
                          ) : (
                            <span className="text-slate-400">ยังไม่มอบหมายช่าง</span>
                          )}
                        </td>

                        <td className="py-3 px-4 align-top whitespace-nowrap">
                          <div className="flex items-center gap-1.5">
                            <select
                              value={tk.status_code}
                              disabled={isUpdating}
                              onChange={(e) =>
                                onUpdateStatus(tk.id, e.target.value as TicketStatusCode)
                              }
                              aria-label={`อัปเดตสถานะ ${tk.ticket_no}`}
                              style={{ color: st?.color_hex ?? '#334155' }}
                              className="px-2 py-1 text-xs font-medium bg-slate-50 border border-slate-200 rounded-md focus:outline-none focus:ring-2 focus:ring-sky-500/30 disabled:opacity-50"
                            >
                              {statuses.map((opt) => (
                                <option key={opt.code} value={opt.code} className="text-slate-900">
                                  {opt.label_th}
                                </option>
                              ))}
                            </select>
                            {isUpdating && <Loader2 className="w-3.5 h-3.5 animate-spin text-sky-600" />}
                          </div>
                        </td>

                        <td className="py-3 px-4 align-top text-right whitespace-nowrap">
                          <div className="inline-flex items-center gap-1.5">
                            <button
                              type="button"
                              onClick={() => onFocusTicketOnMap(tk.id)}
                              title="ดูพิกัด GPS บนแผนที่"
                              className="p-1.5 text-slate-500 hover:text-sky-700 hover:bg-sky-50 rounded-md transition-colors cursor-pointer"
                            >
                              <MapPin className="w-4 h-4" />
                            </button>
                            <button
                              type="button"
                              onClick={() => onSelectTicket(tk)}
                              title="ดูรายละเอียด"
                              className="p-1.5 text-slate-500 hover:text-slate-900 hover:bg-slate-100 rounded-md transition-colors cursor-pointer"
                            >
                              <ArrowUpRight className="w-4 h-4" />
                            </button>
                          </div>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </div>

        {/* Right Column: Field Technician Roster & Status Breakdown */}
        <div className="xl:col-span-4 space-y-6">
          {/* Status Breakdown */}
          <div className="bg-white border border-slate-200 rounded-xl p-5">
            <h3 className="text-sm font-semibold text-slate-900">สัดส่วนงานตามสถานะ</h3>
            <p className="text-xs text-slate-500 mt-0.5">
              ทุกการเปลี่ยนสถานะจะส่งข้อความอัปเดตไปยัง LINE ลูกค้าอัตโนมัติ
            </p>
            <div className="mt-4 space-y-3">
              {statuses.map((st) => {
                const count = businessScopedTickets.filter((t) => t.status_code === st.code).length;
                const pct =
                  businessScopedTickets.length > 0
                    ? Math.round((count / businessScopedTickets.length) * 100)
                    : 0;
                return (
                  <div key={st.code}>
                    <div className="flex items-center justify-between text-xs mb-1">
                      <span className="font-medium text-slate-700">{st.label_th}</span>
                      <span className="font-mono-tabular text-slate-600">
                        {count} งาน ({pct}%)
                      </span>
                    </div>
                    <div className="w-full h-2 bg-slate-100 rounded-full overflow-hidden">
                      <div
                        className="h-full rounded-full transition-all duration-300"
                        style={{ width: `${pct}%`, backgroundColor: st.color_hex }}
                      />
                    </div>
                  </div>
                );
              })}
            </div>
          </div>

          {/* Technician Roster */}
          <div className="bg-white border border-slate-200 rounded-xl p-5">
            <div className="flex items-center justify-between mb-4">
              <div>
                <h3 className="text-sm font-semibold text-slate-900">ทีมช่างภาคสนาม</h3>
                <p className="text-xs text-slate-500 mt-0.5">สถานะพร้อมรับงานและพิกัดล่าสุด</p>
              </div>
              <button
                type="button"
                onClick={() => onNavigateTab('field_map')}
                className="text-xs font-medium text-sky-700 hover:underline whitespace-nowrap cursor-pointer"
              >
                เปิดแผนที่ GPS
              </button>
            </div>

            <div className="divide-y divide-slate-100">
              {technicians.map((tech) => {
                const activeCount = tickets.filter(
                  (t) => t.technician_id === tech.id && t.status_code !== 'completed'
                ).length;

                return (
                  <div key={tech.id} className="py-3 first:pt-0 last:pb-0 flex items-center gap-3">
                    <SafeImage
                      src={tech.avatar_url}
                      alt={tech.full_name}
                      className="w-11 h-11 rounded-full object-cover border border-slate-200 shrink-0"
                      fallbackLabel="ไม่มีภาพ"
                      compact
                    />
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center justify-between gap-2">
                        <p className="text-xs font-semibold text-slate-900 truncate">
                          {tech.full_name}
                        </p>
                        <span
                          className={`text-[11px] font-medium shrink-0 ${
                            tech.is_available ? 'text-emerald-700' : 'text-amber-700'
                          }`}
                        >
                          {tech.is_available ? 'พร้อมรับงาน' : 'ติดภารกิจหน้างาน'}
                        </span>
                      </div>
                      <p className="text-[11px] text-slate-500 truncate mt-0.5">
                        {tech.specialty}
                      </p>
                      <p className="text-[11px] text-slate-400 font-mono-tabular mt-0.5">
                        {tech.code} · {activeCount} งานค้าง · {tech.current_lat.toFixed(3)}, {tech.current_lng.toFixed(3)}
                      </p>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
