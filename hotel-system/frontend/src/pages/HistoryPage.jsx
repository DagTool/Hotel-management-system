import React, { useState, useEffect, useContext } from 'react';
import { AuthContext } from '../contexts/AuthContext';
import api from '../services/api';
import {
  Clock, Search, User, Filter, AlertTriangle,
  Loader2, LogIn, LogOut, RefreshCw, DoorOpen
} from 'lucide-react';

const formatDate = (d) => d ? new Date(d).toLocaleString('vi-VN', { hour: '2-digit', minute: '2-digit', second: '2-digit', day: '2-digit', month: '2-digit', year: 'numeric' }) : '—';

export default function HistoryPage() {
  const { user } = useContext(AuthContext);
  const [logs, setLogs] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [search, setSearch] = useState('');
  const [filterAction, setFilterAction] = useState('all'); // 'all' | 'check_in' | 'check_out'

  const fetchLogs = async () => {
    setLoading(true);
    setError('');
    try {
      const res = await api.get(`/histories?branch_id=${user.branch_id}`);
      if (res.data.success) {
        setLogs(res.data.data);
      } else {
        setError(res.data.message || 'Không thể tải lịch sử hoạt động');
      }
    } catch (err) {
      console.error(err);
      setError(err.response?.data?.message || 'Có lỗi xảy ra khi kết nối máy chủ');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchLogs();
  }, [user]);

  // Filter logs based on search and selected action
  const filteredLogs = logs.filter((log) => {
    const matchesSearch =
      log.room_number.toLowerCase().includes(search.toLowerCase()) ||
      log.performed_by_username.toLowerCase().includes(search.toLowerCase());
    
    const matchesAction = filterAction === 'all' || log.action === filterAction;

    return matchesSearch && matchesAction;
  });

  return (
    <div className="space-y-6 animate-fade-in">
      {/* Header */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2">
          <Clock size={20} className="text-primary-600" />
          <h1 className="text-lg font-bold text-surface-900">Lịch sử hoạt động</h1>
          <span className="badge badge-primary ml-1">{logs.length} giao dịch</span>
        </div>
        <button
          onClick={fetchLogs}
          disabled={loading}
          className="btn-secondary flex items-center gap-1.5 text-xs px-3 py-2"
        >
          <RefreshCw size={13} className={loading ? 'animate-spin' : ''} />
          Làm mới
        </button>
      </div>

      {error && (
        <div className="p-3 bg-danger-50 text-danger-600 text-sm rounded-lg border border-danger-100 flex items-center gap-2">
          <AlertTriangle size={16} />
          {error}
        </div>
      )}

      {/* Filters & Search */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
        {/* Search */}
        <div className="card p-3 md:col-span-2">
          <div className="relative">
            <Search size={16} className="absolute left-3 top-1/2 -translate-y-1/2 text-surface-400" />
            <input
              className="input-field pl-9 w-full"
              placeholder="Tìm theo số phòng hoặc tên nhân viên..."
              value={search}
              onChange={(e) => setSearch(e.target.value)}
            />
          </div>
        </div>

        {/* Action Filter */}
        <div className="card p-3 flex items-center justify-between gap-3">
          <div className="flex items-center gap-1.5 text-xs font-semibold text-surface-500 uppercase tracking-wider shrink-0">
            <Filter size={14} className="text-surface-400" />
            <span>Hành động:</span>
          </div>
          <select
            value={filterAction}
            onChange={(e) => setFilterAction(e.target.value)}
            className="w-full bg-surface-50 border border-surface-200 rounded-xl px-3 py-2 text-sm text-surface-700 focus:outline-none focus:border-primary-500 font-medium"
          >
            <option value="all">Tất cả</option>
            <option value="check_in">Nhận phòng (Check-in)</option>
            <option value="check_out">Trả phòng (Check-out)</option>
          </select>
        </div>
      </div>

      {/* List / Table */}
      <div className="card overflow-hidden">
        {loading ? (
          <div className="flex justify-center items-center h-48">
            <div className="w-7 h-7 border-2 border-primary-500 border-t-transparent rounded-full animate-spin" />
          </div>
        ) : filteredLogs.length === 0 ? (
          <div className="text-center py-16 text-surface-400 bg-white">
            <Clock size={36} className="mx-auto mb-3 opacity-30" />
            <p className="text-sm font-medium">Không tìm thấy hoạt động nào</p>
          </div>
        ) : (
          <div className="overflow-x-auto bg-white">
            <table className="w-full text-sm">
              <thead>
                <tr className="border-b border-surface-100 bg-surface-50/80">
                  <th className="text-left px-5 py-3 text-xs font-semibold text-surface-500 uppercase tracking-wide">Nhân viên thực hiện</th>
                  <th className="text-left px-5 py-3 text-xs font-semibold text-surface-500 uppercase tracking-wide">Hành động</th>
                  <th className="text-left px-5 py-3 text-xs font-semibold text-surface-500 uppercase tracking-wide">Số phòng</th>
                  <th className="text-left px-5 py-3 text-xs font-semibold text-surface-500 uppercase tracking-wide">Thời gian</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-surface-100">
                {filteredLogs.map((log) => {
                  const isCheckIn = log.action === 'check_in';
                  return (
                    <tr key={log.id} className="hover:bg-surface-50/60 transition-colors">
                      {/* Performer */}
                      <td className="px-5 py-3.5">
                        <div className="flex items-center gap-3">
                          <div className="w-8 h-8 rounded-full bg-surface-100 text-surface-700 flex items-center justify-center shrink-0">
                            <User size={14} className="text-surface-500" />
                          </div>
                          <div>
                            <span className="font-semibold text-surface-900 block">{log.performed_by_username}</span>
                          </div>
                        </div>
                      </td>

                      {/* Action */}
                      <td className="px-5 py-3.5">
                        {isCheckIn ? (
                          <span className="badge badge-success flex items-center gap-1.5 w-fit text-xs px-2.5 py-1">
                            <LogIn size={11} />
                            Nhận phòng
                          </span>
                        ) : (
                          <span className="badge badge-danger flex items-center gap-1.5 w-fit text-xs px-2.5 py-1">
                            <LogOut size={11} />
                            Trả phòng
                          </span>
                        )}
                      </td>

                      {/* Room */}
                      <td className="px-5 py-3.5 font-bold text-primary-600">
                        <div className="flex items-center gap-1.5">
                          <DoorOpen size={13} className="text-primary-500" />
                          <span>Phòng {log.room_number}</span>
                        </div>
                      </td>

                      {/* Timestamp */}
                      <td className="px-5 py-3.5 text-xs text-surface-600 font-medium">
                        {formatDate(log.created_at)}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
}
