import { useState } from 'react';
import {
  Check,
  Copy,
  Database,
  Download,
  HardDrive,
  Loader2,
  RefreshCw,
  ShieldCheck,
  Sparkles,
} from 'lucide-react';
import { SUPABASE_ANON_KEY, SUPABASE_URL } from '../config.js';
import { STORAGE_BUCKET, SUPABASE_SQL_SCRIPT } from '../lib/supabaseClient';
import { SupabaseStatusInfo } from '../types/service';

interface DatabaseSetupViewProps {
  dbStatus: SupabaseStatusInfo;
  isChecking: boolean;
  isSeeding: boolean;
  onRecheckConnection: () => Promise<void>;
  onSeedSampleData: () => Promise<void>;
}

export function DatabaseSetupView({
  dbStatus,
  isChecking,
  isSeeding,
  onRecheckConnection,
  onSeedSampleData,
}: DatabaseSetupViewProps) {
  const [copied, setCopied] = useState(false);

  const handleCopySql = async () => {
    try {
      await navigator.clipboard.writeText(SUPABASE_SQL_SCRIPT);
      setCopied(true);
      setTimeout(() => setCopied(false), 2500);
    } catch {
      // Fallback ignored
    }
  };

  const handleDownloadSql = () => {
    const blob = new Blob([SUPABASE_SQL_SCRIPT], { type: 'text/sql;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = 'supabase_field_service_setup.sql';
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
  };

  return (
    <div className="space-y-6">
      {/* Connection Status & Seed Controls */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
        <div className="bg-white border border-slate-200 rounded-xl p-5">
          <div className="flex items-center justify-between">
            <span className="text-xs font-medium text-slate-500">การเชื่อมต่อ Supabase API</span>
            <Database className="w-4 h-4 text-slate-400" />
          </div>
          <div className="mt-2 text-base font-semibold text-slate-900">
            {dbStatus.connected ? 'เชื่อมต่อสำเร็จ' : 'ยังไม่เชื่อมต่อ'}
          </div>
          <p className="text-xs text-slate-500 mt-1 font-mono-tabular break-all">
            {SUPABASE_URL}
          </p>
          <p className="text-[11px] text-slate-400 mt-1 font-mono-tabular truncate">
            Key: {SUPABASE_ANON_KEY.slice(0, 22)}...
          </p>
        </div>

        <div className="bg-white border border-slate-200 rounded-xl p-5">
          <div className="flex items-center justify-between">
            <span className="text-xs font-medium text-slate-500">สถานะตารางและ RLS Policies</span>
            <ShieldCheck className="w-4 h-4 text-slate-400" />
          </div>
          <div
            className={`mt-2 text-base font-semibold ${
              dbStatus.tablesReady ? 'text-emerald-700' : 'text-amber-700'
            }`}
          >
            {dbStatus.tablesReady
              ? 'พร้อมใช้งาน (5 ตารางหลัก)'
              : 'รอการรัน SQL สร้างตาราง'}
          </div>
          <p className="text-xs text-slate-500 mt-1">{dbStatus.message}</p>
        </div>

        <div className="bg-white border border-slate-200 rounded-xl p-5">
          <div className="flex items-center justify-between">
            <span className="text-xs font-medium text-slate-500">Storage Bucket รูปภาพ</span>
            <HardDrive className="w-4 h-4 text-slate-400" />
          </div>
          <div
            className={`mt-2 text-base font-semibold ${
              dbStatus.storageReady ? 'text-emerald-700' : 'text-amber-700'
            }`}
          >
            {dbStatus.storageReady
              ? `พร้อมใช้งาน (${STORAGE_BUCKET})`
              : `ยังไม่พบ Bucket "${STORAGE_BUCKET}"`}
          </div>
          <p className="text-xs text-slate-500 mt-1">
            เปิด Public Access และกำหนด Policy สำหรับการอัปโหลดภาพที่บีบอัดแล้ว
          </p>
        </div>
      </div>

      {/* Action Toolbar */}
      <div className="bg-white border border-slate-200 rounded-xl p-5 flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div>
          <h3 className="text-sm font-semibold text-slate-900">
            ฟังก์ชันสร้างข้อมูลตัวอย่างและตรวจสอบโครงสร้างฐานข้อมูล
          </h3>
          <p className="text-xs text-slate-500 mt-0.5">
            1) คัดลอกสคริปต์ SQL ด้านล่างไปรันครั้งเดียวใน Supabase SQL Editor เพื่อสร้างตาราง RLS และ Storage
            2) กดปุ่มตรวจสอบการเชื่อมต่อหรือเพิ่มข้อมูลตัวอย่างได้ทันที
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          <button
            type="button"
            disabled={isChecking}
            onClick={onRecheckConnection}
            className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-medium text-slate-700 bg-slate-100 hover:bg-slate-200 rounded-lg transition-colors disabled:opacity-50 whitespace-nowrap cursor-pointer"
          >
            {isChecking ? (
              <Loader2 className="w-3.5 h-3.5 animate-spin" />
            ) : (
              <RefreshCw className="w-3.5 h-3.5" />
            )}
            <span>ตรวจสอบสถานะ Supabase</span>
          </button>

          <button
            type="button"
            disabled={isSeeding}
            onClick={onSeedSampleData}
            className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-medium text-white bg-slate-900 hover:bg-slate-800 rounded-lg transition-colors disabled:opacity-50 whitespace-nowrap cursor-pointer"
          >
            {isSeeding ? (
              <Loader2 className="w-3.5 h-3.5 animate-spin" />
            ) : (
              <Sparkles className="w-3.5 h-3.5" />
            )}
            <span>เพิ่มข้อมูลตัวอย่าง (Seed Data)</span>
          </button>
        </div>
      </div>

      {/* Complete One-Shot SQL Viewer */}
      <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
        <div className="px-5 py-3.5 border-b border-slate-200 flex flex-col sm:flex-row sm:items-center justify-between gap-3 bg-slate-50">
          <div>
            <h3 className="text-sm font-semibold text-slate-900">
              สคริปต์ SQL ฉบับสมบูรณ์ (รันทีเดียวจบใน Supabase SQL Editor)
            </h3>
            <p className="text-xs text-slate-500">
              รวมตาราง ticket_status, technicians, tickets, push_notifications, line_webhook_logs + Enable RLS + 4 Policies ต่อตาราง + Storage Bucket + ข้อมูลตัวอย่าง
            </p>
          </div>
          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={handleCopySql}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-slate-700 bg-white border border-slate-200 hover:bg-slate-100 rounded-lg transition-colors cursor-pointer"
            >
              {copied ? <Check className="w-3.5 h-3.5 text-emerald-600" /> : <Copy className="w-3.5 h-3.5" />}
              <span>{copied ? 'คัดลอกแล้ว' : 'คัดลอก SQL'}</span>
            </button>
            <button
              type="button"
              onClick={handleDownloadSql}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-white bg-sky-700 hover:bg-sky-800 rounded-lg transition-colors cursor-pointer"
            >
              <Download className="w-3.5 h-3.5" />
              <span>ดาวน์โหลด .sql</span>
            </button>
          </div>
        </div>

        <pre className="p-5 text-xs leading-relaxed text-slate-100 bg-slate-950 overflow-x-auto max-h-[520px] font-mono-tabular">
          <code>{SUPABASE_SQL_SCRIPT}</code>
        </pre>
      </div>
    </div>
  );
}
