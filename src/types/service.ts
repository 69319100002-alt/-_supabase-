export type BusinessUnit = 'condo' | 'appliance' | 'factory';
export type BusinessFilter = 'all' | BusinessUnit;

export type PriorityLevel = 'low' | 'normal' | 'high' | 'urgent';

export type TicketStatusCode = 'new' | 'assigned' | 'en_route' | 'in_progress' | 'completed';

export type TicketSource = 'web' | 'line_liff';

export interface ImageCompressionMeta {
  originalBytes?: number;
  compressedBytes?: number;
  savingsPercent?: number;
  width?: number;
  height?: number;
  mimeType?: string;
  storageMode?: 'supabase_storage' | 'local_compressed';
}

export interface TicketStatusItem {
  id: string;
  code: TicketStatusCode;
  label_th: string;
  label_en: string;
  color_hex: string;
  sort_order: number;
  notify_line: boolean;
}

export interface Technician {
  id: string;
  code: string;
  full_name: string;
  phone: string;
  specialty: string;
  business_unit: BusinessUnit;
  avatar_url: string | null;
  line_user_id: string | null;
  current_lat: number;
  current_lng: number;
  is_available: boolean;
}

export interface Ticket {
  id: string;
  ticket_no: string;
  title: string;
  description: string;
  business_unit: BusinessUnit;
  priority: PriorityLevel;
  status_code: TicketStatusCode;
  customer_name: string;
  customer_phone: string;
  customer_line_id: string | null;
  location_address: string;
  lat: number;
  lng: number;
  technician_id: string | null;
  appointment_at: string | null;
  image_url: string | null;
  image_meta?: ImageCompressionMeta | null;
  source: TicketSource;
  created_at: string;
  updated_at: string;
}

export interface PushNotificationItem {
  id: string;
  ticket_id: string | null;
  channel: 'line_customer' | 'tech_app';
  recipient_name: string;
  recipient_id: string | null;
  message: string;
  scheduled_for: string;
  status: 'pending' | 'sent' | 'failed';
  created_at: string;
}

export interface LineWebhookLog {
  id: string;
  event_type: string;
  line_user_id: string | null;
  ticket_id: string | null;
  payload: Record<string, unknown>;
  auto_reply_text: string | null;
  created_at: string;
}

export interface SupabaseStatusInfo {
  connected: boolean;
  tablesReady: boolean;
  storageReady: boolean;
  mode: 'supabase' | 'local_fallback';
  message: string;
  lastCheckedAt: string;
}

export const BUSINESS_UNIT_LABELS: Record<BusinessUnit, { th: string; en: string; short: string }> = {
  condo: {
    th: 'นิติบุคคลอาคารชุด',
    en: 'Condo Juristic',
    short: 'อาคารชุด',
  },
  appliance: {
    th: 'ศูนย์บริการเครื่องใช้ไฟฟ้า',
    en: 'Appliance Service',
    short: 'เครื่องใช้ไฟฟ้า',
  },
  factory: {
    th: 'บริการซ่อมบำรุงโรงงาน',
    en: 'Factory Maintenance',
    short: 'ซ่อมบำรุงโรงงาน',
  },
};

export const PRIORITY_LABELS: Record<PriorityLevel, { th: string; color: string; bg: string }> = {
  low: { th: 'ต่ำ', color: '#475569', bg: '#F1F5F9' },
  normal: { th: 'ปกติ', color: '#0369A1', bg: '#E0F2FE' },
  high: { th: 'สูง', color: '#B45309', bg: '#FEF3C7' },
  urgent: { th: 'เร่งด่วนมาก', color: '#B91C1C', bg: '#FEE2E2' },
};
