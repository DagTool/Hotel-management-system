import React, { useState, useContext, useRef, useEffect } from 'react';
import { AuthContext } from '../contexts/AuthContext';
import { Building2, ChevronDown, Plus, Check, Loader2 } from 'lucide-react';

export default function HotelSwitcher() {
  const { user, hotels, switchHotel, createHotel } = useContext(AuthContext);
  const [open, setOpen] = useState(false);
  const [creating, setCreating] = useState(false);
  const [newHotelName, setNewHotelName] = useState('');
  const [switching, setSwitching] = useState(null); // hotel_id đang switch
  const [error, setError] = useState('');
  const ref = useRef(null);

  // Đóng dropdown khi click ra ngoài
  useEffect(() => {
    const handler = (e) => { if (ref.current && !ref.current.contains(e.target)) setOpen(false); };
    document.addEventListener('mousedown', handler);
    return () => document.removeEventListener('mousedown', handler);
  }, []);

  if (!user || user.role !== 'admin') return null;

  const currentHotel = hotels.find(h => h.id === user.hotel_id);

  const handleSwitch = async (hotelId) => {
    if (hotelId === user.hotel_id) { setOpen(false); return; }
    setSwitching(hotelId);
    setError('');
    const result = await switchHotel(hotelId);
    setSwitching(null);
    if (result?.success === false) setError(result.message);
    else { setOpen(false); window.location.reload(); } // reload để refresh toàn bộ data
  };

  const handleCreate = async () => {
    if (!newHotelName.trim()) return;
    setSwitching('new');
    setError('');
    const result = await createHotel(newHotelName.trim());
    setSwitching(null);
    if (result?.success === false) {
      setError(result.message);
    } else {
      setNewHotelName('');
      setCreating(false);
    }
  };

  return (
    <div className="relative" ref={ref}>
      <button
        type="button"
        aria-expanded={open}
        aria-controls="hotel-switcher-options"
        onClick={() => setOpen(!open)}
        className="flex w-full items-center gap-2 rounded-lg border border-surface-300 bg-white px-3 py-2 text-sm text-surface-900 transition-colors hover:bg-primary-50"
      >
        <Building2 size={14} className="shrink-0 text-primary-700" />
        <span className="flex-1 text-left truncate font-medium">
          {currentHotel?.name || 'Chọn khách sạn'}
        </span>
        <ChevronDown size={14} className={`text-surface-400 transition-transform ${open ? 'rotate-180' : ''}`} />
      </button>

      {open && (
        <div id="hotel-switcher-options" className="absolute left-0 top-full z-50 mt-1 max-h-[52dvh] w-full overflow-y-auto rounded-xl border border-surface-200 bg-white shadow-lg md:w-64">
          <div className="p-2">
            <p className="text-[10px] font-semibold uppercase tracking-widest text-surface-500 px-2 py-1 mb-1">
              Khách sạn của bạn ({hotels.length})
            </p>

            {hotels.map((hotel) => (
              <button
                key={hotel.id}
                onClick={() => handleSwitch(hotel.id)}
                disabled={switching === hotel.id}
                className="flex w-full items-center gap-2.5 rounded-lg px-3 py-2.5 text-left transition-colors hover:bg-surface-100"
              >
                <div className={`flex size-7 shrink-0 items-center justify-center rounded-lg ${hotel.id === user.hotel_id ? 'bg-primary-100 text-primary-800' : 'bg-surface-100 text-surface-600'}`}>
                  {switching === hotel.id
                    ? <Loader2 size={13} className="animate-spin" />
                    : <Building2 size={13} />
                  }
                </div>
                <div className="flex-1 min-w-0">
                  <p className="truncate text-sm font-medium text-surface-900">{hotel.name}</p>
                  <p className="text-[11px] text-surface-500">{hotel.branch_count} chi nhánh</p>
                </div>
                {hotel.id === user.hotel_id && (
                  <Check size={14} className="shrink-0 text-primary-700" />
                )}
              </button>
            ))}

            <div className="mt-1 border-t border-surface-200 pt-1">
              {!creating ? (
                <button
                  onClick={() => setCreating(true)}
                  className="flex w-full items-center gap-2 rounded-lg px-3 py-2.5 text-surface-700 transition-colors hover:bg-primary-50 hover:text-primary-800"
                >
                  <Plus size={14} />
                  <span className="text-sm">Thêm khách sạn</span>
                </button>
              ) : (
                <div className="p-2 space-y-2">
                  <input
                    autoFocus
                    type="text"
                    aria-label="Tên khách sạn mới"
                    placeholder="Tên khách sạn mới"
                    value={newHotelName}
                    onChange={(e) => setNewHotelName(e.target.value)}
                    onKeyDown={(e) => { if (e.key === 'Enter') handleCreate(); if (e.key === 'Escape') setCreating(false); }}
                    className="input-field"
                  />
                  <div className="flex gap-1.5">
                    <button
                      onClick={handleCreate}
                      disabled={switching === 'new' || !newHotelName.trim()}
                      className="btn-primary flex flex-1 items-center justify-center gap-1 px-2 py-1.5 text-xs"
                    >
                      {switching === 'new' ? <Loader2 size={12} className="animate-spin" /> : 'Tạo'}
                    </button>
                    <button
                      onClick={() => { setCreating(false); setNewHotelName(''); }}
                      className="btn-secondary flex-1 px-2 py-1.5 text-xs"
                    >
                      Hủy
                    </button>
                  </div>
                </div>
              )}
            </div>

            {error && (
              <p role="alert" className="px-3 py-1 text-xs text-danger-700">{error}</p>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
