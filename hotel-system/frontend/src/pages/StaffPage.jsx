import React, { useState, useEffect, useContext } from 'react';
import {
  Users, UserCheck, Trash2, Copy, CheckCircle2,
  RefreshCw, AlertCircle, Loader2, Shield, Mail,
  Calendar, Building2
} from 'lucide-react';
import { AuthContext } from '../contexts/AuthContext';
import api from '../services/api';

const formatDate = (d) => d ? new Date(d).toLocaleDateString('vi-VN', { day: '2-digit', month: '2-digit', year: 'numeric' }) : '—';

export default function StaffPage() {
  const { user } = useContext(AuthContext);
  const [staffList, setStaffList] = useState([]);
  const [branchData, setBranchData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [copied, setCopied] = useState(false);
  const [error, setError] = useState('');
  const [search, setSearch] = useState('');
  const [deletingId, setDeletingId] = useState(null);

  const fetchStaff = async () => {
    try {
      const res = await api.get('/auth/staff');
      if (res.data.success) {
        setStaffList(res.data.data);
      }
    } catch (err) {
      console.error('Failed to fetch staff:', err);
      setError(err.response?.data?.message || 'Không thể tải danh sách nhân viên');
    }
  };

  const fetchBranch = async () => {
    try {
      const res = await api.get('/auth/branch');
      if (res.data.success) {
        setBranchData(res.data.data);
      }
    } catch (err) {
      console.error('Failed to fetch branch settings:', err);
    }
  };

  const loadData = async () => {
    setLoading(true);
    setError('');
    await Promise.all([fetchStaff(), fetchBranch()]);
    setLoading(false);
  };

  useEffect(() => {
    loadData();
  }, [user]);

  const handleCopy = () => {
    if (branchData?.invite_code) {
      navigator.clipboard.writeText(branchData.invite_code);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    }
  };

  const handleRefreshCode = async () => {
    if (!window.confirm('Bạn có chắc chắn muốn tạo mã mời mới? Mã cũ sẽ không còn hiệu lực.')) return;
    
    setRefreshing(true);
    try {
      const res = await api.post('/auth/branch/refresh-invite');
      if (res.data.success) {
        setBranchData(res.data.data);
      } else {
        alert(res.data.message);
      }
    } catch (err) {
      alert(err.response?.data?.message || 'Không thể tạo mã mời mới');
    } finally {
      setRefreshing(false);
    }
  };

  const handleDeleteStaff = async (staffMember) => {
    if (staffMember.id === user.id) {
      alert('Bạn không thể tự xóa tài khoản của chính mình!');
      return;
    }
    
    if (!window.confirm(`Bạn có chắc chắn muốn xóa nhân viên "${staffMember.username}" khỏi hệ thống? Nhân viên này sẽ không thể đăng nhập được nữa.`)) {
      return;
    }

    setDeletingId(staffMember.id);
    try {
      const res = await api.delete(`/auth/staff/${staffMember.id}`);
      if (res.data.success) {
        fetchStaff();
      } else {
        alert(res.data.message);
      }
    } catch (err) {
      alert(err.response?.data?.message || 'Có lỗi xảy ra khi xóa nhân viên');
    } finally {
      setDeletingId(null);
    }
  };

  const isExpired = branchData?.invite_code_expires_at && new Date(branchData.invite_code_expires_at) < new Date();

  // Filter list based on search
  const filteredStaff = staffList.filter(
    (s) =>
      s.username.toLowerCase().includes(search.toLowerCase()) ||
      s.email.toLowerCase().includes(search.toLowerCase())
  );

  if (loading) {
    return (
      <div className="flex justify-center items-center h-48">
        <div className="w-7 h-7 border-2 border-primary-500 border-t-transparent rounded-full animate-spin" />
      </div>
    );
  }

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2">
          <Users size={20} className="text-primary-600" />
          <h1 className="text-lg font-bold text-surface-900">Nhân viên</h1>
          <span className="badge badge-primary ml-1">{staffList.length} thành viên</span>
        </div>
      </div>

      {/* Invite Code & Info Banner for Admins */}
      {user?.role === 'admin' && branchData && (
        <div className="card p-5 border-l-4 border-l-primary-500 bg-white">
          <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
            <div className="space-y-1">
              <h2 className="text-sm font-bold text-surface-900 flex items-center gap-1.5">
                <UserCheck size={16} className="text-primary-600" />
                Mã mời đăng ký nhân viên
              </h2>
              <p className="text-xs text-surface-500">
                Gửi mã mời này cho nhân viên của bạn. Họ có thể sử dụng mã này tại trang **Đăng ký** để tự động liên kết với chi nhánh này.
              </p>
              {branchData.invite_code_expires_at && (
                <p className={`text-xs mt-1 font-mono ${isExpired ? 'text-danger-600 font-semibold' : 'text-surface-400'}`}>
                  {isExpired ? '⚠️ Mã mời đã hết hạn!' : `Hạn sử dụng: ${new Date(branchData.invite_code_expires_at).toLocaleString('vi-VN')}`}
                </p>
              )}
            </div>

            <div className="flex flex-wrap items-center gap-3">
              <div className="relative">
                <input
                  type="text"
                  readOnly
                  value={branchData.invite_code || ''}
                  className="pl-3 pr-10 py-2 bg-surface-50 border border-surface-200 rounded-xl text-xs text-surface-900 font-mono font-bold tracking-wider focus:outline-none w-40"
                />
                <button
                  onClick={handleCopy}
                  className="absolute right-1.5 top-1/2 -translate-y-1/2 p-1.5 text-surface-400 hover:text-primary-600 hover:bg-primary-50 rounded-lg transition-colors"
                  title="Sao chép"
                >
                  {copied ? <CheckCircle2 size={14} className="text-success-500" /> : <Copy size={14} />}
                </button>
              </div>

              <button
                onClick={handleRefreshCode}
                disabled={refreshing}
                className="btn-secondary flex items-center gap-1 text-xs px-3 py-2"
              >
                <RefreshCw size={12} className={refreshing ? 'animate-spin' : ''} />
                Làm mới mã
              </button>
            </div>
          </div>
        </div>
      )}

      {error && (
        <div className="p-3 bg-danger-50 text-danger-600 text-sm rounded-lg border border-danger-100 flex items-center gap-2">
          <AlertCircle size={16} />
          {error}
        </div>
      )}

      {/* Search Input */}
      <div className="card p-4">
        <div className="relative">
          <input
            className="input-field pl-3"
            placeholder="Tìm nhân viên theo tên hoặc email..."
            value={search}
            onChange={(e) => setSearch(e.target.value)}
          />
        </div>
      </div>

      {/* Table */}
      <div className="card overflow-hidden">
        {filteredStaff.length === 0 ? (
          <div className="text-center py-16 text-surface-400">
            <Users size={36} className="mx-auto mb-3 opacity-30" />
            <p className="text-sm font-medium">Không tìm thấy nhân viên nào</p>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="border-b border-surface-100 bg-surface-50/80">
                  <th className="text-left px-5 py-3 text-xs font-semibold text-surface-500 uppercase tracking-wide">Nhân viên</th>
                  <th className="text-left px-5 py-3 text-xs font-semibold text-surface-500 uppercase tracking-wide">Liên hệ / Email</th>
                  <th className="text-left px-5 py-3 text-xs font-semibold text-surface-500 uppercase tracking-wide">Vai trò</th>
                  <th className="text-left px-5 py-3 text-xs font-semibold text-surface-500 uppercase tracking-wide">Chi nhánh</th>
                  <th className="text-left px-5 py-3 text-xs font-semibold text-surface-500 uppercase tracking-wide">Ngày tham gia</th>
                  {user?.role === 'admin' && <th className="px-5 py-3" />}
                </tr>
              </thead>
              <tbody className="divide-y divide-surface-100">
                {filteredStaff.map((s) => {
                  const isCurrent = s.id === user.id;
                  const isAdmin = s.role === 'admin';
                  return (
                    <tr key={s.id} className={`hover:bg-surface-50/60 transition-colors ${isCurrent ? 'bg-primary-50/20' : ''}`}>
                      <td className="px-5 py-3.5">
                        <div className="flex items-center gap-3">
                          <div className={`w-8 h-8 rounded-full flex items-center justify-center font-bold text-sm shrink-0 ${isAdmin ? 'bg-primary-100 text-primary-700' : 'bg-success-100 text-success-700'}`}>
                            {s.username.charAt(0).toUpperCase()}
                          </div>
                          <div>
                            <span className="font-semibold text-surface-900">{s.username}</span>
                            {isCurrent && <span className="ml-1.5 text-[10px] bg-primary-100 text-primary-700 font-semibold px-1.5 py-0.5 rounded-full">Bạn</span>}
                          </div>
                        </div>
                      </td>
                      <td className="px-5 py-3.5">
                        <div className="flex items-center gap-1.5 text-surface-600 text-xs">
                          <Mail size={12} className="text-surface-400" />
                          <span>{s.email}</span>
                        </div>
                      </td>
                      <td className="px-5 py-3.5">
                        {isAdmin ? (
                          <span className="badge badge-primary flex items-center gap-1 w-fit text-xs">
                            <Shield size={10} />
                            Quản trị viên
                          </span>
                        ) : (
                          <span className="badge badge-success flex items-center gap-1 w-fit text-xs">
                            Nhân viên
                          </span>
                        )}
                      </td>
                      <td className="px-5 py-3.5">
                        <div className="flex items-center gap-1.5 text-surface-600 text-xs font-medium">
                          <Building2 size={12} className="text-surface-400" />
                          <span>{s.branch_name || 'Chi nhánh chính'}</span>
                        </div>
                      </td>
                      <td className="px-5 py-3.5">
                        <div className="flex items-center gap-1.5 text-surface-500 text-xs">
                          <Calendar size={12} className="text-surface-400" />
                          <span>{formatDate(s.created_at)}</span>
                        </div>
                      </td>
                      {user?.role === 'admin' && (
                        <td className="px-5 py-3.5">
                          <div className="flex justify-end">
                            {!isAdmin && (
                              <button
                                onClick={() => handleDeleteStaff(s)}
                                disabled={deletingId === s.id}
                                className="p-1.5 text-surface-400 hover:text-danger-600 hover:bg-danger-50 rounded-lg transition-colors"
                                title="Xóa nhân viên"
                              >
                                {deletingId === s.id ? (
                                  <Loader2 size={14} className="animate-spin" />
                                ) : (
                                  <Trash2 size={14} />
                                )}
                              </button>
                            )}
                          </div>
                        </td>
                      )}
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
