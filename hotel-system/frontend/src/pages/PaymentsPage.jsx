import React, { useState, useEffect, useContext } from 'react';
import { AuthContext } from '../contexts/AuthContext';
import api from '../services/api';
import { buildMonthlyRevenueFile, currentRevenueMonth } from '../services/revenueExport';
import EmptyState from '../components/EmptyState';
import {
  ReceiptText, CheckCircle2, XCircle, Clock,
  TrendingUp, RefreshCw, Download, Loader2,
  CreditCard, Banknote, Smartphone
} from 'lucide-react';

const METHOD_LABELS = { cash: 'Tiền mặt', transfer: 'Chuyển khoản', card: 'Thẻ ngân hàng' };
const METHOD_ICONS  = { cash: Banknote, transfer: Smartphone, card: CreditCard };

const STATUS_CONFIG = {
  pending: { label: 'Chờ xác nhận', cls: 'badge-warning', icon: Clock },
  success: { label: 'Thành công',   cls: 'badge-success', icon: CheckCircle2 },
  failed:  { label: 'Thất bại',     cls: 'badge-danger',  icon: XCircle },
};

const formatVND = (n) => new Intl.NumberFormat('vi-VN', { style: 'currency', currency: 'VND' }).format(n ?? 0);
const formatDate = (d) => d ? new Date(d).toLocaleString('vi-VN', { hour: '2-digit', minute: '2-digit', day: '2-digit', month: '2-digit', year: 'numeric' }) : '—';

export default function PaymentsPage() {
  const { user, hotels } = useContext(AuthContext);
  const [payments, setPayments] = useState([]);
  const [summary, setSummary]   = useState(null);
  const [loading, setLoading]   = useState(true);
  const [actionLoading, setActionLoading] = useState(null);
  const [revenueMonth, setRevenueMonth] = useState(currentRevenueMonth);
  const [exporting, setExporting] = useState(false);
  const [exportError, setExportError] = useState('');

  const fetchPayments = async () => {
    setLoading(true);
    try {
      const res = await api.get(`/payments?branch_id=${user.branch_id}`);
      if (res.data.success) setPayments(res.data.data);
    } catch (err) { console.error(err); }
    finally { setLoading(false); }
  };

  const fetchReport = async () => {
    try {
      const res = await api.get(`/payments/report?branch_id=${user.branch_id}`);
      if (res.data.success) setSummary(res.data);
    } catch (err) { console.error(err); }
  };

  useEffect(() => {
    fetchPayments();
    fetchReport();
  }, [user]);

  const handleAction = async (payment, action) => {
    if (user?.role !== 'admin') {
      alert('Chỉ có quản trị viên (Admin) mới có quyền xác nhận thanh toán!');
      return;
    }
    setActionLoading(payment.id + action);
    try {
      await api.patch(`/payments/${payment.id}/${action}`);
      fetchPayments();
      fetchReport();
    } catch (err) {
      alert(err.response?.data?.message || 'Có lỗi xảy ra');
    } finally { setActionLoading(null); }
  };

  const pending = payments.filter((p) => p.status === 'pending').length;

  const exportRevenue = async (event) => {
    event.preventDefault();
    if (exporting || !user.branch_id) return;
    setExporting(true);
    setExportError('');
    try {
      const { data } = await api.get('/payments', { params: { branch_id: user.branch_id } });
      if (!data.success || !Array.isArray(data.data)) throw new Error('Invalid payment response');
      const hotel = hotels.find((item) => item.id === user.hotel_id);
      const file = await buildMonthlyRevenueFile({
        payments: data.data,
        month: revenueMonth,
        branch: user.branch_name || hotel?.name || user.branch_id,
        methodLabels: METHOD_LABELS,
      });
      const url = URL.createObjectURL(file);
      const link = document.createElement('a');
      link.href = url;
      link.download = `doanh-thu-${revenueMonth}.xlsx`;
      link.click();
      setTimeout(() => URL.revokeObjectURL(url), 1000);
    } catch (err) {
      setExportError(err.response?.data?.message || 'Không thể xuất Excel. Vui lòng thử lại.');
    } finally {
      setExporting(false);
    }
  };

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2">
          <ReceiptText size={20} className="text-primary-600" />
          <h1 className="text-lg font-bold text-surface-900">Thanh toán</h1>
          {pending > 0 && <span className="badge badge-warning ml-1">{pending} chờ xác nhận</span>}
        </div>
        <div className="flex items-center gap-2">
          <form onSubmit={exportRevenue} className="flex flex-wrap items-center gap-2">
            <label htmlFor="revenue-month" className="text-xs font-semibold text-surface-600">Tháng doanh thu</label>
            <input
              id="revenue-month"
              type="month"
              required
              pattern="[0-9]{4}-(0[1-9]|1[0-2])"
              placeholder="YYYY-MM"
              value={revenueMonth}
              disabled={exporting}
              onChange={(event) => { setRevenueMonth(event.target.value); setExportError(''); }}
              className="input-field w-auto text-xs"
            />
            <button type="submit" disabled={exporting || !revenueMonth || !user.branch_id} className="btn-primary flex items-center gap-1.5 whitespace-nowrap px-3 py-2 text-xs">
              {exporting ? <Loader2 size={14} className="animate-spin" /> : <Download size={14} />}
              Xuất Excel
            </button>
          </form>
          <button aria-label="Làm mới thanh toán" onClick={() => { fetchPayments(); fetchReport(); }} className="btn-secondary flex items-center gap-1.5 text-xs px-3 py-2">
            <RefreshCw size={13} />
          </button>
        </div>
      </div>
      {exportError && <p role="alert" className="text-sm text-danger-600">{exportError}</p>}

      {/* Summary cards */}
      {summary && (
        <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
          <div className="card p-5 border-l-4 border-l-success-500">
            <p className="text-xs font-semibold text-surface-500 uppercase tracking-wide mb-1">Tổng doanh thu</p>
            <p className="text-2xl font-bold text-success-600">{formatVND(summary.summary?.total_revenue)}</p>
            <p className="text-xs text-surface-400 mt-1">{summary.summary?.total_transactions} giao dịch thành công</p>
          </div>
          <div className="card p-5 border-l-4 border-l-warning-500">
            <p className="text-xs font-semibold text-surface-500 uppercase tracking-wide mb-1">Đang chờ</p>
            <p className="text-2xl font-bold text-warning-600">{formatVND(summary.summary?.pending_amount)}</p>
            <p className="text-xs text-surface-400 mt-1">{pending} giao dịch chưa xác nhận</p>
          </div>
          <div className="card p-5 border-l-4 border-l-primary-500">
            <p className="text-xs font-semibold text-surface-500 uppercase tracking-wide mb-1">Tổng giao dịch</p>
            <p className="text-2xl font-bold text-primary-600">{payments.length}</p>
            <p className="text-xs text-surface-400 mt-1">Tất cả trạng thái</p>
          </div>
        </div>
      )}

      {/* Table */}
      <section aria-labelledby="payments-history-title" className="card overflow-hidden">
        <div className="px-5 py-3 border-b border-surface-100 bg-surface-50/80 flex items-center gap-2">
          <TrendingUp size={14} className="text-surface-400" />
          <h2 id="payments-history-title" className="text-sm font-semibold text-surface-800">Lịch sử giao dịch</h2>
        </div>
        {loading ? (
          <div className="flex justify-center items-center h-48">
            <div className="w-7 h-7 border-2 border-primary-500 border-t-transparent rounded-full animate-spin" />
          </div>
        ) : payments.length === 0 ? (
          <EmptyState icon={ReceiptText} title="Chưa có giao dịch nào" description="Các khoản thanh toán của chi nhánh sẽ xuất hiện tại đây." />
        ) : (
          <div className="overflow-x-auto">
            <table aria-labelledby="payments-history-title" className="w-full text-sm">
              <thead>
                <tr className="border-b border-surface-100">
                  <th className="text-left px-5 py-3 text-xs font-semibold text-surface-500 uppercase tracking-wide w-12">#</th>
                  <th className="text-left px-5 py-3 text-xs font-semibold text-surface-500 uppercase tracking-wide">Số tiền</th>
                  <th className="text-left px-5 py-3 text-xs font-semibold text-surface-500 uppercase tracking-wide">Phương thức</th>
                  <th className="text-left px-5 py-3 text-xs font-semibold text-surface-500 uppercase tracking-wide">Trạng thái</th>
                  <th className="text-left px-5 py-3 text-xs font-semibold text-surface-500 uppercase tracking-wide">Thời gian</th>
                  <th scope="col" className="px-5 py-3"><span className="sr-only">Hành động</span></th>
                </tr>
              </thead>
              <tbody className="divide-y divide-surface-100">
                {payments.map((p, index) => {
                  const cfg = STATUS_CONFIG[p.status] ?? STATUS_CONFIG.pending;
                  const StatusIcon = cfg.icon;
                  const MethodIcon = METHOD_ICONS[p.method] ?? CreditCard;
                  return (
                    <tr key={p.id} className="hover:bg-surface-50/60 transition-colors">
                      <td className="px-5 py-3.5 text-xs text-surface-500 font-medium">{index + 1}</td>
                      <td className="px-5 py-3.5 font-bold text-surface-900">{formatVND(p.amount)}</td>
                      <td className="px-5 py-3.5">
                        <div className="flex items-center gap-1.5 text-surface-600">
                          <MethodIcon size={13} className="text-surface-400" />
                          <span className="text-xs">{METHOD_LABELS[p.method] ?? p.method}</span>
                        </div>
                      </td>
                      <td className="px-5 py-3.5">
                        <span className={`badge ${cfg.cls} flex items-center gap-1 w-fit`}>
                          <StatusIcon size={10} />
                          {cfg.label}
                        </span>
                      </td>
                      <td className="px-5 py-3.5 text-xs text-surface-500">{formatDate(p.created_at)}</td>
                      <td className="px-5 py-3.5">
                        {p.status === 'pending' && user?.role === 'admin' && (
                          <div className="flex items-center gap-1 justify-end">
                            <button
                              onClick={() => handleAction(p, 'confirm')}
                              disabled={!!actionLoading}
                              className="flex items-center gap-1 px-2.5 py-1 text-xs font-semibold text-success-700 bg-success-50 hover:bg-success-100 rounded-lg transition-colors border border-success-200"
                            >
                              {actionLoading === p.id + 'confirm' ? <Loader2 size={12} className="animate-spin" /> : <CheckCircle2 size={12} />}
                              Xác nhận
                            </button>
                            <button
                              onClick={() => handleAction(p, 'fail')}
                              disabled={!!actionLoading}
                              className="flex items-center gap-1 px-2.5 py-1 text-xs font-semibold text-danger-700 bg-danger-50 hover:bg-danger-100 rounded-lg transition-colors border border-danger-200"
                            >
                              {actionLoading === p.id + 'fail' ? <Loader2 size={12} className="animate-spin" /> : <XCircle size={12} />}
                              Từ chối
                            </button>
                          </div>
                        )}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </div>
  );
}
