import { useCallback, useEffect, useState } from 'react';
import {
  Bell,
  CheckCircle2,
  Database,
  LayoutDashboard,
  Loader2,
  MapPin,
  Menu,
  MessageSquarePlus,
  Plus,
  RefreshCw,
  X,
} from 'lucide-react';
import {
  DEFAULT_PUSH_NOTIFICATIONS,
  DEFAULT_TECHNICIANS,
  DEFAULT_TICKET_STATUSES,
  DEFAULT_TICKETS,
  DEFAULT_WEBHOOK_LOGS,
} from './data/seedData';
import { CompressedImageResult } from './lib/imageCompression';
import {
  buildAutoStatusMessage,
  createTicketInDb,
  deleteTicketInDb,
  dispatchLinePushMessage,
  loadWorkspaceData,
  saveNotificationInDb,
  saveWebhookLogInDb,
  seedSampleDataToSupabase,
  updateTicketInDb,
  uploadCompressedTicketImage,
} from './lib/serviceRepository';
import {
  BusinessFilter,
  BusinessUnit,
  LineWebhookLog,
  PriorityLevel,
  PushNotificationItem,
  SupabaseStatusInfo,
  Technician,
  Ticket,
  TicketSource,
  TicketStatusCode,
  TicketStatusItem,
} from './types/service';
import { OverviewDashboard } from './components/OverviewDashboard';
import { FieldMapView } from './components/FieldMapView';
import { LineLiffIntakeView } from './components/LineLiffIntakeView';
import { PushNotificationCenter } from './components/PushNotificationCenter';
import { DatabaseSetupView } from './components/DatabaseSetupView';
import { TicketDetailModal } from './components/TicketDetailModal';

type ActiveTab = 'overview' | 'field_map' | 'line_liff' | 'notifications' | 'database';

const NAV_ITEMS: { id: ActiveTab; label: string; icon: typeof LayoutDashboard }[] = [
  { id: 'overview', label: 'ภาพรวมระบบ', icon: LayoutDashboard },
  { id: 'field_map', label: 'แผนที่ GPS ภาคสนาม', icon: MapPin },
  { id: 'line_liff', label: 'แจ้งซ่อม LINE LIFF', icon: MessageSquarePlus },
  { id: 'notifications', label: 'แจ้งเตือนนัดหมาย', icon: Bell },
  { id: 'database', label: 'ฐานข้อมูล & SQL', icon: Database },
];

export default function App() {
  const [activeTab, setActiveTab] = useState<ActiveTab>('overview');
  const [mobileNavOpen, setMobileNavOpen] = useState(false);

  const [statuses, setStatuses] = useState<TicketStatusItem[]>(DEFAULT_TICKET_STATUSES);
  const [technicians, setTechnicians] = useState<Technician[]>(DEFAULT_TECHNICIANS);
  const [tickets, setTickets] = useState<Ticket[]>(DEFAULT_TICKETS);
  const [notifications, setNotifications] = useState<PushNotificationItem[]>(
    DEFAULT_PUSH_NOTIFICATIONS
  );
  const [webhookLogs, setWebhookLogs] = useState<LineWebhookLog[]>(DEFAULT_WEBHOOK_LOGS);

  const [dbStatus, setDbStatus] = useState<SupabaseStatusInfo>({
    connected: false,
    tablesReady: false,
    storageReady: false,
    mode: 'local_fallback',
    message: 'กำลังตรวจสอบการเชื่อมต่อ Supabase...',
    lastCheckedAt: new Date().toISOString(),
  });

  const [businessFilter, setBusinessFilter] = useState<BusinessFilter>('all');
  const [selectedMapTicketId, setSelectedMapTicketId] = useState<string | null>(
    DEFAULT_TICKETS[0]?.id ?? null
  );
  const [modalTicket, setModalTicket] = useState<Ticket | null>(null);

  const [isLoadingData, setIsLoadingData] = useState(true);
  const [isSeeding, setIsSeeding] = useState(false);
  const [updatingTicketId, setUpdatingTicketId] = useState<string | null>(null);
  const [toastMessage, setToastMessage] = useState<{ type: 'info' | 'error'; text: string } | null>(
    null
  );

  const showToast = useCallback((text: string, type: 'info' | 'error' = 'info') => {
    setToastMessage({ type, text });
    setTimeout(() => {
      setToastMessage((curr) => (curr?.text === text ? null : curr));
    }, 4500);
  }, []);

  const refreshWorkspace = useCallback(async () => {
    setIsLoadingData(true);
    try {
      const data = await loadWorkspaceData();
      setStatuses(data.statuses);
      setTechnicians(data.technicians);
      setTickets(data.tickets);
      setNotifications(data.notifications);
      setWebhookLogs(data.webhookLogs);
      setDbStatus(data.dbStatus);
      if (data.tickets.length > 0) {
        setSelectedMapTicketId((prev) => prev ?? data.tickets[0].id);
      }
    } finally {
      setIsLoadingData(false);
    }
  }, []);

  useEffect(() => {
    refreshWorkspace();
  }, [refreshWorkspace]);

  const handleSeedSampleData = async () => {
    setIsSeeding(true);
    try {
      const res = await seedSampleDataToSupabase();
      if (res.success) {
        await refreshWorkspace();
        showToast(res.message, 'info');
      } else {
        // Also ensure local sample data is present in memory for immediate testing
        setStatuses(DEFAULT_TICKET_STATUSES);
        setTechnicians(DEFAULT_TECHNICIANS);
        setTickets(DEFAULT_TICKETS);
        setNotifications(DEFAULT_PUSH_NOTIFICATIONS);
        setWebhookLogs(DEFAULT_WEBHOOK_LOGS);
        showToast(res.message, 'error');
      }
    } finally {
      setIsSeeding(false);
    }
  };

  const handleUpdateTicket = async (
    ticketId: string,
    updates: { status_code?: TicketStatusCode; technician_id?: string | null }
  ) => {
    const targetTicket = tickets.find((t) => t.id === ticketId);
    if (!targetTicket) return;

    setUpdatingTicketId(ticketId);
    try {
      const nextStatus = updates.status_code ?? targetTicket.status_code;
      const nextTechId =
        updates.technician_id !== undefined ? updates.technician_id : targetTicket.technician_id;

      await updateTicketInDb(ticketId, updates, dbStatus.tablesReady);

      const updatedTicket: Ticket = {
        ...targetTicket,
        ...updates,
        status_code: nextStatus,
        technician_id: nextTechId,
        updated_at: new Date().toISOString(),
      };

      setTickets((prev) => prev.map((t) => (t.id === ticketId ? updatedTicket : t)));
      setModalTicket((prev) => (prev?.id === ticketId ? updatedTicket : prev));

      // Automatically send LINE status update if status changed
      if (updates.status_code && updates.status_code !== targetTicket.status_code) {
        const tech = nextTechId ? technicians.find((x) => x.id === nextTechId) : null;
        const autoText = buildAutoStatusMessage(updatedTicket, nextStatus, tech?.full_name);
        const lineTarget = updatedTicket.customer_line_id || 'U_CUSTOMER_LINE';

        await dispatchLinePushMessage({
          to: lineTarget,
          message: autoText,
          ticketNo: updatedTicket.ticket_no,
          statusLabel: nextStatus,
        });

        const logEntry = await saveWebhookLogInDb(
          {
            event_type: `status.updated.${nextStatus}`,
            line_user_id: lineTarget,
            ticket_id: updatedTicket.id,
            payload: {
              ticket_no: updatedTicket.ticket_no,
              previous_status: targetTicket.status_code,
              new_status: nextStatus,
              technician: tech?.full_name ?? null,
            },
            auto_reply_text: autoText,
          },
          dbStatus.tablesReady
        );
        setWebhookLogs((prev) => [logEntry, ...prev]);

        const notifEntry = await saveNotificationInDb(
          {
            ticket_id: updatedTicket.id,
            channel: 'line_customer',
            recipient_name: updatedTicket.customer_name,
            recipient_id: lineTarget,
            message: autoText,
            scheduled_for: new Date().toISOString(),
            status: 'sent',
          },
          dbStatus.tablesReady
        );
        setNotifications((prev) => [notifEntry, ...prev]);

        showToast(`อัปเดต ${updatedTicket.ticket_no} และส่งแจ้งเตือนกลับ LINE ลูกค้าแล้ว`);
      } else {
        showToast(`บันทึกการเปลี่ยนแปลงใบงาน ${updatedTicket.ticket_no} สำเร็จ`);
      }
    } finally {
      setUpdatingTicketId(null);
    }
  };

  const handleCreateTicket = async (input: {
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
  }): Promise<{ success: boolean; ticketNo?: string; warning?: string }> => {
    let imageUrl: string | null = null;
    let imageMeta = null;
    let uploadWarning: string | undefined;

    if (input.compressedImage) {
      const uploaded = await uploadCompressedTicketImage(
        input.compressedImage.compressedFile,
        input.compressedImage.dataUrlPreview,
        input.compressedImage.meta
      );
      imageUrl = uploaded.imageUrl;
      imageMeta = uploaded.meta;
      uploadWarning = uploaded.warning;
    }

    const ticketNo = `TK-${new Date().getFullYear()}-${String(
      Math.floor(1000 + Math.random() * 9000)
    )}`;
    const initialStatus: TicketStatusCode = input.technician_id ? 'assigned' : 'new';

    const { ticket } = await createTicketInDb(
      {
        ticket_no: ticketNo,
        title: input.title,
        description: input.description,
        business_unit: input.business_unit,
        priority: input.priority,
        status_code: initialStatus,
        customer_name: input.customer_name,
        customer_phone: input.customer_phone,
        customer_line_id: input.customer_line_id || null,
        location_address: input.location_address,
        lat: input.lat,
        lng: input.lng,
        technician_id: input.technician_id,
        appointment_at: input.appointment_at,
        image_url: imageUrl,
        image_meta: imageMeta,
        source: input.source,
      },
      dbStatus.tablesReady
    );

    setTickets((prev) => [ticket, ...prev]);
    setSelectedMapTicketId(ticket.id);

    const assignedTech = input.technician_id
      ? technicians.find((t) => t.id === input.technician_id)
      : null;

    const customerReply = buildAutoStatusMessage(
      ticket,
      initialStatus,
      assignedTech?.full_name
    );

    if (input.source === 'line_liff' || input.customer_line_id) {
      await dispatchLinePushMessage({
        to: input.customer_line_id || 'U_CUSTOMER_LIFF',
        message: customerReply,
        ticketNo: ticket.ticket_no,
        statusLabel: initialStatus,
      });
    }

    const logItem = await saveWebhookLogInDb(
      {
        event_type:
          input.source === 'line_liff' ? 'liff.ticket.created' : 'web.ticket.created',
        line_user_id: input.customer_line_id || null,
        ticket_id: ticket.id,
        payload: {
          ticket_no: ticket.ticket_no,
          business_unit: ticket.business_unit,
          gps: { lat: ticket.lat, lng: ticket.lng },
          assigned_technician: assignedTech?.full_name ?? null,
        },
        auto_reply_text: customerReply,
      },
      dbStatus.tablesReady
    );
    setWebhookLogs((prev) => [logItem, ...prev]);

    if (assignedTech) {
      const techNotif = await saveNotificationInDb(
        {
          ticket_id: ticket.id,
          channel: 'tech_app',
          recipient_name: `ช่าง ${assignedTech.full_name} (${assignedTech.code})`,
          recipient_id: assignedTech.line_user_id,
          message: `งานใหม่ ${ticket.ticket_no}: ${ticket.title} ณ ${ticket.location_address}`,
          scheduled_for: ticket.appointment_at ?? new Date().toISOString(),
          status: 'sent',
        },
        dbStatus.tablesReady
      );
      setNotifications((prev) => [techNotif, ...prev]);
    }

    showToast(`สร้างใบงาน ${ticket.ticket_no} เรียบร้อยแล้ว`);
    return { success: true, ticketNo: ticket.ticket_no, warning: uploadWarning };
  };

  const handleDeleteTicket = async (ticketId: string) => {
    const target = tickets.find((t) => t.id === ticketId);
    await deleteTicketInDb(ticketId, dbStatus.tablesReady);
    setTickets((prev) => prev.filter((t) => t.id !== ticketId));
    if (selectedMapTicketId === ticketId) {
      const remaining = tickets.filter((t) => t.id !== ticketId);
      setSelectedMapTicketId(remaining[0]?.id ?? null);
    }
    showToast(`ลบใบงาน ${target?.ticket_no ?? ''} ออกจากระบบแล้ว`);
  };

  const handleDispatchNotification = async (input: {
    ticket_id: string | null;
    channel: 'line_customer' | 'tech_app';
    recipient_name: string;
    recipient_id: string;
    message: string;
    scheduled_for: string;
  }) => {
    const pushRes = await dispatchLinePushMessage({
      to: input.recipient_id,
      message: input.message,
    });

    const saved = await saveNotificationInDb(
      {
        ticket_id: input.ticket_id,
        channel: input.channel,
        recipient_name: input.recipient_name,
        recipient_id: input.recipient_id,
        message: input.message,
        scheduled_for: input.scheduled_for,
        status: pushRes.delivered ? 'sent' : 'failed',
      },
      dbStatus.tablesReady
    );

    setNotifications((prev) => [saved, ...prev]);
    showToast(`ส่งแจ้งเตือนไปยัง ${input.recipient_name} เรียบร้อยแล้ว`);
    return { delivered: pushRes.delivered, mode: pushRes.mode };
  };

  const currentTabLabel = NAV_ITEMS.find((n) => n.id === activeTab)?.label ?? '';

  return (
    <div className="min-h-screen flex bg-slate-50 text-slate-900">
      {/* Desktop Sidebar (248px) */}
      <aside className="hidden lg:flex lg:flex-col lg:w-64 lg:shrink-0 bg-white border-r border-slate-200 sticky top-0 h-screen">
        <div className="h-16 px-5 border-b border-slate-200 flex items-center">
          <span className="text-lg font-bold tracking-tight text-slate-900 whitespace-nowrap">
            ServiceFlow FieldOps
          </span>
        </div>

        <nav className="flex-1 p-3 space-y-1 overflow-y-auto" aria-label="เมนูหลัก">
          {NAV_ITEMS.map((item) => {
            const Icon = item.icon;
            const isActive = activeTab === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => setActiveTab(item.id)}
                className={`w-full flex items-center gap-3 px-3.5 py-2.5 text-sm font-medium rounded-lg transition-colors whitespace-nowrap cursor-pointer ${
                  isActive
                    ? 'bg-slate-900 text-white'
                    : 'text-slate-600 hover:text-slate-900 hover:bg-slate-100'
                }`}
              >
                <Icon className="w-4 h-4 shrink-0" />
                <span>{item.label}</span>
              </button>
            );
          })}
        </nav>

        {/* Quiet Supabase Status Summary */}
        <div className="p-4 border-t border-slate-200 text-xs space-y-2">
          <div className="font-medium text-slate-700">สถานะฐานข้อมูล</div>
          <div className="text-[11px] text-slate-500 leading-snug">
            {dbStatus.tablesReady
              ? 'เชื่อมต่อ Supabase พร้อมใช้งาน'
              : 'โหมดทดสอบ (รอการรัน SQL ใน Supabase)'}
          </div>
          {!dbStatus.tablesReady && (
            <button
              type="button"
              onClick={() => setActiveTab('database')}
              className="text-xs font-medium text-sky-700 hover:underline cursor-pointer"
            >
              เปิดคู่มือและโค้ด SQL
            </button>
          )}
        </div>
      </aside>

      {/* Mobile Drawer Navigation */}
      {mobileNavOpen && (
        <div className="fixed inset-0 z-50 lg:hidden flex">
          <div
            className="fixed inset-0 bg-slate-900/50"
            onClick={() => setMobileNavOpen(false)}
          />
          <aside className="relative z-10 w-64 bg-white h-full border-r border-slate-200 flex flex-col">
            <div className="h-14 px-4 border-b border-slate-200 flex items-center justify-between">
              <span className="text-base font-bold text-slate-900">ServiceFlow FieldOps</span>
              <button
                type="button"
                onClick={() => setMobileNavOpen(false)}
                aria-label="ปิดเมนู"
                className="p-1.5 text-slate-500 hover:bg-slate-100 rounded-lg"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            <nav className="p-3 space-y-1">
              {NAV_ITEMS.map((item) => {
                const Icon = item.icon;
                const isActive = activeTab === item.id;
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => {
                      setActiveTab(item.id);
                      setMobileNavOpen(false);
                    }}
                    className={`w-full flex items-center gap-3 px-3.5 py-2.5 text-sm font-medium rounded-lg transition-colors ${
                      isActive ? 'bg-slate-900 text-white' : 'text-slate-600 hover:bg-slate-100'
                    }`}
                  >
                    <Icon className="w-4 h-4 shrink-0" />
                    <span>{item.label}</span>
                  </button>
                );
              })}
            </nav>
          </aside>
        </div>
      )}

      {/* Main Content Area */}
      <div className="flex-1 min-w-0 flex flex-col">
        {/* Top Bar Contract */}
        <header className="h-16 bg-white border-b border-slate-200 px-4 sm:px-6 flex items-center justify-between gap-4 sticky top-0 z-30">
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              onClick={() => setMobileNavOpen(true)}
              aria-label="เปิดเมนู"
              className="lg:hidden p-2 text-slate-600 hover:bg-slate-100 rounded-lg"
            >
              <Menu className="w-5 h-5" />
            </button>

            <div className="flex items-center gap-2 text-sm truncate">
              <span className="text-slate-400 hidden sm:inline">Helpdesk & Field Service</span>
              <span className="text-slate-300 hidden sm:inline">/</span>
              <h1 className="font-semibold text-slate-900 truncate">{currentTabLabel}</h1>
            </div>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              disabled={isLoadingData}
              onClick={refreshWorkspace}
              title="ซิงค์ข้อมูลจาก Supabase"
              className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium text-slate-700 bg-slate-100 hover:bg-slate-200 rounded-lg transition-colors disabled:opacity-50 whitespace-nowrap shrink-0 cursor-pointer"
            >
              {isLoadingData ? (
                <Loader2 className="w-3.5 h-3.5 animate-spin" />
              ) : (
                <RefreshCw className="w-3.5 h-3.5" />
              )}
              <span className="hidden sm:inline">รีเฟรชข้อมูล</span>
            </button>

            <button
              type="button"
              onClick={() => setActiveTab('line_liff')}
              className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-medium text-white bg-slate-900 hover:bg-slate-800 rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              <Plus className="w-3.5 h-3.5" />
              <span>แจ้งซ่อมใหม่</span>
            </button>
          </div>
        </header>

        {/* Non-Blocking Toast Feedback */}
        {toastMessage && (
          <div className="fixed bottom-5 right-5 z-50 max-w-md bg-slate-900 text-white px-4 py-3 rounded-xl shadow-lg border border-slate-700 flex items-center gap-2.5 text-xs">
            <CheckCircle2
              className={`w-4 h-4 shrink-0 ${
                toastMessage.type === 'error' ? 'text-amber-400' : 'text-emerald-400'
              }`}
            />
            <span>{toastMessage.text}</span>
          </div>
        )}

        {/* Viewport Body */}
        <main className="flex-1 p-4 sm:p-6 max-w-[1440px] w-full mx-auto">
          {activeTab === 'overview' && (
            <OverviewDashboard
              tickets={tickets}
              technicians={technicians}
              statuses={statuses}
              businessFilter={businessFilter}
              onChangeBusinessFilter={setBusinessFilter}
              isLoading={isLoadingData}
              updatingTicketId={updatingTicketId}
              onSelectTicket={(tk) => setModalTicket(tk)}
              onUpdateStatus={(ticketId, newStatus) =>
                handleUpdateTicket(ticketId, { status_code: newStatus })
              }
              onNavigateTab={(tab) => setActiveTab(tab)}
              onFocusTicketOnMap={(ticketId) => {
                setSelectedMapTicketId(ticketId);
                setActiveTab('field_map');
              }}
            />
          )}

          {activeTab === 'field_map' && (
            <FieldMapView
              tickets={tickets}
              technicians={technicians}
              statuses={statuses}
              selectedTicketId={selectedMapTicketId}
              updatingTicketId={updatingTicketId}
              onSelectTicketId={(id) => setSelectedMapTicketId(id)}
              onUpdateTicket={handleUpdateTicket}
              onOpenDetailModal={(tk) => setModalTicket(tk)}
            />
          )}

          {activeTab === 'line_liff' && (
            <LineLiffIntakeView
              technicians={technicians}
              webhookLogs={webhookLogs}
              onCreateTicket={handleCreateTicket}
            />
          )}

          {activeTab === 'notifications' && (
            <PushNotificationCenter
              tickets={tickets}
              technicians={technicians}
              notifications={notifications}
              onDispatchNotification={handleDispatchNotification}
            />
          )}

          {activeTab === 'database' && (
            <DatabaseSetupView
              dbStatus={dbStatus}
              isChecking={isLoadingData}
              isSeeding={isSeeding}
              onRecheckConnection={refreshWorkspace}
              onSeedSampleData={handleSeedSampleData}
            />
          )}
        </main>
      </div>

      {/* Ticket Detail & Action Modal */}
      <TicketDetailModal
        ticket={modalTicket}
        technicians={technicians}
        statuses={statuses}
        onClose={() => setModalTicket(null)}
        onUpdateTicket={handleUpdateTicket}
        onDeleteTicket={handleDeleteTicket}
        onOpenOnMap={(ticketId) => {
          setSelectedMapTicketId(ticketId);
          setActiveTab('field_map');
        }}
      />
    </div>
  );
}
