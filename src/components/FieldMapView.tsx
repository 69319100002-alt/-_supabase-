import { useEffect, useMemo, useRef, useState } from 'react';
import L from 'leaflet';
import 'leaflet/dist/leaflet.css';
import {
  CheckCircle2,
  Compass,
  ExternalLink,
  Loader2,
  MapPin,
  Navigation,
  Phone,
  Play,
  Wrench,
} from 'lucide-react';
import {
  BUSINESS_UNIT_LABELS,
  Technician,
  Ticket,
  TicketStatusCode,
  TicketStatusItem,
} from '../types/service';
import {
  calculateHaversineKm,
  estimateEtaMinutes,
  formatThaiDateTime,
} from '../lib/serviceRepository';
import { SafeImage } from './SafeImage';

interface FieldMapViewProps {
  tickets: Ticket[];
  technicians: Technician[];
  statuses: TicketStatusItem[];
  selectedTicketId: string | null;
  updatingTicketId: string | null;
  onSelectTicketId: (id: string) => void;
  onUpdateTicket: (
    ticketId: string,
    updates: { status_code?: TicketStatusCode; technician_id?: string | null }
  ) => Promise<void>;
  onOpenDetailModal: (ticket: Ticket) => void;
}

export function FieldMapView({
  tickets,
  technicians,
  statuses,
  selectedTicketId,
  updatingTicketId,
  onSelectTicketId,
  onUpdateTicket,
  onOpenDetailModal,
}: FieldMapViewProps) {
  const mapContainerRef = useRef<HTMLDivElement | null>(null);
  const mapInstanceRef = useRef<L.Map | null>(null);
  const layerGroupRef = useRef<L.LayerGroup | null>(null);
  const [tileErrorCount, setTileErrorCount] = useState(0);

  const activeTickets = useMemo(() => {
    return tickets.filter((t) => t.status_code !== 'completed');
  }, [tickets]);

  const selectedTicket = useMemo(() => {
    return (
      tickets.find((t) => t.id === selectedTicketId) ??
      activeTickets[0] ??
      tickets[0] ??
      null
    );
  }, [tickets, activeTickets, selectedTicketId]);

  const assignedTech = useMemo(() => {
    if (!selectedTicket?.technician_id) return null;
    return technicians.find((tech) => tech.id === selectedTicket.technician_id) ?? null;
  }, [selectedTicket, technicians]);

  const nearestTechInfo = useMemo(() => {
    if (!selectedTicket) return null;
    const referenceTech = assignedTech ?? technicians[0] ?? null;
    if (!referenceTech) return null;
    const distanceKm = calculateHaversineKm(
      referenceTech.current_lat,
      referenceTech.current_lng,
      selectedTicket.lat,
      selectedTicket.lng
    );
    const etaMinutes = estimateEtaMinutes(distanceKm);
    return { tech: referenceTech, distanceKm, etaMinutes, isAssigned: Boolean(assignedTech) };
  }, [selectedTicket, assignedTech, technicians]);

  const statusMap = useMemo(() => {
    const map = new Map<string, TicketStatusItem>();
    statuses.forEach((s) => map.set(s.code, s));
    return map;
  }, [statuses]);

  // Initialize Leaflet Map once
  useEffect(() => {
    if (!mapContainerRef.current || mapInstanceRef.current) return;

    const map = L.map(mapContainerRef.current, {
      center: [13.7367, 100.5631],
      zoom: 12,
      zoomControl: true,
    });

    const tileLayer = L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', {
      attribution: '&copy; OpenStreetMap contributors',
      maxZoom: 19,
    });

    tileLayer.on('tileerror', () => {
      setTileErrorCount((prev) => prev + 1);
    });

    tileLayer.addTo(map);
    const group = L.layerGroup().addTo(map);

    mapInstanceRef.current = map;
    layerGroupRef.current = group;

    return () => {
      map.remove();
      mapInstanceRef.current = null;
      layerGroupRef.current = null;
    };
  }, []);

  // Sync markers and GPS route polyline
  useEffect(() => {
    const map = mapInstanceRef.current;
    const group = layerGroupRef.current;
    if (!map || !group) return;

    group.clearLayers();

    // Render Ticket Markers
    tickets.forEach((tk) => {
      const isSelected = selectedTicket?.id === tk.id;
      const st = statusMap.get(tk.status_code);
      const color = st?.color_hex ?? '#2563EB';

      const icon = L.divIcon({
        className: 'custom-ticket-pin',
        html: `<div style="
          display:flex;align-items:center;gap:4px;
          background:${isSelected ? '#0F172A' : '#FFFFFF'};
          color:${isSelected ? '#FFFFFF' : '#0F172A'};
          border:2px solid ${color};
          border-radius:8px;
          padding:3px 7px;
          font-size:11px;
          font-weight:600;
          white-space:nowrap;
          box-shadow:0 2px 8px rgba(15,23,42,0.18);
          transform:translate(-50%,-100%);
        ">
          <span style="width:7px;height:7px;border-radius:999px;background:${color};display:inline-block;"></span>
          <span>${tk.ticket_no}</span>
        </div>`,
        iconSize: [0, 0],
        iconAnchor: [0, 0],
      });

      const marker = L.marker([tk.lat, tk.lng], { icon });
      marker.on('click', () => {
        onSelectTicketId(tk.id);
      });
      marker.addTo(group);
    });

    // Render Technician GPS Markers
    technicians.forEach((tech) => {
      const isSelectedTech = assignedTech?.id === tech.id;
      const icon = L.divIcon({
        className: 'custom-tech-pin',
        html: `<div style="
          display:flex;align-items:center;gap:4px;
          background:${isSelectedTech ? '#0369A1' : '#334155'};
          color:#FFFFFF;
          border:2px solid #FFFFFF;
          border-radius:999px;
          padding:3px 8px;
          font-size:11px;
          font-weight:500;
          white-space:nowrap;
          box-shadow:0 2px 8px rgba(15,23,42,0.25);
          transform:translate(-50%,-50%);
        ">
          <span>ช่าง ${tech.full_name.split(' ')[0]}</span>
        </div>`,
        iconSize: [0, 0],
        iconAnchor: [0, 0],
      });

      const marker = L.marker([tech.current_lat, tech.current_lng], { icon });
      marker.bindTooltip(`${tech.code} · ${tech.full_name} (${tech.specialty})`);
      marker.addTo(group);
    });

    // Draw GPS Route Polyline between technician and selected ticket
    if (selectedTicket && nearestTechInfo) {
      const routeCoords: L.LatLngExpression[] = [
        [nearestTechInfo.tech.current_lat, nearestTechInfo.tech.current_lng],
        [selectedTicket.lat, selectedTicket.lng],
      ];

      L.polyline(routeCoords, {
        color: '#0284C7',
        weight: 3.5,
        dashArray: '8, 6',
        opacity: 0.9,
      }).addTo(group);

      const bounds = L.latLngBounds(routeCoords);
      map.fitBounds(bounds.pad(0.35), { maxZoom: 14, animate: true });
    }
  }, [tickets, technicians, selectedTicket, assignedTech, nearestTechInfo, statusMap, onSelectTicketId]);

  const googleMapsDirectionUrl = selectedTicket
    ? `https://www.google.com/maps/dir/?api=1&destination=${selectedTicket.lat},${selectedTicket.lng}`
    : 'https://www.google.com/maps';

  return (
    <div className="grid grid-cols-1 xl:grid-cols-12 gap-6 items-start">
      {/* Left: Interactive GPS Map Canvas & Selected Job Navigation Bar */}
      <div className="xl:col-span-8 space-y-4">
        <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
          <div className="px-5 py-3.5 border-b border-slate-200 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div>
              <h2 className="text-sm font-semibold text-slate-900">
                แผนที่นำทางช่างภาคสนาม (Field Service GPS Map View)
              </h2>
              <p className="text-xs text-slate-500">
                คลิกหมุดใบงานบนแผนที่เพื่อคำนวณระยะทาง เส้นทาง GPS และสั่งงานภาคสนาม
              </p>
            </div>

            {selectedTicket && (
              <a
                href={googleMapsDirectionUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium text-white bg-sky-700 hover:bg-sky-800 rounded-lg transition-colors whitespace-nowrap shrink-0"
              >
                <Navigation className="w-3.5 h-3.5" />
                <span>เปิดนำทาง Google Maps</span>
                <ExternalLink className="w-3 h-3" />
              </a>
            )}
          </div>

          {/* Map Viewport */}
          <div className="relative h-[440px] w-full bg-slate-100">
            <div ref={mapContainerRef} className="h-full w-full" />
            {tileErrorCount > 4 && (
              <div className="absolute bottom-3 left-3 z-10 bg-white/95 border border-slate-200 rounded-lg px-3 py-1.5 text-[11px] text-slate-600 shadow-sm">
                โหมดแผนที่พิกัด GPS (ไม่สามารถโหลดพื้นหลังแผนที่ภายนอกบางส่วนได้ แต่พิกัดและเส้นทางทำงานปกติ)
              </div>
            )}
          </div>

          {/* Active Navigation Telemetry Strip */}
          {selectedTicket && (
            <div className="p-4 bg-slate-50 border-t border-slate-200 grid grid-cols-1 md:grid-cols-3 gap-4 items-center">
              <div>
                <div className="text-[11px] text-slate-500 font-medium">ปลายทางที่เลือก</div>
                <div className="text-sm font-semibold text-slate-900 mt-0.5 line-clamp-1">
                  {selectedTicket.ticket_no} · {selectedTicket.title}
                </div>
                <div className="text-xs text-slate-500 line-clamp-1">
                  {selectedTicket.location_address}
                </div>
              </div>

              <div className="flex items-center gap-4">
                <div>
                  <div className="text-[11px] text-slate-500">ระยะทางโดยประมาณ</div>
                  <div className="text-base font-semibold text-slate-900 font-mono-tabular">
                    {nearestTechInfo ? `${nearestTechInfo.distanceKm} กม.` : '-'}
                  </div>
                </div>
                <div className="h-8 w-px bg-slate-200" />
                <div>
                  <div className="text-[11px] text-slate-500">เวลาเดินทาง (ETA)</div>
                  <div className="text-base font-semibold text-sky-700 font-mono-tabular">
                    {nearestTechInfo ? `~${nearestTechInfo.etaMinutes} นาที` : '-'}
                  </div>
                </div>
              </div>

              <div className="flex flex-wrap items-center md:justify-end gap-2">
                {selectedTicket.status_code !== 'en_route' &&
                  selectedTicket.status_code !== 'completed' && (
                    <button
                      type="button"
                      disabled={updatingTicketId === selectedTicket.id}
                      onClick={() =>
                        onUpdateTicket(selectedTicket.id, {
                          status_code: 'en_route',
                          technician_id:
                            selectedTicket.technician_id ?? nearestTechInfo?.tech.id ?? null,
                        })
                      }
                      className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium text-white bg-amber-600 hover:bg-amber-700 rounded-lg transition-colors disabled:opacity-50 cursor-pointer"
                    >
                      {updatingTicketId === selectedTicket.id ? (
                        <Loader2 className="w-3.5 h-3.5 animate-spin" />
                      ) : (
                        <Compass className="w-3.5 h-3.5" />
                      )}
                      <span>เริ่มเดินทาง</span>
                    </button>
                  )}

                {selectedTicket.status_code === 'en_route' && (
                  <button
                    type="button"
                    disabled={updatingTicketId === selectedTicket.id}
                    onClick={() =>
                      onUpdateTicket(selectedTicket.id, { status_code: 'in_progress' })
                    }
                    className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium text-white bg-sky-600 hover:bg-sky-700 rounded-lg transition-colors disabled:opacity-50 cursor-pointer"
                  >
                    {updatingTicketId === selectedTicket.id ? (
                      <Loader2 className="w-3.5 h-3.5 animate-spin" />
                    ) : (
                      <Play className="w-3.5 h-3.5" />
                    )}
                    <span>ถึงหน้างาน / เริ่มซ่อม</span>
                  </button>
                )}

                {selectedTicket.status_code !== 'completed' && (
                  <button
                    type="button"
                    disabled={updatingTicketId === selectedTicket.id}
                    onClick={() =>
                      onUpdateTicket(selectedTicket.id, { status_code: 'completed' })
                    }
                    className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium text-white bg-emerald-600 hover:bg-emerald-700 rounded-lg transition-colors disabled:opacity-50 cursor-pointer"
                  >
                    {updatingTicketId === selectedTicket.id ? (
                      <Loader2 className="w-3.5 h-3.5 animate-spin" />
                    ) : (
                      <CheckCircle2 className="w-3.5 h-3.5" />
                    )}
                    <span>ปิดงานซ่อม</span>
                  </button>
                )}
              </div>
            </div>
          )}
        </div>
      </div>

      {/* Right: Field Dispatch Queue & Selected Tech Card */}
      <div className="xl:col-span-4 space-y-4">
        {selectedTicket && nearestTechInfo && (
          <div className="bg-white border border-slate-200 rounded-xl p-4">
            <div className="text-xs font-medium text-slate-500 mb-3">
              {nearestTechInfo.isAssigned
                ? 'ช่างที่รับผิดชอบใบงานนี้'
                : 'แนะนำช่างที่อยู่ใกล้หน้างานที่สุด'}
            </div>
            <div className="flex items-center gap-3">
              <SafeImage
                src={nearestTechInfo.tech.avatar_url}
                alt={nearestTechInfo.tech.full_name}
                className="w-12 h-12 rounded-full object-cover border border-slate-200 shrink-0"
                fallbackLabel="ไม่มีภาพ"
                compact
              />
              <div className="min-w-0 flex-1">
                <div className="text-sm font-semibold text-slate-900 truncate">
                  {nearestTechInfo.tech.full_name}
                </div>
                <div className="text-xs text-slate-500 truncate">
                  {nearestTechInfo.tech.specialty}
                </div>
                <div className="flex items-center gap-2 text-[11px] text-slate-500 font-mono-tabular mt-1">
                  <Phone className="w-3 h-3" />
                  <span>{nearestTechInfo.tech.phone}</span>
                </div>
              </div>
            </div>

            {!nearestTechInfo.isAssigned && (
              <button
                type="button"
                disabled={updatingTicketId === selectedTicket.id}
                onClick={() =>
                  onUpdateTicket(selectedTicket.id, {
                    technician_id: nearestTechInfo.tech.id,
                    status_code: 'assigned',
                  })
                }
                className="mt-3 w-full inline-flex items-center justify-center gap-1.5 px-3 py-2 text-xs font-medium text-white bg-slate-900 hover:bg-slate-800 rounded-lg transition-colors cursor-pointer"
              >
                <Wrench className="w-3.5 h-3.5" />
                <span>มอบหมายงานให้ {nearestTechInfo.tech.full_name}</span>
              </button>
            )}
          </div>
        )}

        {/* Active Field Jobs List */}
        <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
          <div className="px-4 py-3 border-b border-slate-200 flex items-center justify-between">
            <h3 className="text-xs font-semibold text-slate-900">
              คิวงานภาคสนาม ({tickets.length})
            </h3>
            <span className="text-[11px] text-slate-500">เลือกเพื่อแสดงเส้นทาง GPS</span>
          </div>
          <div className="divide-y divide-slate-100 max-h-[380px] overflow-y-auto">
            {tickets.map((tk) => {
              const isSelected = selectedTicket?.id === tk.id;
              const st = statusMap.get(tk.status_code);
              return (
                <div
                  key={tk.id}
                  onClick={() => onSelectTicketId(tk.id)}
                  role="button"
                  tabIndex={0}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter' || e.key === ' ') onSelectTicketId(tk.id);
                  }}
                  className={`p-3.5 transition-colors cursor-pointer ${
                    isSelected ? 'bg-sky-50/70' : 'hover:bg-slate-50'
                  }`}
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-mono-tabular text-xs font-semibold text-slate-900">
                      {tk.ticket_no}
                    </span>
                    <span
                      style={{ color: st?.color_hex ?? '#475569' }}
                      className="text-[11px] font-semibold"
                    >
                      {st?.label_th ?? tk.status_code}
                    </span>
                  </div>
                  <div className="text-xs font-medium text-slate-800 mt-1 line-clamp-1">
                    {tk.title}
                  </div>
                  <div className="flex items-center justify-between gap-2 text-[11px] text-slate-500 mt-1">
                    <span className="inline-flex items-center gap-1 truncate">
                      <MapPin className="w-3 h-3 shrink-0" />
                      <span className="truncate">{tk.location_address}</span>
                    </span>
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        onOpenDetailModal(tk);
                      }}
                      className="text-sky-700 hover:underline shrink-0 cursor-pointer"
                    >
                      รายละเอียด
                    </button>
                  </div>
                  <div className="text-[11px] text-slate-400 mt-1 tabular-nums">
                    {BUSINESS_UNIT_LABELS[tk.business_unit].short} · นัดหมาย {formatThaiDateTime(tk.appointment_at)}
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      </div>
    </div>
  );
}
