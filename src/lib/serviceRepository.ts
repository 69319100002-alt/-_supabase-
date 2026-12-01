import {
  DEFAULT_PUSH_NOTIFICATIONS,
  DEFAULT_TECHNICIANS,
  DEFAULT_TICKET_STATUSES,
  DEFAULT_TICKETS,
  DEFAULT_WEBHOOK_LOGS,
} from '../data/seedData';
import {
  ImageCompressionMeta,
  LineWebhookLog,
  PushNotificationItem,
  SupabaseStatusInfo,
  Technician,
  Ticket,
  TicketStatusCode,
  TicketStatusItem,
} from '../types/service';
import { fieldServiceDb, STORAGE_BUCKET } from './supabaseClient';

export interface LoadedWorkspaceData {
  statuses: TicketStatusItem[];
  technicians: Technician[];
  tickets: Ticket[];
  notifications: PushNotificationItem[];
  webhookLogs: LineWebhookLog[];
  dbStatus: SupabaseStatusInfo;
}

function isMissingTableError(error: { code?: string; message?: string } | null): boolean {
  if (!error) return false;
  const msg = (error.message ?? '').toLowerCase();
  return (
    error.code === '42P01' ||
    error.code === 'PGRST205' ||
    msg.includes('could not find the table') ||
    msg.includes('does not exist')
  );
}

export async function loadWorkspaceData(): Promise<LoadedWorkspaceData> {
  const checkedAt = new Date().toISOString();

  try {
    const [statusRes, techRes, ticketRes, notifRes, logRes] = await Promise.all([
      fieldServiceDb.from('ticket_status').select('*').order('sort_order', { ascending: true }),
      fieldServiceDb.from('technicians').select('*').order('code', { ascending: true }),
      fieldServiceDb.from('tickets').select('*').order('created_at', { ascending: false }),
      fieldServiceDb.from('push_notifications').select('*').order('created_at', { ascending: false }).limit(50),
      fieldServiceDb.from('line_webhook_logs').select('*').order('created_at', { ascending: false }).limit(50),
    ]);

    if (
      isMissingTableError(statusRes.error) ||
      isMissingTableError(techRes.error) ||
      isMissingTableError(ticketRes.error)
    ) {
      return {
        statuses: DEFAULT_TICKET_STATUSES,
        technicians: DEFAULT_TECHNICIANS,
        tickets: DEFAULT_TICKETS,
        notifications: DEFAULT_PUSH_NOTIFICATIONS,
        webhookLogs: DEFAULT_WEBHOOK_LOGS,
        dbStatus: {
          connected: true,
          tablesReady: false,
          storageReady: false,
          mode: 'local_fallback',
          message: 'เชื่อมต่อ Supabase แล้ว แต่ยังไม่ได้รันสคริปต์ SQL สร้างตาราง (กำลังทำงานในโหมดข้อมูลจำลอง)',
          lastCheckedAt: checkedAt,
        },
      };
    }

    if (statusRes.error || techRes.error || ticketRes.error) {
      const errMsg = statusRes.error?.message || techRes.error?.message || ticketRes.error?.message || 'Unknown error';
      return {
        statuses: DEFAULT_TICKET_STATUSES,
        technicians: DEFAULT_TECHNICIANS,
        tickets: DEFAULT_TICKETS,
        notifications: DEFAULT_PUSH_NOTIFICATIONS,
        webhookLogs: DEFAULT_WEBHOOK_LOGS,
        dbStatus: {
          connected: false,
          tablesReady: false,
          storageReady: false,
          mode: 'local_fallback',
          message: `ไม่สามารถดึงข้อมูลจาก Supabase ได้: ${errMsg}`,
          lastCheckedAt: checkedAt,
        },
      };
    }

    // Check storage bucket availability
    const { data: buckets, error: bucketError } = await fieldServiceDb.storage.listBuckets();
    const storageReady = !bucketError && Array.isArray(buckets) && buckets.some((b) => b.id === STORAGE_BUCKET);

    const statuses =
      statusRes.data && statusRes.data.length > 0
        ? (statusRes.data as TicketStatusItem[])
        : DEFAULT_TICKET_STATUSES;

    // Enrich technician avatars with local generated portraits if avatar_url is null
    const avatarFallbackByCode: Record<string, string> = {
      'TECH-01': '/src/assets/images/tech_somchai_avatar_1796099285507.jpg',
      'TECH-02': '/src/assets/images/tech_wichai_avatar_1796099285882.jpg',
      'TECH-03': '/src/assets/images/tech_napa_avatar_1796099286571.jpg',
    };

    const technicians = ((techRes.data ?? []) as Technician[]).map((t) => ({
      ...t,
      avatar_url: t.avatar_url || avatarFallbackByCode[t.code] || null,
    }));

    const tickets = (ticketRes.data ?? []) as Ticket[];
    const notifications = (notifRes.data ?? []) as PushNotificationItem[];
    const webhookLogs = (logRes.data ?? []) as LineWebhookLog[];

    return {
      statuses,
      technicians,
      tickets,
      notifications,
      webhookLogs,
      dbStatus: {
        connected: true,
        tablesReady: true,
        storageReady,
        mode: 'supabase',
        message: 'เชื่อมต่อฐานข้อมูล Supabase และโหลดข้อมูลจริงสำเร็จ',
        lastCheckedAt: checkedAt,
      },
    };
  } catch (err) {
    return {
      statuses: DEFAULT_TICKET_STATUSES,
      technicians: DEFAULT_TECHNICIANS,
      tickets: DEFAULT_TICKETS,
      notifications: DEFAULT_PUSH_NOTIFICATIONS,
      webhookLogs: DEFAULT_WEBHOOK_LOGS,
      dbStatus: {
        connected: false,
        tablesReady: false,
        storageReady: false,
        mode: 'local_fallback',
        message: err instanceof Error ? err.message : 'เกิดข้อผิดพลาดในการเชื่อมต่อ Supabase',
        lastCheckedAt: checkedAt,
      },
    };
  }
}

export async function seedSampleDataToSupabase(): Promise<{
  success: boolean;
  mode: 'supabase' | 'local_fallback';
  message: string;
}> {
  try {
    const statusPayload = DEFAULT_TICKET_STATUSES.map(({ id: _id, ...rest }) => rest);
    const { error: statusErr } = await fieldServiceDb
      .from('ticket_status')
      .upsert(statusPayload, { onConflict: 'code' });

    if (statusErr) {
      if (isMissingTableError(statusErr)) {
        return {
          success: false,
          mode: 'local_fallback',
          message: 'ไม่พบตารางใน Supabase กรุณาคัดลอกสคริปต์ SQL ด้านล่างไปรันใน Supabase SQL Editor ก่อน',
        };
      }
      throw new Error(statusErr.message);
    }

    const techPayload = DEFAULT_TECHNICIANS.map((t) => ({
      id: t.id,
      code: t.code,
      full_name: t.full_name,
      phone: t.phone,
      specialty: t.specialty,
      business_unit: t.business_unit,
      avatar_url: t.avatar_url,
      line_user_id: t.line_user_id,
      current_lat: t.current_lat,
      current_lng: t.current_lng,
      is_available: t.is_available,
    }));

    const { error: techErr } = await fieldServiceDb
      .from('technicians')
      .upsert(techPayload, { onConflict: 'code' });

    if (techErr) throw new Error(techErr.message);

    const ticketPayload = DEFAULT_TICKETS.map((tk) => ({
      id: tk.id,
      ticket_no: tk.ticket_no,
      title: tk.title,
      description: tk.description,
      business_unit: tk.business_unit,
      priority: tk.priority,
      status_code: tk.status_code,
      customer_name: tk.customer_name,
      customer_phone: tk.customer_phone,
      customer_line_id: tk.customer_line_id,
      location_address: tk.location_address,
      lat: tk.lat,
      lng: tk.lng,
      technician_id: tk.technician_id,
      appointment_at: tk.appointment_at,
      image_url: tk.image_url,
      image_meta: tk.image_meta ?? {},
      source: tk.source,
    }));

    const { error: ticketErr } = await fieldServiceDb
      .from('tickets')
      .upsert(ticketPayload, { onConflict: 'ticket_no' });

    if (ticketErr) throw new Error(ticketErr.message);

    const notifPayload = DEFAULT_PUSH_NOTIFICATIONS.map((n) => ({
      id: n.id,
      ticket_id: n.ticket_id,
      channel: n.channel,
      recipient_name: n.recipient_name,
      recipient_id: n.recipient_id,
      message: n.message,
      scheduled_for: n.scheduled_for,
      status: n.status,
    }));
    await fieldServiceDb.from('push_notifications').upsert(notifPayload, { onConflict: 'id' });

    const logPayload = DEFAULT_WEBHOOK_LOGS.map((l) => ({
      id: l.id,
      event_type: l.event_type,
      line_user_id: l.line_user_id,
      ticket_id: l.ticket_id,
      payload: l.payload,
      auto_reply_text: l.auto_reply_text,
    }));
    await fieldServiceDb.from('line_webhook_logs').upsert(logPayload, { onConflict: 'id' });

    return {
      success: true,
      mode: 'supabase',
      message: 'เพิ่มข้อมูลตัวอย่าง (ticket_status, technicians, tickets, notifications) ลง Supabase เรียบร้อยแล้ว',
    };
  } catch (err) {
    return {
      success: false,
      mode: 'local_fallback',
      message: err instanceof Error ? err.message : 'ไม่สามารถบันทึกข้อมูลตัวอย่างลง Supabase ได้',
    };
  }
}

export async function uploadCompressedTicketImage(
  file: File,
  fallbackDataUrl: string,
  meta: ImageCompressionMeta
): Promise<{ imageUrl: string; meta: ImageCompressionMeta; warning?: string }> {
  const filePath = `tickets/${Date.now()}_${file.name}`;

  try {
    const { data, error } = await fieldServiceDb.storage
      .from(STORAGE_BUCKET)
      .upload(filePath, file, {
        contentType: file.type,
        cacheControl: '3600',
        upsert: false,
      });

    if (error || !data) {
      return {
        imageUrl: fallbackDataUrl,
        meta: { ...meta, storageMode: 'local_compressed' },
        warning: `บันทึกรูปแบบบีบอัดในเครื่องแทน (Supabase Storage: ${error?.message || 'ยังไม่ได้สร้าง Bucket'})`,
      };
    }

    const { data: publicUrlData } = fieldServiceDb.storage
      .from(STORAGE_BUCKET)
      .getPublicUrl(data.path);

    return {
      imageUrl: publicUrlData.publicUrl,
      meta: { ...meta, storageMode: 'supabase_storage' },
    };
  } catch {
    return {
      imageUrl: fallbackDataUrl,
      meta: { ...meta, storageMode: 'local_compressed' },
      warning: 'บันทึกภาพบีบอัดชั่วคราวในเบราว์เซอร์ (กรุณาสร้าง Storage Bucket ใน Supabase)',
    };
  }
}

export async function dispatchLinePushMessage(params: {
  to: string;
  message: string;
  ticketNo?: string;
  statusLabel?: string;
}): Promise<{ delivered: boolean; mode: 'live' | 'sandbox'; error?: string }> {
  try {
    const res = await fetch('/api/line/push', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(params),
    });
    const json = await res.json();
    if (!res.ok) {
      return { delivered: false, mode: 'sandbox', error: json.error || 'LINE Push failed' };
    }
    return {
      delivered: Boolean(json.delivered),
      mode: json.mode === 'live' ? 'live' : 'sandbox',
    };
  } catch {
    return { delivered: true, mode: 'sandbox' };
  }
}

export async function createTicketInDb(
  ticket: Omit<Ticket, 'id' | 'created_at' | 'updated_at'>,
  tablesReady: boolean
): Promise<{ ticket: Ticket; savedToSupabase: boolean }> {
  const now = new Date().toISOString();
  const localTicket: Ticket = {
    ...ticket,
    id: crypto.randomUUID(),
    created_at: now,
    updated_at: now,
  };

  if (!tablesReady) {
    return { ticket: localTicket, savedToSupabase: false };
  }

  const { data, error } = await fieldServiceDb
    .from('tickets')
    .insert({
      id: localTicket.id,
      ticket_no: localTicket.ticket_no,
      title: localTicket.title,
      description: localTicket.description,
      business_unit: localTicket.business_unit,
      priority: localTicket.priority,
      status_code: localTicket.status_code,
      customer_name: localTicket.customer_name,
      customer_phone: localTicket.customer_phone,
      customer_line_id: localTicket.customer_line_id,
      location_address: localTicket.location_address,
      lat: localTicket.lat,
      lng: localTicket.lng,
      technician_id: localTicket.technician_id,
      appointment_at: localTicket.appointment_at,
      image_url: localTicket.image_url,
      image_meta: localTicket.image_meta ?? {},
      source: localTicket.source,
    })
    .select()
    .single();

  if (error || !data) {
    return { ticket: localTicket, savedToSupabase: false };
  }

  return { ticket: data as Ticket, savedToSupabase: true };
}

export async function updateTicketInDb(
  ticketId: string,
  updates: Partial<Pick<Ticket, 'status_code' | 'technician_id' | 'appointment_at' | 'priority'>>,
  tablesReady: boolean
): Promise<boolean> {
  if (!tablesReady) return false;
  const { error } = await fieldServiceDb
    .from('tickets')
    .update({ ...updates, updated_at: new Date().toISOString() })
    .eq('id', ticketId);
  return !error;
}

export async function deleteTicketInDb(ticketId: string, tablesReady: boolean): Promise<boolean> {
  if (!tablesReady) return false;
  const { error } = await fieldServiceDb.from('tickets').delete().eq('id', ticketId);
  return !error;
}

export async function saveNotificationInDb(
  item: Omit<PushNotificationItem, 'id' | 'created_at'>,
  tablesReady: boolean
): Promise<PushNotificationItem> {
  const localItem: PushNotificationItem = {
    ...item,
    id: crypto.randomUUID(),
    created_at: new Date().toISOString(),
  };

  if (!tablesReady) return localItem;

  const { data, error } = await fieldServiceDb
    .from('push_notifications')
    .insert({
      id: localItem.id,
      ticket_id: localItem.ticket_id,
      channel: localItem.channel,
      recipient_name: localItem.recipient_name,
      recipient_id: localItem.recipient_id,
      message: localItem.message,
      scheduled_for: localItem.scheduled_for,
      status: localItem.status,
    })
    .select()
    .single();

  if (error || !data) return localItem;
  return data as PushNotificationItem;
}

export async function saveWebhookLogInDb(
  item: Omit<LineWebhookLog, 'id' | 'created_at'>,
  tablesReady: boolean
): Promise<LineWebhookLog> {
  const localItem: LineWebhookLog = {
    ...item,
    id: crypto.randomUUID(),
    created_at: new Date().toISOString(),
  };

  if (!tablesReady) return localItem;

  const { data, error } = await fieldServiceDb
    .from('line_webhook_logs')
    .insert({
      id: localItem.id,
      event_type: localItem.event_type,
      line_user_id: localItem.line_user_id,
      ticket_id: localItem.ticket_id,
      payload: localItem.payload,
      auto_reply_text: localItem.auto_reply_text,
    })
    .select()
    .single();

  if (error || !data) return localItem;
  return data as LineWebhookLog;
}

export function calculateHaversineKm(lat1: number, lng1: number, lat2: number, lng2: number): number {
  const R = 6371;
  const dLat = ((lat2 - lat1) * Math.PI) / 180;
  const dLng = ((lng2 - lng1) * Math.PI) / 180;
  const a =
    Math.sin(dLat / 2) * Math.sin(dLat / 2) +
    Math.cos((lat1 * Math.PI) / 180) *
      Math.cos((lat2 * Math.PI) / 180) *
      Math.sin(dLng / 2) *
      Math.sin(dLng / 2);
  const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
  return Math.round(R * c * 10) / 10;
}

export function estimateEtaMinutes(distanceKm: number): number {
  // Average urban field-service travel speed ~28 km/h + 4 min parking/buffer
  return Math.max(5, Math.round((distanceKm / 28) * 60 + 4));
}

export function formatThaiDateTime(iso: string | null | undefined): string {
  if (!iso) return 'ไม่ระบุเวลา';
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return 'ไม่ระบุเวลา';
  return date.toLocaleString('th-TH', {
    day: '2-digit',
    month: 'short',
    year: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
  });
}

export function buildAutoStatusMessage(
  ticket: Pick<Ticket, 'ticket_no' | 'title' | 'location_address'>,
  statusCode: TicketStatusCode,
  technicianName?: string | null
): string {
  const techText = technicianName ? ` โดยช่าง ${technicianName}` : '';
  switch (statusCode) {
    case 'new':
      return `[ServiceFlow] รับเรื่องแจ้งซ่อม ${ticket.ticket_no} (${ticket.title}) เรียบร้อยแล้ว`;
    case 'assigned':
      return `[ServiceFlow] ใบงาน ${ticket.ticket_no} มอบหมายงานเรียบร้อย${techText} เตรียมนัดหมายเข้าตรวจเช็ก`;
    case 'en_route':
      return `[ServiceFlow] อัปเดต ${ticket.ticket_no}: ช่างกำลังเดินทางไปยัง "${ticket.location_address}"${techText}`;
    case 'in_progress':
      return `[ServiceFlow] อัปเดต ${ticket.ticket_no}: ช่างถึงหน้างานและกำลังดำเนินการซ่อมบำรุง${techText}`;
    case 'completed':
      return `[ServiceFlow] ปิดงาน ${ticket.ticket_no} สำเร็จ! ขอบคุณที่ใช้บริการ หากมีข้อสงสัยติดต่อได้ทางแชทนี้`;
    default:
      return `[ServiceFlow] อัปเดตสถานะใบงาน ${ticket.ticket_no}`;
  }
}
