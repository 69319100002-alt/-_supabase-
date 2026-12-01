import { useState } from 'react';
import { Loader2, MapPin, Phone, Trash2, UserCheck, X } from 'lucide-react';
import {
  BUSINESS_UNIT_LABELS,
  PRIORITY_LABELS,
  Technician,
  Ticket,
  TicketStatusCode,
  TicketStatusItem,
} from '../types/service';
import { formatThaiDateTime } from '../lib/serviceRepository';
import { formatBytes } from '../lib/imageCompression';
import { SafeImage } from './SafeImage';

interface TicketDetailModalProps {
  ticket: Ticket | null;
  technicians: Technician[];
  statuses: TicketStatusItem[];
  onClose: () => void;
  onUpdateTicket: (
    ticketId: string,
    updates: { status_code?: TicketStatusCode; technician_id?: string | null }
  ) => Promise<void>;
  onDeleteTicket: (ticketId: string) => Promise<void>;
  onOpenOnMap: (ticketId: string) => void;
}

export function TicketDetailModal({
  ticket,
  technicians,
  statuses,
  onClose,
  onUpdateTicket,
  onDeleteTicket,
  onOpenOnMap,
}: TicketDetailModalProps) {
  const [isSaving, setIsSaving] = useState(false);
  const [isDeleting, setIsDeleting] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState(false);

  if (!ticket) return null;

  const priorityInfo = PRIORITY_LABELS[ticket.priority];

  const handleStatusChange = async (newStatus: TicketStatusCode) => {
    setIsSaving(true);
    try {
      await onUpdateTicket(ticket.id, { status_code: newStatus });
    } finally {
      setIsSaving(false);
    }
  };

  const handleTechnicianChange = async (techId: string) => {
    setIsSaving(true);
    try {
      await onUpdateTicket(ticket.id, {
        technician_id: techId || null,
        status_code: techId && ticket.status_code === 'new' ? 'assigned' : ticket.status_code,
      });
    } finally {
      setIsSaving(false);
    }
  };

  const handleDelete = async () => {
    setIsDeleting(true);
    try {
      await onDeleteTicket(ticket.id);
      onClose();
    } finally {
      setIsDeleting(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 backdrop-blur-xs p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="ticket-modal-title"
    >
      <div className="bg-white border border-slate-200 rounded-xl w-full max-w-2xl max-h-[90vh] overflow-y-auto shadow-xl">
        {/* Header */}
        <div className="px-6 py-4 border-b border-slate-200 flex items-start justify-between gap-4 sticky top-0 bg-white z-10">
          <div>
            <div className="text-xs text-slate-500 font-mono-tabular">
              {ticket.ticket_no} · {BUSINESS_UNIT_LABELS[ticket.business_unit].th} ·{' '}
              {ticket.source === 'line_liff' ? 'แจ้งผ่าน LINE LIFF' : 'แจ้งผ่านเว็บพอร์ทัล'}
            </div>
            <h3 id="ticket-modal-title" className="text-lg font-semibold text-slate-900 mt-1">
              {ticket.title}
            </h3>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="ปิดหน้าต่าง"
            className="p-1.5 text-slate-400 hover:text-slate-700 hover:bg-slate-100 rounded-lg transition-colors cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Body */}
        <div className="p-6 space-y-5">
          {/* Image Preview with Error Handling */}
          <div>
            <div className="flex items-center justify-between mb-2">
              <span className="text-xs font-medium text-slate-700">ภาพประกอบหน้างาน</span>
              {ticket.image_meta?.compressedBytes && (
                <span className="text-[11px] text-slate-500 font-mono-tabular">
                  บีบอัดแล้ว {formatBytes(ticket.image_meta.compressedBytes)}
                  {ticket.image_meta.savingsPercent
                    ? ` (ประหยัด ${ticket.image_meta.savingsPercent}%)`
                    : ''}
                </span>
              )}
            </div>
            <SafeImage
              src={ticket.image_url}
              alt={`ภาพอาการเสีย ${ticket.ticket_no}`}
              className="w-full h-56 object-cover rounded-lg border border-slate-200"
              fallbackLabel="ไม่สามารถโหลดรูปภาพได้ (ไม่มีภาพแนบหรือลิงก์ไม่พร้อมใช้งาน)"
            />
          </div>

          {/* Description */}
          <div className="bg-slate-50 border border-slate-200 rounded-lg p-4">
            <div className="text-xs font-medium text-slate-500 mb-1">รายละเอียดปัญหา</div>
            <p className="text-sm text-slate-800 leading-relaxed">{ticket.description}</p>
          </div>

          {/* Metadata Grid */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 text-xs">
            <div className="border border-slate-200 rounded-lg p-3.5 space-y-1.5">
              <div className="text-slate-500 font-medium">ข้อมูลผู้แจ้ง / ลูกค้า</div>
              <div className="text-sm font-semibold text-slate-900">{ticket.customer_name}</div>
              <div className="flex items-center gap-1.5 text-slate-600 font-mono-tabular">
                <Phone className="w-3.5 h-3.5 text-slate-400" />
                <span>{ticket.customer_phone}</span>
              </div>
              <div className="text-[11px] text-slate-500 font-mono-tabular">
                LINE UID: {ticket.customer_line_id || 'ไม่ได้เชื่อมบัญชี LINE'}
              </div>
            </div>

            <div className="border border-slate-200 rounded-lg p-3.5 space-y-1.5">
              <div className="text-slate-500 font-medium">สถานที่และพิกัด GPS</div>
              <div className="text-slate-800 font-medium">{ticket.location_address}</div>
              <div className="text-[11px] text-slate-500 font-mono-tabular">
                พิกัด: {ticket.lat.toFixed(5)}, {ticket.lng.toFixed(5)}
              </div>
              <button
                type="button"
                onClick={() => {
                  onOpenOnMap(ticket.id);
                  onClose();
                }}
                className="inline-flex items-center gap-1 text-xs font-medium text-sky-700 hover:underline mt-1 cursor-pointer"
              >
                <MapPin className="w-3.5 h-3.5" />
                <span>เปิดนำทาง GPS ภาคสนาม</span>
              </button>
            </div>
          </div>

          {/* Controls: Assign Technician & Update Status */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 pt-2 border-t border-slate-200">
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1.5">
                มอบหมายช่างภาคสนาม
              </label>
              <div className="relative flex items-center gap-2">
                <UserCheck className="w-4 h-4 text-slate-400 shrink-0" />
                <select
                  value={ticket.technician_id ?? ''}
                  disabled={isSaving}
                  onChange={(e) => handleTechnicianChange(e.target.value)}
                  className="w-full px-3 py-2 text-xs bg-white border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-sky-500/30"
                >
                  <option value="">-- ยังไม่ระบุช่าง --</option>
                  {technicians.map((tech) => (
                    <option key={tech.id} value={tech.id}>
                      {tech.code} · {tech.full_name} ({BUSINESS_UNIT_LABELS[tech.business_unit].short})
                    </option>
                  ))}
                </select>
              </div>
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1.5">
                อัปเดตสถานะงาน (แจ้งกลับ LINE อัตโนมัติ)
              </label>
              <div className="flex items-center gap-2">
                <select
                  value={ticket.status_code}
                  disabled={isSaving}
                  onChange={(e) => handleStatusChange(e.target.value as TicketStatusCode)}
                  className="w-full px-3 py-2 text-xs bg-white border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-sky-500/30"
                >
                  {statuses.map((st) => (
                    <option key={st.code} value={st.code}>
                      {st.label_th} ({st.label_en})
                    </option>
                  ))}
                </select>
                {isSaving && <Loader2 className="w-4 h-4 animate-spin text-sky-600 shrink-0" />}
              </div>
            </div>
          </div>

          {/* Time & Priority Summary */}
          <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] text-slate-500 pt-2 border-t border-slate-100">
            <span className="tabular-nums">
              นัดหมาย: {formatThaiDateTime(ticket.appointment_at)} · สร้างเมื่อ: {formatThaiDateTime(ticket.created_at)}
            </span>
            <span style={{ color: priorityInfo.color }} className="font-semibold">
              ระดับความเร่งด่วน: {priorityInfo.th}
            </span>
          </div>
        </div>

        {/* Footer */}
        <div className="px-6 py-4 bg-slate-50 border-t border-slate-200 flex items-center justify-between gap-3">
          {!confirmDelete ? (
            <button
              type="button"
              onClick={() => setConfirmDelete(true)}
              className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium text-rose-700 hover:bg-rose-50 rounded-lg transition-colors cursor-pointer"
            >
              <Trash2 className="w-3.5 h-3.5" />
              <span>ลบใบงาน</span>
            </button>
          ) : (
            <div className="flex items-center gap-2">
              <button
                type="button"
                disabled={isDeleting}
                onClick={handleDelete}
                className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium text-white bg-rose-600 hover:bg-rose-700 rounded-lg transition-colors disabled:opacity-50 cursor-pointer"
              >
                {isDeleting && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                <span>ยืนยันการลบ</span>
              </button>
              <button
                type="button"
                onClick={() => setConfirmDelete(false)}
                className="px-3 py-2 text-xs font-medium text-slate-600 hover:bg-slate-200 rounded-lg cursor-pointer"
              >
                ยกเลิก
              </button>
            </div>
          )}

          <button
            type="button"
            onClick={onClose}
            className="px-4 py-2 text-xs font-medium text-white bg-slate-900 hover:bg-slate-800 rounded-lg transition-colors cursor-pointer"
          >
            ปิดหน้าต่าง
          </button>
        </div>
      </div>
    </div>
  );
}
