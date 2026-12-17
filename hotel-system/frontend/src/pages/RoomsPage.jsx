import React, { useState, useEffect, useContext } from 'react';
import { AuthContext } from '../contexts/AuthContext';
import api from '../services/api';
import {
  DoorOpen, Plus, Edit2, Trash2, X, Loader2,
  BedDouble, RefreshCw, CheckCircle2, AlertCircle, Clock, Wrench, Sparkles, Wand2
} from 'lucide-react';
import CheckInModal from '../components/CheckInModal';
import CheckOutModal from '../components/CheckOutModal';
import RecordNote from '../components/RecordNote';
import EmptyState from '../components/EmptyState';

const STATUS_OPTIONS = [
  { value: 'available', label: 'Phòng trống', cls: 'badge-success' },
  { value: 'occupied', label: 'Đang có khách', cls: 'badge-danger' },
  { value: 'cleaning', label: 'Đang dọn dẹp', cls: 'badge-warning' },
  { value: 'maintenance', label: 'Bảo trì', cls: 'badge-surface' },
];

const ROOM_TYPES = ['single', 'double', 'triple', 'suite', 'vip'];

const EMPTY_FORM = {
  room_number: '', floor: 1, type: 'single',
  base_price: '', hourly_base_price: '', hourly_extra_price: '',
};

function RoomModal({ room, onClose, onSaved, branchId }) {
  const [form, setForm] = useState(
    room
      ? { room_number: room.room_number, floor: room.floor, type: room.type, base_price: room.base_price, hourly_base_price: room.hourly_base_price, hourly_extra_price: room.hourly_extra_price }
      : EMPTY_FORM
  );
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  const set = (k, v) => setForm((f) => ({ ...f, [k]: v }));

  const handleSubmit = async () => {
    // 1. Kiểm tra rỗng cho các trường bắt buộc
    if (!form.room_number) { setError('Số phòng không được để trống'); return; }
    if (form.floor === undefined || form.floor === null || form.floor === '') { setError('Số tầng không được để trống'); return; }
    if (!form.base_price) { setError('Giá thuê theo ngày không được để trống'); return; }
    if (!form.hourly_base_price) { setError('Giá giờ đầu không được để trống'); return; }
    if (!form.hourly_extra_price) { setError('Giá giờ thêm không được để trống'); return; }

    // 2. Chuyển đổi sang số để kiểm tra giá trị
    const roomNum = Number(form.room_number);
    const floorNum = Number(form.floor);
    const basePrice = Number(form.base_price);
    const hourlyBasePrice = Number(form.hourly_base_price);
    const hourlyExtraPrice = Number(form.hourly_extra_price);

    // 3. Kiểm tra giá trị hợp lệ và đưa ra cảnh báo
    if (isNaN(roomNum) || roomNum <= 0) { setError('Số phòng phải là số nguyên dương lớn hơn 0'); return; }
    if (isNaN(floorNum) || floorNum <= 0) { setError('Số tầng phải là số nguyên dương lớn hơn 0'); return; }
    if (isNaN(basePrice) || basePrice <= 0) { setError('Giá thuê theo ngày phải lớn hơn 0đ'); return; }
    if (isNaN(hourlyBasePrice) || hourlyBasePrice <= 0) { setError('Giá giờ đầu phải lớn hơn 0đ'); return; }
    if (isNaN(hourlyExtraPrice) || hourlyExtraPrice <= 0) { setError('Giá giờ thêm phải lớn hơn 0đ'); return; }

    setLoading(true); setError('');
    try {
      const payload = {
        room_number: form.room_number.toString(),
        floor: floorNum,
        type: form.type,
        base_price: basePrice,
        hourly_base_price: hourlyBasePrice,
        hourly_extra_price: hourlyExtraPrice
      };
      if (room) await api.put(`/rooms/${room.id}`, payload);
      else await api.post('/rooms', { branch_id: branchId, ...payload });
      onSaved(); onClose();
    } catch (err) {
      setError(err.response?.data?.message || 'Có lỗi xảy ra');
    } finally { setLoading(false); }
  };

  return (
    <div className="modal-overlay animate-fade-in">
      <div className="modal-panel max-w-lg overflow-y-auto animate-slide-up">
        <div className="flex items-center justify-between px-6 py-4 border-b border-surface-100">
          <h3 className="font-bold text-surface-900">{room ? 'Cập nhật phòng' : 'Thêm phòng mới'}</h3>
          <button onClick={onClose} className="p-1.5 rounded-lg hover:bg-surface-100 text-surface-400"><X size={18} /></button>
        </div>
        <div className="p-6 space-y-4">
          {error && (
            <div className="p-3 bg-danger-50 text-danger-600 text-sm rounded-lg border border-danger-100 flex items-center gap-2 animate-shake">
              <AlertCircle size={16} />
              <span>{error}</span>
            </div>
          )}
          <div className="grid grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-semibold text-surface-600 mb-1.5">Số phòng *</label>
              <input 
                className="input-field" 
                value={form.room_number} 
                onChange={(e) => {
                  // Chỉ cho phép nhập số
                  const val = e.target.value.replace(/\D/g, '');
                  set('room_number', val);
                }} 
                placeholder="101" 
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-surface-600 mb-1.5">Tầng *</label>
              <input 
                className="input-field" 
                type="text" 
                value={form.floor} 
                onChange={(e) => {
                  // Chỉ cho phép nhập số
                  const val = e.target.value.replace(/\D/g, '');
                  set('floor', val);
                }} 
                placeholder="1"
              />
            </div>
          </div>
          <div>
            <label className="block text-xs font-semibold text-surface-600 mb-1.5">Loại phòng</label>
            <select className="input-field" value={form.type} onChange={(e) => set('type', e.target.value)}>
              {ROOM_TYPES.map((t) => <option key={t} value={t} className="capitalize">{t}</option>)}
            </select>
          </div>
          <div className="grid grid-cols-3 gap-3">
            <div>
              <label className="block text-xs font-semibold text-surface-600 mb-1.5">Giá ngày (đ) *</label>
              <input 
                className="input-field" 
                type="text" 
                value={form.base_price} 
                onChange={(e) => {
                  const val = e.target.value.replace(/\D/g, '');
                  set('base_price', val);
                }} 
                placeholder="200000" 
              />
            </div>  
            <div>
              <label className="block text-xs font-semibold text-surface-600 mb-1.5">Giá giờ đầu (đ)</label>
              <input 
                className="input-field" 
                type="text" 
                value={form.hourly_base_price} 
                onChange={(e) => {
                  const val = e.target.value.replace(/\D/g, '');
                  set('hourly_base_price', val);
                }} 
                placeholder="60000" 
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-surface-600 mb-1.5">Giá giờ thêm (đ)</label>
              <input 
                className="input-field" 
                type="text" 
                value={form.hourly_extra_price} 
                onChange={(e) => {
                  const val = e.target.value.replace(/\D/g, '');
                  set('hourly_extra_price', val);
                }} 
                placeholder="20000" 
              />
            </div>
          </div>
        </div>
        <div className="px-6 py-4 border-t border-surface-100 flex justify-end gap-3">
          <button onClick={onClose} className="btn-secondary">Hủy</button>
          <button onClick={handleSubmit} disabled={loading} className="btn-primary flex items-center gap-2">
            {loading && <Loader2 size={14} className="animate-spin" />}
            {room ? 'Lưu' : 'Thêm phòng'}
          </button>
        </div>
      </div>
    </div>
  );
}

const formatVND = (n) => new Intl.NumberFormat('vi-VN').format(n ?? 0) + 'đ';

export default function RoomsPage() {
  const { user } = useContext(AuthContext);
  const [rooms, setRooms] = useState([]);
  const [loading, setLoading] = useState(true);
  const [modalRoom, setModalRoom] = useState(undefined);
  const [selectedOpRoom, setSelectedOpRoom] = useState(null);
  const [isCheckInOpen, setIsCheckInOpen] = useState(false);
  const [isCheckOutOpen, setIsCheckOutOpen] = useState(false);
  const [statusLoading, setStatusLoading] = useState(null);
  const [deleteLoading, setDeleteLoading] = useState(null);
  const [filterFloor, setFilterFloor] = useState('all');

  // AI Generator State
  const [showAiConsole, setShowAiConsole] = useState(false);
  const [aiCommand, setAiCommand] = useState('');
  const [aiLoading, setAiLoading] = useState(false);
  const [aiResult, setAiResult] = useState(null);
  const [aiError, setAiError] = useState('');

  const handleAiGenerate = async () => {
    if (!aiCommand.trim()) return;
    setAiLoading(true);
    setAiError('');
    setAiResult(null);
    try {
      const res = await api.post('/rooms/ai-generate', {
        branch_id: user.branch_id,
        command: aiCommand
      });
      if (res.data.success) {
        setAiResult(res.data.stats);
        setAiCommand('');
        fetchRooms();
      } else {
        setAiError(res.data.message || 'Có lỗi xảy ra');
      }
    } catch (err) {
      setAiError(err.response?.data?.message || 'Không thể giao tiếp với AI API.');
    } finally {
      setAiLoading(false);
    }
  };

  const fetchRooms = async () => {
    setLoading(true);
    try {
      const res = await api.get(`/rooms?branch_id=${user.branch_id}`);
      if (res.data.success) setRooms(res.data.data);
    } catch (err) { console.error(err); }
    finally { setLoading(false); }
  };

  useEffect(() => { fetchRooms(); }, [user]);

  const updateStatus = async (room, newStatus) => {
    if (room.status === newStatus) return;

    if (newStatus === 'occupied') {
      if (room.status !== 'available') {
        alert('Chỉ có thể check-in khi phòng đang trống');
        return;
      }
      setSelectedOpRoom(room);
      setIsCheckInOpen(true);
      return;
    }

    if (room.status === 'occupied') {
      if (newStatus === 'available') {
        setSelectedOpRoom(room);
        setIsCheckOutOpen(true);
      }
      return;
    }

    setStatusLoading(room.id);
    try {
      await api.patch(`/rooms/${room.id}/status`, { status: newStatus });
      fetchRooms();
    } catch (err) { console.error(err); }
    finally { setStatusLoading(null); }
  };

  const deleteRoom = async (room) => {
    if (!confirm(`Xóa phòng ${room.room_number}?`)) return;
    setDeleteLoading(room.id);
    try {
      await api.delete(`/rooms/${room.id}`);
      fetchRooms();
    } catch (err) { alert(err.response?.data?.message || 'Không thể xóa'); }
    finally { setDeleteLoading(null); }
  };

  const floors = [...new Set(rooms.map((r) => r.floor))].sort((a, b) => a - b);
  const displayed = filterFloor === 'all' ? rooms : rooms.filter((r) => r.floor === Number(filterFloor));

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2">
          <DoorOpen size={20} className="text-primary-600" />
          <h1 className="text-lg font-bold text-surface-900">Phòng & Giá</h1>
          <span className="badge badge-primary ml-1">{rooms.length} phòng</span>
        </div>
        <div className="flex items-center gap-2">
          <button onClick={fetchRooms} className="btn-secondary flex items-center gap-1.5 text-xs px-3 py-2" title="Làm mới">
            <RefreshCw size={13} />
          </button>
          <button
            onClick={() => { setShowAiConsole(!showAiConsole); setAiResult(null); setAiError(''); }}
            className={`flex items-center gap-1.5 text-xs px-3 py-2 ${showAiConsole ? 'btn-primary' : 'btn-secondary'}`}
          >
            <Sparkles size={13} />
            Trình Tạo Phòng AI
          </button>
          <button onClick={() => setModalRoom(null)} className="btn-primary flex items-center gap-2">
            <Plus size={15} />
            Thêm phòng
          </button>
        </div>
      </div>
 
      {/* AI command console panel */}
      {showAiConsole && (
        <div className="card p-6 animate-slide-up space-y-4">
          <div className="flex items-start justify-between">
            <div className="space-y-1">
              <h3 className="text-sm font-bold text-surface-900 flex items-center gap-2">
                <Wand2 size={15} className="text-primary-600" />
                Trình tạo phòng hàng loạt bằng AI
              </h3>
              <p className="text-xs text-surface-500">Nhập yêu cầu bằng tiếng Việt (ví dụ: tạo 5 phòng vip ở tầng 2) để tự động tạo nhiều phòng cùng một lúc.</p>
            </div>
            <button onClick={() => { setShowAiConsole(false); setAiResult(null); setAiError(''); }} className="p-1.5 rounded-lg hover:bg-surface-100 text-surface-400">
              <X size={15} />
            </button>
          </div>
 
          <div className="space-y-3">
            <div className="relative">
              <textarea
                className="input-field min-h-[85px] pr-24 py-3"
                placeholder="Ví dụ: Tạo cho tôi 20 tầng, 10 tầng đầu mỗi tầng 10 phòng thường, 10 tầng sau mỗi tầng 5 phòng vip..."
                value={aiCommand}
                onChange={(e) => setAiCommand(e.target.value)}
                disabled={aiLoading}
              />
              <button
                onClick={handleAiGenerate}
                disabled={aiLoading || !aiCommand.trim()}
                className="absolute bottom-3 right-3 flex items-center gap-1.5 px-3.5 py-1.5 bg-primary-600 hover:bg-primary-700 text-white rounded-lg text-xs font-semibold disabled:opacity-50 disabled:cursor-not-allowed transition-all shadow-sm"
              >
                {aiLoading ? (
                  <Loader2 size={13} className="animate-spin" />
                ) : (
                  <Sparkles size={13} />
                )}
                Tạo Ngay
              </button>
            </div>
 
            {/* Quick templates */}
            <div className="flex flex-wrap items-center gap-2">
              <span className="text-[10px] uppercase font-bold text-surface-400 tracking-wider">Mẫu nhanh:</span>
              <button
                onClick={() => setAiCommand('Tạo nhanh khách sạn 5 tầng, mỗi tầng 10 phòng thường')}
                className="text-[11px] bg-surface-100 text-surface-600 hover:bg-surface-200 px-2.5 py-1 rounded-lg border border-surface-200 transition-colors"
              >
                Khách sạn 5 tầng thường
              </button>
              <button
                onClick={() => setAiCommand('Tạo cho tôi 20 tầng, 10 tầng đầu thì mỗi tầng 10 phòng thường, 10 tầng sau mỗi tầng 5 phòng vip')}
                className="text-[11px] bg-surface-100 text-surface-600 hover:bg-surface-200 px-2.5 py-1 rounded-lg border border-surface-200 transition-colors"
              >
                Khách sạn 20 tầng VIP
              </button>
              <button
                onClick={() => setAiCommand('Tạo 3 phòng vip ở tầng 5')}
                className="text-[11px] bg-surface-100 text-surface-600 hover:bg-surface-200 px-2.5 py-1 rounded-lg border border-surface-200 transition-colors"
              >
                3 phòng VIP ở tầng 5
              </button>
            </div>
 
            {/* Status Feedback */}
            {aiError && (
              <div className="p-3 bg-danger-50 text-danger-600 text-xs rounded-xl border border-danger-100 flex items-center gap-2">
                <AlertCircle size={14} />
                {aiError}
              </div>
            )}
 
            {aiResult && (
              <div className="p-4 bg-success-50/70 border border-success-200/50 rounded-xl space-y-2 animate-fade-in text-xs text-success-800">
                <div className="flex items-center gap-2 font-bold text-success-900">
                  <CheckCircle2 size={16} className="text-success-600" />
                  Đã hoàn thành tạo phòng hàng loạt!
                </div>
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 pt-1 text-center font-semibold">
                  <div className="bg-white/60 p-2 rounded-lg border border-success-100">
                    <span className="block text-[10px] text-success-500 uppercase tracking-wide">Tổng số tầng</span>
                    <span className="text-sm text-success-900 font-mono font-bold">{aiResult.totalFloors}</span>
                  </div>
                  <div className="bg-white/60 p-2 rounded-lg border border-success-100">
                    <span className="block text-[10px] text-success-500 uppercase tracking-wide">Yêu cầu tạo</span>
                    <span className="text-sm text-success-900 font-mono font-bold">{aiResult.roomsRequested}</span>
                  </div>
                  <div className="bg-white/60 p-2 rounded-lg border border-success-100">
                    <span className="block text-[10px] text-success-500 uppercase tracking-wide">Đã tạo mới</span>
                    <span className="text-sm text-success-900 font-mono font-bold">{aiResult.roomsCreated}</span>
                  </div>
                  <div className="bg-white/60 p-2 rounded-lg border border-success-100">
                    <span className="block text-[10px] text-success-500 uppercase tracking-wide">Trùng/Bỏ qua</span>
                    <span className="text-sm text-success-900 font-mono font-bold">{aiResult.roomsSkipped}</span>
                  </div>
                </div>
              </div>
            )}
          </div>
        </div>
      )}

      {/* Floor filter */}
      {floors.length > 1 && (
        <div role="group" aria-label="Lọc phòng theo tầng" className="flex flex-wrap gap-2">
          <button aria-pressed={filterFloor === 'all'} onClick={() => setFilterFloor('all')} className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition-colors ${filterFloor === 'all' ? 'bg-primary-600 text-white' : 'bg-surface-100 text-surface-600 hover:bg-surface-200'}`}>
            Tất cả
          </button>
          {floors.map((f) => (
            <button key={f} aria-pressed={filterFloor === String(f)} onClick={() => setFilterFloor(String(f))} className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition-colors ${filterFloor === String(f) ? 'bg-primary-600 text-white' : 'bg-surface-100 text-surface-600 hover:bg-surface-200'}`}>
              Tầng {f}
            </button>
          ))}
        </div>
      )}

      <div className="card overflow-hidden">
        {loading ? (
          <div className="flex justify-center items-center h-48">
            <div className="w-7 h-7 border-2 border-primary-500 border-t-transparent rounded-full animate-spin" />
          </div>
        ) : displayed.length === 0 ? (
          <EmptyState
            icon={BedDouble}
            title={rooms.length ? 'Không có phòng ở tầng đã chọn' : 'Chưa có phòng nào'}
            description={rooms.length ? undefined : 'Thêm phòng để thiết lập giá và bắt đầu nhận khách.'}
          >
            {rooms.length ? (
              <button className="btn-secondary" onClick={() => setFilterFloor('all')}>Xem tất cả phòng</button>
            ) : (
              <button className="btn-primary" onClick={() => setModalRoom(null)}>Thêm phòng</button>
            )}
          </EmptyState>
        ) : (
          <div className="overflow-x-auto">
            <table aria-label="Danh sách phòng và giá" className="w-full text-sm">
              <thead>
                <tr className="border-b border-surface-100 bg-surface-50/80">
                  <th className="text-left px-5 py-3 text-xs font-semibold text-surface-500 uppercase tracking-wide">Phòng</th>
                  <th className="text-left px-5 py-3 text-xs font-semibold text-surface-500 uppercase tracking-wide">Loại</th>
                  <th className="text-left px-5 py-3 text-xs font-semibold text-surface-500 uppercase tracking-wide">Giá ngày</th>
                  <th className="text-left px-5 py-3 text-xs font-semibold text-surface-500 uppercase tracking-wide">Giờ đầu</th>
                  <th className="text-left px-5 py-3 text-xs font-semibold text-surface-500 uppercase tracking-wide">Giờ thêm</th>
                  <th className="text-left px-5 py-3 text-xs font-semibold text-surface-500 uppercase tracking-wide">Trạng thái</th>
                  <th className="text-left px-5 py-3 text-xs font-semibold text-surface-500 uppercase tracking-wide">Ghi chú</th>
                  <th className="px-5 py-3 text-xs font-semibold text-surface-500 uppercase tracking-wide text-right">Hành động</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-surface-100">
                {displayed.map((room) => (
                  <tr key={room.id} className="hover:bg-surface-50/60 transition-colors">
                    <td className="px-5 py-3.5 font-bold text-surface-900">
                      {room.room_number}
                      <span className="ml-2 text-xs text-surface-400 font-normal">T{room.floor}</span>
                    </td>
                    <td className="px-5 py-3.5 capitalize text-surface-600">{room.type}</td>
                    <td className="px-5 py-3.5 font-mono text-xs text-surface-700 font-semibold">{formatVND(room.base_price)}</td>
                    <td className="px-5 py-3.5 font-mono text-xs text-surface-700">{formatVND(room.hourly_base_price)}</td>
                    <td className="px-5 py-3.5 font-mono text-xs text-surface-700">{formatVND(room.hourly_extra_price)}</td>
                    <td className="px-5 py-3.5">
                      <select
                        aria-label={`Trạng thái phòng ${room.room_number}`}
                        value={room.status}
                        onChange={(e) => updateStatus(room, e.target.value)}
                        disabled={statusLoading === room.id}
                        className={`text-xs border rounded-lg px-2 py-1 focus:outline-none cursor-pointer ${room.status === 'available' ? 'bg-success-50 text-success-700 border-success-200' :
                            room.status === 'occupied' ? 'bg-danger-50 text-danger-700 border-danger-200' :
                              room.status === 'cleaning' ? 'bg-warning-50 text-warning-700 border-warning-200' :
                                'bg-surface-100 text-surface-700 border-surface-200'
                          }`}
                      >
                        {STATUS_OPTIONS.map((s) => (
                          <option
                            key={s.value}
                            value={s.value}
                            disabled={room.status === 'occupied' && !['occupied', 'available'].includes(s.value)}
                          >
                            {room.status === 'occupied' && s.value === 'available' ? 'Trả phòng' : s.label}
                          </option>
                        ))}
                      </select>
                      {/* Thêm nút quản lý nhanh nếu phòng đang có khách */}
                      {room.status === 'occupied' && (
                        <button
                          onClick={() => { setSelectedOpRoom(room); setIsCheckOutOpen(true); }}
                          className="ml-2 text-[10px] font-medium bg-primary-50 text-primary-600 px-2 py-0.5 rounded hover:bg-primary-100 transition-colors"
                        >
                          Quản lý
                        </button>
                      )}
                    </td>
                    <td className="px-5 py-3.5">
                      <RecordNote
                        note={room.note}
                        subject={`Phòng ${room.room_number}`}
                        endpoint={`/rooms/${room.id}`}
                        placeholder="Ví dụ: Quạt bị hỏng, cần kiểm tra"
                        onSaved={(note) => setRooms((current) => current.map((item) => item.id === room.id ? { ...item, note } : item))}
                      />
                    </td>
                    <td className="px-5 py-3.5">
                      <div className="flex items-center gap-1 justify-end">
                        <button aria-label={`Chỉnh sửa phòng ${room.room_number}`} onClick={() => setModalRoom(room)} className="p-1.5 rounded-lg hover:bg-primary-50 text-surface-400 hover:text-primary-600 transition-colors">
                          <Edit2 size={14} />
                        </button>
                        <button
                          onClick={() => deleteRoom(room)}
                          disabled={deleteLoading === room.id || room.status === 'occupied'}
                          className="p-1.5 rounded-lg hover:bg-danger-50 text-surface-400 hover:text-danger-600 transition-colors disabled:opacity-30 disabled:cursor-not-allowed"
                          title={room.status === 'occupied' ? 'Không thể xóa phòng đang có khách' : 'Xóa phòng'}
                          aria-label={`Xóa phòng ${room.room_number}`}
                        >
                          {deleteLoading === room.id ? <Loader2 size={14} className="animate-spin" /> : <Trash2 size={14} />}
                        </button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {modalRoom !== undefined && (
        <RoomModal
          room={modalRoom}
          branchId={user.branch_id}
          onClose={() => setModalRoom(undefined)}
          onSaved={fetchRooms}
        />
      )}

      {isCheckInOpen && selectedOpRoom && (
        <CheckInModal
          isOpen={isCheckInOpen}
          onClose={() => { setIsCheckInOpen(false); setSelectedOpRoom(null); }}
          selectedRoom={selectedOpRoom}
          onCheckInSuccess={() => { setIsCheckInOpen(false); fetchRooms(); }}
        />
      )}

      {isCheckOutOpen && selectedOpRoom && (
        <CheckOutModal
          isOpen={isCheckOutOpen}
          onClose={() => { setIsCheckOutOpen(false); setSelectedOpRoom(null); }}
          selectedRoom={selectedOpRoom}
          onCheckOutSuccess={() => { setIsCheckOutOpen(false); fetchRooms(); }}
        />
      )}
    </div>
  );
}
