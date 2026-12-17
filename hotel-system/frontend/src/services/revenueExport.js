const vietnamDateTime = new Intl.DateTimeFormat('vi-VN', {
  timeZone: 'Asia/Ho_Chi_Minh',
  year: 'numeric',
  month: '2-digit',
  day: '2-digit',
  hour: '2-digit',
  minute: '2-digit',
  second: '2-digit',
  hourCycle: 'h23',
});

function dateParts(date) {
  return Object.fromEntries(vietnamDateTime.formatToParts(date).map(({ type, value }) => [type, value]));
}

export function currentRevenueMonth() {
  const { year, month } = dateParts(new Date());
  return `${year}-${month}`;
}

export async function buildMonthlyRevenueFile({ payments, month, branch, methodLabels }) {
  const { default: writeExcelFile } = await import('write-excel-file/universal');
  const confirmedPayments = [];
  for (const payment of payments) {
    if (payment.status !== 'success') continue;
    // On both backends the database updates updated_at when a payment is confirmed.
    const timestamp = new Date(payment.updated_at ?? payment.created_at);
    const parts = dateParts(timestamp);
    if (`${parts.year}-${parts.month}` === month) confirmedPayments.push({ payment, timestamp, parts });
  }
  confirmedPayments.sort((a, b) => a.timestamp - b.timestamp);

  let totalCents = 0;
  const currencyFormat = '#,##0.00';
  const rows = confirmedPayments.map(({ payment, parts }) => {
    const { year, month: paidMonth, day, hour, minute, second } = parts;
    // Excel dates have no timezone. Store the Vietnam wall-clock time.
    const paidAt = new Date(`${year}-${paidMonth}-${day}T${hour}:${minute}:${second}Z`);
    const amount = Number(payment.amount);
    totalCents += Math.round(amount * 100);
    return [
      { value: paidAt, type: Date, format: 'dd/mm/yyyy hh:mm:ss' },
      { value: methodLabels[payment.method] ?? payment.method },
      { value: payment.id },
      { value: amount, format: currencyFormat },
    ];
  });

  const headings = ['Ngày xác nhận', 'Phương thức', 'Mã giao dịch', 'Số tiền (VND)'];
  const sheetData = [
    [{ value: 'DOANH THU THEO THÁNG', span: 4, fontWeight: 'bold', fontSize: 16, textColor: '#1E3A5F', height: 26 }],
    [{ value: 'Tháng (giờ Việt Nam)' }, { value: month }],
    [{ value: 'Chi nhánh' }, { value: branch, span: 3 }],
    [{ value: 'Tổng doanh thu (VND)', fontWeight: 'bold' }, { value: totalCents / 100, format: currencyFormat, fontWeight: 'bold' }],
    [],
    headings.map((value) => ({ value, fontWeight: 'bold', textColor: '#FFFFFF', backgroundColor: '#1E3A5F', height: 21 })),
    ...rows,
  ];
  if (!rows.length) sheetData.push([{ value: 'Tháng này chưa có giao dịch thành công.', span: 4 }]);

  return writeExcelFile(sheetData, { sheet: 'Doanh thu', columns: [25, 24, 43, 20].map((width) => ({ width })), stickyRowsCount: 6 }).toBlob();
}
