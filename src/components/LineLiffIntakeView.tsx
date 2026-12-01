import { ChangeEvent, FormEvent, useState } from 'react';
import {
  CheckCircle2,
  Crosshair,
  FileImage,
  Loader2,
  MessageSquare,
  RotateCcw,
  Send,
  Smartphone,
  Upload,
} from 'lucide-react';
import {
  BUSINESS_UNIT_LABELS,
  BusinessUnit,
  LineWebhookLog,
  PriorityLevel,
  Technician,
  TicketSource,
} from '../types/service';
import { compressImageFile, formatBytes, CompressedImageResult } from '../lib/imageCompression';
import { formatThaiDateTime } from '../lib/serviceRepository';

interface LineLiffIntakeViewProps {
  technicians: Technician[];
  webhookLogs: LineWebhookLog[];
  onCreateTicket: (input: {
    title: string;
    description: string;
    business_unit: BusinessUnit;
    priority: PriorityLevel;
    customer_name: string;
    customer_phone: string;
    customer_line_id: string;
    location_address: string;
    lat: number;
    lng: number;
    technician_id: string | null;
    appointment_at: string;
    source: TicketSource;
    compressedImage: CompressedImageResult | null;
  }) => Promise<{ success: boolean; ticketNo?: string; warning?: string }>;
}

const PRESET_SITES: Record<BusinessUnit, { address: string; lat: number; lng: number }> = {
  condo: {
    address: 'คอนโดมิเนียม เดอะ เบส สุขุมวิท 77 อาคาร B ชั้น 12',
    lat: 13.7114,
    lng: 100.6019,
  },
  appliance: {
    address: 'บ้านเลขที่ 88/14 ซอยลาดพร้าว 71 แขวงสะพานสอง',
    lat: 13.7942,
    lng: 100.6085,
  },
  factory: {
    address: 'โรงงานอุตสาหกรรม ลาดกระบัง โซน 3 อาคารผลิต A',
    lat: 13.7291,
    lng: 100.7892,
  },
};

function defaultAppointmentLocalValue(): string {
  const d = new Date(Date.now() + 2 * 60 * 60 * 1000);
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(
    d.getHours()
  )}:${pad(d.getMinutes())}`;
}

export function LineLiffIntakeView({
  technicians,
  webhookLogs,
  onCreateTicket,
}: LineLiffIntakeViewProps) {
  const [source, setSource] = useState<TicketSource>('line_liff');
  const [businessUnit, setBusinessUnit] = useState<BusinessUnit>('condo');
  const [priority, setPriority] = useState<PriorityLevel>('normal');
  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [customerName, setCustomerName] = useState('');
  const [customerPhone, setCustomerPhone] = useState('');
  const [customerLineId, setCustomerLineId] = useState('U_LINE_USER_7890');
  const [locationAddress, setLocationAddress] = useState(PRESET_SITES.condo.address);
  const [lat, setLat] = useState(PRESET_SITES.condo.lat);
  const [lng, setLng] = useState(PRESET_SITES.condo.lng);
  const [autoAssignTechId, setAutoAssignTechId] = useState<string>(technicians[0]?.id ?? '');
  const [appointmentLocal, setAppointmentLocal] = useState(defaultAppointmentLocalValue);

  const [compressedImage, setCompressedImage] = useState<CompressedImageResult | null>(null);
  const [isCompressing, setIsCompressing] = useState(false);
  const [isGettingGps, setIsGettingGps] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [feedback, setFeedback] = useState<{ type: 'success' | 'error'; text: string } | null>(null);

  const resetFormValues = () => {
    setTitle('');
    setDescription('');
    setCustomerName('');
    setCustomerPhone('');
    setCompressedImage(null);
    setAppointmentLocal(defaultAppointmentLocalValue());
  };

  const handleBusinessChange = (unit: BusinessUnit) => {
    setBusinessUnit(unit);
    setLocationAddress(PRESET_SITES[unit].address);
    setLat(PRESET_SITES[unit].lat);
    setLng(PRESET_SITES[unit].lng);
    const matchedTech = technicians.find((t) => t.business_unit === unit);
    if (matchedTech) {
      setAutoAssignTechId(matchedTech.id);
    }
  };

  const handleImageUpload = async (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    setIsCompressing(true);
    setFeedback(null);
    try {
      const result = await compressImageFile(file);
      setCompressedImage(result);
    } catch (err) {
      setFeedback({
        type: 'error',
        text: err instanceof Error ? err.message : 'ไม่สามารถบีบอัดรูปภาพได้',
      });
    } finally {
      setIsCompressing(false);
      e.target.value = '';
    }
  };

  const handleDetectGps = () => {
    if (!navigator.geolocation) {
      setFeedback({ type: 'error', text: 'เบราว์เซอร์ไม่รองรับการดึงพิกัด GPS' });
      return;
    }
    setIsGettingGps(true);
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        setLat(Number(pos.coords.latitude.toFixed(5)));
        setLng(Number(pos.coords.longitude.toFixed(5)));
        setIsGettingGps(false);
      },
      () => {
        setFeedback({
          type: 'error',
          text: 'ไม่สามารถเข้าถึงพิกัด GPS ได้ ใช้พิกัดตำแหน่งที่เลือกไว้แทน',
        });
        setIsGettingGps(false);
      },
      { timeout: 6000 }
    );
  };

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    if (!title.trim() || !customerName.trim() || !customerPhone.trim()) {
      setFeedback({
        type: 'error',
        text: 'กรุณากรอกหัวข้ออาการเสีย ชื่อผู้แจ้ง และเบอร์โทรศัพท์ให้ครบถ้วน',
      });
      return;
    }

    setIsSubmitting(true);
    setFeedback(null);
    try {
      const result = await onCreateTicket({
        title: title.trim(),
        description: description.trim() || title.trim(),
        business_unit: businessUnit,
        priority,
        customer_name: customerName.trim(),
        customer_phone: customerPhone.trim(),
        customer_line_id: source === 'line_liff' ? customerLineId.trim() : '',
        location_address: locationAddress.trim(),
        lat,
        lng,
        technician_id: autoAssignTechId || null,
        appointment_at: new Date(appointmentLocal).toISOString(),
        source,
        compressedImage,
      });

      if (result.success) {
        resetFormValues();
        setFeedback({
          type: 'success',
          text: `สร้างใบงาน ${result.ticketNo} และส่งต่อทีมช่างพร้อมแจ้งกลับ LINE สำเร็จ${
            result.warning ? ` (${result.warning})` : ''
          }`,
        });
      }
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <div className="grid grid-cols-1 xl:grid-cols-12 gap-6 items-start">
      {/* Left: LINE LIFF / Web Ticket Intake Form */}
      <div className="xl:col-span-7 bg-white border border-slate-200 rounded-xl overflow-hidden">
        <div className="px-6 py-4 border-b border-slate-200 flex flex-col sm:flex-row sm:items-center justify-between gap-3 bg-slate-50">
          <div className="flex items-center gap-2.5">
            <Smartphone className="w-5 h-5 text-emerald-700 shrink-0" />
            <div>
              <h2 className="text-sm font-semibold text-slate-900">
                ระบบรับแจ้งซ่อมผ่าน LINE LIFF และหน้าเว็บ
              </h2>
              <p className="text-xs text-slate-500">
                ดึงข้อมูลส่งต่อทีมช่างอัตโนมัติ พร้อมบีบอัดภาพหน้างานก่อนจัดเก็บ
              </p>
            </div>
          </div>

          <div className="flex items-center gap-1 p-1 bg-slate-200/70 rounded-lg shrink-0">
            <button
              type="button"
              onClick={() => setSource('line_liff')}
              className={`px-3 py-1 text-xs font-medium rounded-md transition-colors cursor-pointer ${
                source === 'line_liff' ? 'bg-white text-emerald-800 shadow-sm' : 'text-slate-600'
              }`}
            >
              LINE LIFF
            </button>
            <button
              type="button"
              onClick={() => setSource('web')}
              className={`px-3 py-1 text-xs font-medium rounded-md transition-colors cursor-pointer ${
                source === 'web' ? 'bg-white text-slate-900 shadow-sm' : 'text-slate-600'
              }`}
            >
              Web Helpdesk
            </button>
          </div>
        </div>

        <form onSubmit={handleSubmit} className="p-6 space-y-4">
          {feedback && (
            <div
              className={`p-3.5 rounded-lg border text-xs flex items-start gap-2 ${
                feedback.type === 'success'
                  ? 'bg-emerald-50 border-emerald-200 text-emerald-800'
                  : 'bg-rose-50 border-rose-200 text-rose-800'
              }`}
            >
              <CheckCircle2 className="w-4 h-4 shrink-0 mt-0.5" />
              <span>{feedback.text}</span>
            </div>
          )}

          {/* Business Unit & Priority */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1.5">
                กลุ่มธุรกิจบริการ
              </label>
              <select
                value={businessUnit}
                onChange={(e) => handleBusinessChange(e.target.value as BusinessUnit)}
                className="w-full px-3 py-2 text-xs bg-white border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-sky-500/30"
              >
                {Object.entries(BUSINESS_UNIT_LABELS).map(([key, val]) => (
                  <option key={key} value={key}>
                    {val.th} ({val.en})
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1.5">
                ระดับความเร่งด่วน
              </label>
              <select
                value={priority}
                onChange={(e) => setPriority(e.target.value as PriorityLevel)}
                className="w-full px-3 py-2 text-xs bg-white border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-sky-500/30"
              >
                <option value="low">ต่ำ (ตรวจเช็กตามรอบ)</option>
                <option value="normal">ปกติ (ภายใน 24 ชม.)</option>
                <option value="high">สูง (กระทบการใช้งานหลัก)</option>
                <option value="urgent">เร่งด่วนมาก (ฉุกเฉินหน้างาน)</option>
              </select>
            </div>
          </div>

          {/* Issue Title & Description */}
          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1.5">
              หัวข้ออาการเสีย / งานซ่อม *
            </label>
            <input
              type="text"
              required
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="เช่น ท่อน้ำใต้ซิงค์ห้อง 902 รั่วซึม หรือ ปั๊มลมโรงงานหยุดทำงาน"
              className="w-full px-3 py-2 text-xs bg-white border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-sky-500/30"
            />
          </div>

          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1.5">
              รายละเอียดเพิ่มเติม
            </label>
            <textarea
              rows={3}
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              placeholder="ระบุรุ่นอุปกรณ์ รหัส Error หรือช่วงเวลาที่สะดวกให้ช่างเข้าพื้นที่"
              className="w-full px-3 py-2 text-xs bg-white border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-sky-500/30"
            />
          </div>

          {/* Customer & LINE UID */}
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1.5">
                ชื่อผู้แจ้ง / ลูกค้า *
              </label>
              <input
                type="text"
                required
                value={customerName}
                onChange={(e) => setCustomerName(e.target.value)}
                placeholder="เช่น คุณกานดา สุขใจ"
                className="w-full px-3 py-2 text-xs bg-white border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-sky-500/30"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1.5">
                เบอร์โทรติดต่อ *
              </label>
              <input
                type="tel"
                required
                value={customerPhone}
                onChange={(e) => setCustomerPhone(e.target.value)}
                placeholder="08x-xxx-xxxx"
                className="w-full px-3 py-2 text-xs bg-white border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-sky-500/30 font-mono-tabular"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1.5">
                LINE User ID (LIFF)
              </label>
              <input
                type="text"
                value={customerLineId}
                disabled={source !== 'line_liff'}
                onChange={(e) => setCustomerLineId(e.target.value)}
                className="w-full px-3 py-2 text-xs bg-slate-50 border border-slate-300 rounded-lg font-mono-tabular disabled:opacity-50"
              />
            </div>
          </div>

          {/* Location & GPS */}
          <div className="grid grid-cols-1 sm:grid-cols-12 gap-3 items-end">
            <div className="sm:col-span-7">
              <label className="block text-xs font-medium text-slate-700 mb-1.5">
                สถานที่หน้างาน
              </label>
              <input
                type="text"
                value={locationAddress}
                onChange={(e) => setLocationAddress(e.target.value)}
                className="w-full px-3 py-2 text-xs bg-white border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-sky-500/30"
              />
            </div>
            <div className="sm:col-span-3">
              <label className="block text-xs font-medium text-slate-700 mb-1.5">
                พิกัด GPS (Lat, Lng)
              </label>
              <div className="px-2.5 py-2 text-[11px] bg-slate-50 border border-slate-200 rounded-lg font-mono-tabular text-slate-700 truncate">
                {lat.toFixed(4)}, {lng.toFixed(4)}
              </div>
            </div>
            <div className="sm:col-span-2">
              <button
                type="button"
                disabled={isGettingGps}
                onClick={handleDetectGps}
                className="w-full inline-flex items-center justify-center gap-1 px-2.5 py-2 text-xs font-medium text-slate-700 bg-slate-100 hover:bg-slate-200 rounded-lg transition-colors cursor-pointer"
              >
                {isGettingGps ? (
                  <Loader2 className="w-3.5 h-3.5 animate-spin" />
                ) : (
                  <Crosshair className="w-3.5 h-3.5" />
                )}
                <span>ดึง GPS</span>
              </button>
            </div>
          </div>

          {/* Assign Technician & Appointment */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1.5">
                ส่งต่อให้ช่างรับผิดชอบ
              </label>
              <select
                value={autoAssignTechId}
                onChange={(e) => setAutoAssignTechId(e.target.value)}
                className="w-full px-3 py-2 text-xs bg-white border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-sky-500/30"
              >
                <option value="">รอหัวหน้าช่างจ่ายงานภายหลัง</option>
                {technicians.map((tech) => (
                  <option key={tech.id} value={tech.id}>
                    {tech.code} · {tech.full_name} ({BUSINESS_UNIT_LABELS[tech.business_unit].short})
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1.5">
                วันและเวลานัดหมาย
              </label>
              <input
                type="datetime-local"
                value={appointmentLocal}
                onChange={(e) => setAppointmentLocal(e.target.value)}
                className="w-full px-3 py-2 text-xs bg-white border border-slate-300 rounded-lg font-mono-tabular focus:outline-none focus:ring-2 focus:ring-sky-500/30"
              />
            </div>
          </div>

          {/* Image Upload with Mandatory Client Compression (No URL Input) */}
          <div className="border border-dashed border-slate-300 rounded-xl p-4 bg-slate-50/70">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div>
                <div className="text-xs font-semibold text-slate-800 flex items-center gap-1.5">
                  <FileImage className="w-4 h-4 text-sky-600" />
                  <span>อัปโหลดรูปภาพอาการเสีย (บีบอัดขนาดอัตโนมัติ)</span>
                </div>
                <p className="text-[11px] text-slate-500 mt-0.5">
                  ระบบจะย่อความละเอียดและแปลงเป็น WebP/JPEG ขนาดเล็กที่สุดก่อนอัปโหลดขึ้น Supabase Storage
                </p>
              </div>

              <label className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium text-slate-800 bg-white border border-slate-300 hover:bg-slate-100 rounded-lg cursor-pointer shrink-0">
                {isCompressing ? (
                  <Loader2 className="w-3.5 h-3.5 animate-spin text-sky-600" />
                ) : (
                  <Upload className="w-3.5 h-3.5" />
                )}
                <span>{isCompressing ? 'กำลังบีบอัด...' : 'เลือกไฟล์รูปภาพ'}</span>
                <input
                  type="file"
                  accept="image/*"
                  onChange={handleImageUpload}
                  className="hidden"
                />
              </label>
            </div>

            {compressedImage && (
              <div className="mt-3 pt-3 border-t border-slate-200 flex flex-col sm:flex-row items-start sm:items-center gap-3">
                <img
                  src={compressedImage.dataUrlPreview}
                  alt="ตัวอย่างภาพหลังบีบอัด"
                  className="w-24 h-18 object-cover rounded-lg border border-slate-200 bg-white"
                />
                <div className="text-xs space-y-0.5 flex-1">
                  <div className="font-medium text-emerald-700">
                    บีบอัดสำเร็จ: ลดขนาดลง {compressedImage.meta.savingsPercent}%
                  </div>
                  <div className="text-[11px] text-slate-600 font-mono-tabular">
                    ต้นฉบับ {formatBytes(compressedImage.meta.originalBytes)} → เหลือ{' '}
                    {formatBytes(compressedImage.meta.compressedBytes)} ({compressedImage.meta.width}x
                    {compressedImage.meta.height} px)
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => setCompressedImage(null)}
                  className="text-xs text-rose-600 hover:underline cursor-pointer"
                >
                  ลบรูป
                </button>
              </div>
            )}
          </div>

          {/* Submit & Reset Actions */}
          <div className="pt-2 flex flex-wrap items-center justify-between gap-3">
            <button
              type="button"
              onClick={() => {
                resetFormValues();
                setFeedback(null);
              }}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium text-slate-600 hover:bg-slate-100 rounded-lg transition-colors cursor-pointer"
            >
              <RotateCcw className="w-3.5 h-3.5" />
              <span>ล้างค่าฟอร์ม</span>
            </button>

            <button
              type="submit"
              disabled={isSubmitting || isCompressing}
              className="inline-flex items-center gap-2 px-5 py-2.5 text-xs font-medium text-white bg-slate-900 hover:bg-slate-800 rounded-lg transition-colors disabled:opacity-50 cursor-pointer"
            >
              {isSubmitting ? (
                <Loader2 className="w-4 h-4 animate-spin" />
              ) : (
                <Send className="w-4 h-4" />
              )}
              <span>
                {source === 'line_liff'
                  ? 'ส่งแจ้งซ่อมผ่าน LINE LIFF'
                  : 'บันทึกใบงานแจ้งซ่อม'}
              </span>
            </button>
          </div>
        </form>
      </div>

      {/* Right: LINE Webhook & Auto-Reply Stream */}
      <div className="xl:col-span-5 bg-white border border-slate-200 rounded-xl overflow-hidden">
        <div className="px-5 py-4 border-b border-slate-200 flex items-center justify-between">
          <div className="flex items-center gap-2">
            <MessageSquare className="w-4 h-4 text-emerald-700" />
            <div>
              <h3 className="text-sm font-semibold text-slate-900">
                บันทึก Webhook & ข้อความตอบกลับ LINE อัตโนมัติ
              </h3>
              <p className="text-xs text-slate-500">
                Endpoint: <span className="font-mono-tabular">/api/line/webhook</span>
              </p>
            </div>
          </div>
          <span className="text-xs text-slate-500 font-mono-tabular">
            {webhookLogs.length} เหตุการณ์
          </span>
        </div>

        <div className="divide-y divide-slate-100 max-h-[640px] overflow-y-auto">
          {webhookLogs.length === 0 ? (
            <div className="p-8 text-center text-xs text-slate-500">
              ยังไม่มีประวัติ Webhook เมื่อมีการแจ้งซ่อมหรือเปลี่ยนสถานะ ข้อความ LINE จะแสดงที่นี่
            </div>
          ) : (
            webhookLogs.map((log) => (
              <div key={log.id} className="p-4 space-y-2">
                <div className="flex items-center justify-between gap-2 text-[11px]">
                  <span className="font-mono-tabular font-semibold text-slate-800">
                    {log.event_type}
                  </span>
                  <span className="font-mono-tabular text-slate-400">
                    {formatThaiDateTime(log.created_at)}
                  </span>
                </div>

                {log.auto_reply_text && (
                  <div className="bg-emerald-50 border border-emerald-200/80 rounded-lg p-3 text-xs text-emerald-950">
                    <div className="text-[11px] font-medium text-emerald-700 mb-0.5">
                      ข้อความอัปเดตที่ส่งเข้า LINE ({log.line_user_id || 'Customer'})
                    </div>
                    <p>{log.auto_reply_text}</p>
                  </div>
                )}

                <pre className="p-2.5 rounded-lg bg-slate-950 text-slate-200 text-[11px] overflow-x-auto font-mono-tabular">
                  {JSON.stringify(log.payload, null, 2)}
                </pre>
              </div>
            ))
          )}
        </div>
      </div>
    </div>
  );
}
