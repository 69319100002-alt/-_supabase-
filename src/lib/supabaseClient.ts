import { createClient } from '@supabase/supabase-js';
import { SUPABASE_URL, SUPABASE_ANON_KEY } from '../config.js';

// Note: Intentionally named `fieldServiceDb` (never `supabase`) to avoid shadowing the library identifier.
export const fieldServiceDb = createClient(SUPABASE_URL, SUPABASE_ANON_KEY, {
  auth: {
    persistSession: true,
    autoRefreshToken: true,
  },
});

export const STORAGE_BUCKET = 'repair-attachments';

export const SUPABASE_SQL_SCRIPT = `-- ============================================================================
-- ServiceFlow FieldOps: Complete One-Shot Supabase SQL Script
-- Tables + Enable RLS + 4 Policies per Table + Storage Bucket + Seed Data
-- ============================================================================

CREATE EXTENSION IF NOT EXISTS "pgcrypto";

-- 1. Table: ticket_status
CREATE TABLE IF NOT EXISTS public.ticket_status (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  code TEXT UNIQUE NOT NULL,
  label_th TEXT NOT NULL,
  label_en TEXT NOT NULL,
  color_hex TEXT NOT NULL DEFAULT '#64748B',
  sort_order INTEGER NOT NULL DEFAULT 1,
  notify_line BOOLEAN NOT NULL DEFAULT true,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 2. Table: technicians
CREATE TABLE IF NOT EXISTS public.technicians (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  code TEXT UNIQUE NOT NULL,
  full_name TEXT NOT NULL,
  phone TEXT NOT NULL,
  specialty TEXT NOT NULL,
  business_unit TEXT NOT NULL CHECK (business_unit IN ('condo', 'appliance', 'factory')),
  avatar_url TEXT,
  line_user_id TEXT,
  current_lat DOUBLE PRECISION NOT NULL DEFAULT 13.7563,
  current_lng DOUBLE PRECISION NOT NULL DEFAULT 100.5018,
  is_available BOOLEAN NOT NULL DEFAULT true,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 3. Table: tickets
CREATE TABLE IF NOT EXISTS public.tickets (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  ticket_no TEXT UNIQUE NOT NULL,
  title TEXT NOT NULL,
  description TEXT NOT NULL,
  business_unit TEXT NOT NULL CHECK (business_unit IN ('condo', 'appliance', 'factory')),
  priority TEXT NOT NULL DEFAULT 'normal' CHECK (priority IN ('low', 'normal', 'high', 'urgent')),
  status_code TEXT NOT NULL DEFAULT 'new' REFERENCES public.ticket_status(code) ON UPDATE CASCADE,
  customer_name TEXT NOT NULL,
  customer_phone TEXT NOT NULL,
  customer_line_id TEXT,
  location_address TEXT NOT NULL,
  lat DOUBLE PRECISION NOT NULL DEFAULT 13.7563,
  lng DOUBLE PRECISION NOT NULL DEFAULT 100.5018,
  technician_id UUID REFERENCES public.technicians(id) ON DELETE SET NULL,
  appointment_at TIMESTAMPTZ,
  image_url TEXT,
  image_meta JSONB DEFAULT '{}'::jsonb,
  source TEXT NOT NULL DEFAULT 'web' CHECK (source IN ('web', 'line_liff')),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 4. Table: push_notifications
CREATE TABLE IF NOT EXISTS public.push_notifications (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  ticket_id UUID REFERENCES public.tickets(id) ON DELETE CASCADE,
  channel TEXT NOT NULL CHECK (channel IN ('line_customer', 'tech_app')),
  recipient_name TEXT NOT NULL,
  recipient_id TEXT,
  message TEXT NOT NULL,
  scheduled_for TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  status TEXT NOT NULL DEFAULT 'sent' CHECK (status IN ('pending', 'sent', 'failed')),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 5. Table: line_webhook_logs
CREATE TABLE IF NOT EXISTS public.line_webhook_logs (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  event_type TEXT NOT NULL,
  line_user_id TEXT,
  ticket_id UUID REFERENCES public.tickets(id) ON DELETE SET NULL,
  payload JSONB NOT NULL DEFAULT '{}'::jsonb,
  auto_reply_text TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- ============================================================================
-- Enable Row Level Security (RLS) & 4 Policies (SELECT, INSERT, UPDATE, DELETE)
-- ============================================================================

ALTER TABLE public.ticket_status ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "ticket_status_select_policy" ON public.ticket_status;
DROP POLICY IF EXISTS "ticket_status_insert_policy" ON public.ticket_status;
DROP POLICY IF EXISTS "ticket_status_update_policy" ON public.ticket_status;
DROP POLICY IF EXISTS "ticket_status_delete_policy" ON public.ticket_status;
CREATE POLICY "ticket_status_select_policy" ON public.ticket_status FOR SELECT USING (true);
CREATE POLICY "ticket_status_insert_policy" ON public.ticket_status FOR INSERT WITH CHECK (true);
CREATE POLICY "ticket_status_update_policy" ON public.ticket_status FOR UPDATE USING (true) WITH CHECK (true);
CREATE POLICY "ticket_status_delete_policy" ON public.ticket_status FOR DELETE USING (true);

ALTER TABLE public.technicians ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "technicians_select_policy" ON public.technicians;
DROP POLICY IF EXISTS "technicians_insert_policy" ON public.technicians;
DROP POLICY IF EXISTS "technicians_update_policy" ON public.technicians;
DROP POLICY IF EXISTS "technicians_delete_policy" ON public.technicians;
CREATE POLICY "technicians_select_policy" ON public.technicians FOR SELECT USING (true);
CREATE POLICY "technicians_insert_policy" ON public.technicians FOR INSERT WITH CHECK (true);
CREATE POLICY "technicians_update_policy" ON public.technicians FOR UPDATE USING (true) WITH CHECK (true);
CREATE POLICY "technicians_delete_policy" ON public.technicians FOR DELETE USING (true);

ALTER TABLE public.tickets ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "tickets_select_policy" ON public.tickets;
DROP POLICY IF EXISTS "tickets_insert_policy" ON public.tickets;
DROP POLICY IF EXISTS "tickets_update_policy" ON public.tickets;
DROP POLICY IF EXISTS "tickets_delete_policy" ON public.tickets;
CREATE POLICY "tickets_select_policy" ON public.tickets FOR SELECT USING (true);
CREATE POLICY "tickets_insert_policy" ON public.tickets FOR INSERT WITH CHECK (true);
CREATE POLICY "tickets_update_policy" ON public.tickets FOR UPDATE USING (true) WITH CHECK (true);
CREATE POLICY "tickets_delete_policy" ON public.tickets FOR DELETE USING (true);

ALTER TABLE public.push_notifications ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "push_notifications_select_policy" ON public.push_notifications;
DROP POLICY IF EXISTS "push_notifications_insert_policy" ON public.push_notifications;
DROP POLICY IF EXISTS "push_notifications_update_policy" ON public.push_notifications;
DROP POLICY IF EXISTS "push_notifications_delete_policy" ON public.push_notifications;
CREATE POLICY "push_notifications_select_policy" ON public.push_notifications FOR SELECT USING (true);
CREATE POLICY "push_notifications_insert_policy" ON public.push_notifications FOR INSERT WITH CHECK (true);
CREATE POLICY "push_notifications_update_policy" ON public.push_notifications FOR UPDATE USING (true) WITH CHECK (true);
CREATE POLICY "push_notifications_delete_policy" ON public.push_notifications FOR DELETE USING (true);

ALTER TABLE public.line_webhook_logs ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "line_webhook_logs_select_policy" ON public.line_webhook_logs;
DROP POLICY IF EXISTS "line_webhook_logs_insert_policy" ON public.line_webhook_logs;
DROP POLICY IF EXISTS "line_webhook_logs_update_policy" ON public.line_webhook_logs;
DROP POLICY IF EXISTS "line_webhook_logs_delete_policy" ON public.line_webhook_logs;
CREATE POLICY "line_webhook_logs_select_policy" ON public.line_webhook_logs FOR SELECT USING (true);
CREATE POLICY "line_webhook_logs_insert_policy" ON public.line_webhook_logs FOR INSERT WITH CHECK (true);
CREATE POLICY "line_webhook_logs_update_policy" ON public.line_webhook_logs FOR UPDATE USING (true) WITH CHECK (true);
CREATE POLICY "line_webhook_logs_delete_policy" ON public.line_webhook_logs FOR DELETE USING (true);

-- ============================================================================
-- Storage Bucket & Policies (Public Access + Authenticated/Test Uploads)
-- ============================================================================

INSERT INTO storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
VALUES (
  'repair-attachments',
  'repair-attachments',
  true,
  5242880,
  ARRAY['image/webp', 'image/jpeg', 'image/png']
)
ON CONFLICT (id) DO UPDATE SET public = true;

DROP POLICY IF EXISTS "repair_attachments_public_select" ON storage.objects;
DROP POLICY IF EXISTS "repair_attachments_auth_insert" ON storage.objects;
DROP POLICY IF EXISTS "repair_attachments_anon_insert" ON storage.objects;
DROP POLICY IF EXISTS "repair_attachments_auth_update" ON storage.objects;
DROP POLICY IF EXISTS "repair_attachments_auth_delete" ON storage.objects;

CREATE POLICY "repair_attachments_public_select"
  ON storage.objects FOR SELECT TO public
  USING (bucket_id = 'repair-attachments');

CREATE POLICY "repair_attachments_auth_insert"
  ON storage.objects FOR INSERT TO authenticated
  WITH CHECK (bucket_id = 'repair-attachments');

CREATE POLICY "repair_attachments_anon_insert"
  ON storage.objects FOR INSERT TO anon
  WITH CHECK (bucket_id = 'repair-attachments');

CREATE POLICY "repair_attachments_auth_update"
  ON storage.objects FOR UPDATE TO authenticated, anon
  USING (bucket_id = 'repair-attachments')
  WITH CHECK (bucket_id = 'repair-attachments');

CREATE POLICY "repair_attachments_auth_delete"
  ON storage.objects FOR DELETE TO authenticated, anon
  USING (bucket_id = 'repair-attachments');

-- ============================================================================
-- Seed Reference & Sample Records
-- ============================================================================

INSERT INTO public.ticket_status (code, label_th, label_en, color_hex, sort_order, notify_line) VALUES
  ('new', 'รับแจ้งใหม่', 'New', '#2563EB', 1, true),
  ('assigned', 'มอบหมายช่างแล้ว', 'Assigned', '#7C3AED', 2, true),
  ('en_route', 'กำลังเดินทาง', 'En Route', '#D97706', 3, true),
  ('in_progress', 'กำลังซ่อมบำรุง', 'In Progress', '#0284C7', 4, true),
  ('completed', 'ซ่อมเสร็จสิ้น', 'Completed', '#16A34A', 5, true)
ON CONFLICT (code) DO NOTHING;

INSERT INTO public.technicians (id, code, full_name, phone, specialty, business_unit, line_user_id, current_lat, current_lng, is_available) VALUES
  ('11111111-1111-4111-8111-111111111101', 'TECH-01', 'สมชาย วัฒนากูล', '081-442-8901', 'ระบบไฟฟ้าและประปาอาคารชุด', 'condo', 'U_TECH_SOMCHAI_01', 13.7468, 100.5349, true),
  ('11111111-1111-4111-8111-111111111102', 'TECH-02', 'วิชัย รัตนโชติ', '089-773-2109', 'เครื่องปรับอากาศและเครื่องใช้ไฟฟ้า', 'appliance', 'U_TECH_WICHAI_02', 13.7305, 100.5698, true),
  ('11111111-1111-4111-8111-111111111103', 'TECH-03', 'นภา ศิริประเสริฐ', '086-991-5520', 'ตู้ควบคุม PLC และเครื่องจักรโรงงาน', 'factory', 'U_TECH_NAPA_03', 13.6682, 100.6041, false)
ON CONFLICT (code) DO NOTHING;

INSERT INTO public.tickets (
  ticket_no, title, description, business_unit, priority, status_code,
  customer_name, customer_phone, customer_line_id, location_address,
  lat, lng, technician_id, appointment_at, source
) VALUES
  ('TK-2026-0101', 'แอร์ห้องชุด 1804 น้ำหยดและมีน้ำแข็งเกาะ', 'ลูกบ้านแจ้งผ่าน LINE LIFF พบน้ำหยดจากคอยล์เย็นห้องนอนใหญ่และมีเสียงคอมเพรสเซอร์ดังผิดปกติ', 'condo', 'high', 'en_route', 'คุณพิมพ์ชนก อารีย์', '082-310-4412', 'U_CUST_PIM_881', 'อาคารชุด เดอะ ริทึ่ม อโศก ชั้น 18 ห้อง 1804', 13.7495, 100.5632, '11111111-1111-4111-8111-111111111101', NOW() + INTERVAL '45 minutes', 'line_liff'),
  ('TK-2026-0102', 'เครื่องซักผ้าฝาหน้าขึ้น Error E4 ไม่ระบายน้ำ', 'ลูกค้าศูนย์บริการแจ้งเครื่องซักผ้าหยุดทำงานกลางรอบซัก พร้อมแนบภาพหน้าจอ Error', 'appliance', 'normal', 'assigned', 'คุณธนกร พงษ์ไพบูลย์', '084-556-9012', 'U_CUST_THANA_402', 'หมู่บ้านอารียา เดอะคัลเลอร์ส ซอยสุขุมวิท 101/1', 13.6889, 100.6122, '11111111-1111-4111-8111-111111111102', NOW() + INTERVAL '2 hours', 'line_liff'),
  ('TK-2026-0103', 'ตู้ควบคุม Main PLC Line B อุณหภูมิสูงเกินเกณฑ์', 'ระบบเซ็นเซอร์แจ้งเตือนอุณหภูมิตู้ควบคุมมอเตอร์สายพานลำเลียง Line B สูง 68°C ต้องการช่างเข้าตรวจเช็กด่วน', 'factory', 'urgent', 'in_progress', 'บจก. ไทยพลาสติก แพคเกจจิ้ง (ฝ่ายผลิต)', '02-719-8840', 'U_CUST_FACTORY_09', 'นิคมอุตสาหกรรมบางพลี ซอย 4 โซน B', 13.5912, 100.7854, '11111111-1111-4111-8111-111111111103', NOW() + INTERVAL '15 minutes', 'web'),
  ('TK-2026-0104', 'คีย์การ์ดประตูล็อบบี้ Tower A อ่านบัตรช้า', 'ผู้อยู่อาศัยแจ้งระบบ Access Control ประตูทางเข้าหลักตอบสนองช้ากว่าปกติช่วงเช้า', 'condo', 'low', 'new', 'นิติบุคคลอาคารชุด ลุมพินี เพลส', '02-644-1200', 'U_CUST_LPN_011', 'พระราม 9 ซอย 3 Tower A ชั้น G', 13.7568, 100.5681, NULL, NOW() + INTERVAL '4 hours', 'line_liff')
ON CONFLICT (ticket_no) DO NOTHING;
`;
