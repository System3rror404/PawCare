import React, { useState, useEffect } from 'react';
import { Shell } from '../components/layout/Shell';
import { Card } from '../components/common/Card';
import { Button } from '../components/common/Button';
import { Input } from '../components/common/Input';
import { Modal } from '../components/common/Modal';
import { Badge } from '../components/common/Badge';
import { Loading } from '../components/common/Loading';
import { EmptyState } from '../components/common/EmptyState';
import { useAuth } from '../context/AuthContext';
import { useApp } from '../context/AppContext';
import * as api from '../api/mockApi';
import { 
  BarChart3, Table2, Calendar, TrendingUp, Download,
  Scissors, UserCog, Percent
} from 'lucide-react';
import { format, startOfMonth, endOfMonth, subMonths } from 'date-fns';

const formatMonth = (month) => format(new Date(`${month}-01T00:00:00`), 'MMM yy');

const formatCompactCurrency = (amount) => {
  const value = Number(amount) || 0;
  if (value >= 1000000) return `PHP ${(value / 1000000).toFixed(1)}m`;
  if (value >= 1000) return `PHP ${(value / 1000).toFixed(1)}k`;
  return `PHP ${Math.round(value)}`;
};

const TrendLineChart = ({ title, data, dataKey, color, formatTick }) => {
  const width = 640;
  const height = 280;
  const plot = { left: 62, top: 18, right: 18, bottom: 52 };
  const plotWidth = width - plot.left - plot.right;
  const plotHeight = height - plot.top - plot.bottom;
  const values = data.map(item => Number(item[dataKey]) || 0);
  const maxValue = Math.max(...values, 1);
  const points = data.map((item, index) => ({
    x: plot.left + (data.length > 1 ? (index / (data.length - 1)) * plotWidth : plotWidth / 2),
    y: plot.top + plotHeight - ((Number(item[dataKey]) || 0) / maxValue) * plotHeight
  }));
  const linePath = points.map((point, index) => `${index === 0 ? 'M' : 'L'} ${point.x} ${point.y}`).join(' ');

  return (
    <Card className="p-5">
      <div className="flex items-center justify-between mb-3">
        <h3 className="font-semibold text-slate-800">{title}</h3>
        <span className="text-xs text-slate-500">Last 12 months</span>
      </div>
      <svg
        viewBox={`0 0 ${width} ${height}`}
        className="w-full h-auto"
        role="img"
        aria-label={`${title}, monthly line chart for the last 12 months`}
      >
        {[0, 1, 2, 3].map(tick => {
          const value = (maxValue * tick) / 3;
          const y = plot.top + plotHeight - (plotHeight * tick) / 3;
          return (
            <g key={tick}>
              <line x1={plot.left} y1={y} x2={width - plot.right} y2={y} stroke="#e2e8f0" strokeDasharray="4 4" />
              <text x={plot.left - 8} y={y + 4} textAnchor="end" fill="#64748b" fontSize="11">
                {formatTick(value)}
              </text>
            </g>
          );
        })}
        <path d={linePath} fill="none" stroke={color} strokeWidth="3" strokeLinecap="round" strokeLinejoin="round" />
        {points.map((point, index) => (
          <circle key={data[index].month} cx={point.x} cy={point.y} r="4" fill="white" stroke={color} strokeWidth="2" />
        ))}
        {data.map((item, index) => (
          <text
            key={item.month}
            x={points[index].x}
            y={height - 18}
            textAnchor="middle"
            fill="#64748b"
            fontSize="10"
          >
            {formatMonth(item.month)}
          </text>
        ))}
      </svg>
    </Card>
  );
};

const drawPdfTrendChart = (doc, { x, y, width, height, title, data, dataKey, color, formatTick }) => {
  doc.setDrawColor(226, 232, 240);
  doc.setFillColor(255, 255, 255);
  doc.roundedRect(x, y, width, height, 3, 3, 'FD');
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(10);
  doc.setTextColor(30, 41, 59);
  doc.text(title, x + 5, y + 8);

  const plot = { left: 15, top: 16, right: 5, bottom: 15 };
  const plotWidth = width - plot.left - plot.right;
  const plotHeight = height - plot.top - plot.bottom;
  const values = data.map(item => Number(item[dataKey]) || 0);
  const maxValue = Math.max(...values, 1);
  const points = data.map((item, index) => ({
    x: x + plot.left + (data.length > 1 ? (index / (data.length - 1)) * plotWidth : plotWidth / 2),
    y: y + plot.top + plotHeight - ((Number(item[dataKey]) || 0) / maxValue) * plotHeight
  }));

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(6);
  doc.setTextColor(100, 116, 139);
  [0, 1, 2, 3].forEach(tick => {
    const value = (maxValue * tick) / 3;
    const lineY = y + plot.top + plotHeight - (plotHeight * tick) / 3;
    doc.setDrawColor(226, 232, 240);
    doc.line(x + plot.left, lineY, x + width - plot.right, lineY);
    doc.text(formatTick(value), x + plot.left - 2, lineY + 1, { align: 'right' });
  });

  doc.setDrawColor(...color);
  doc.setFillColor(...color);
  for (let index = 1; index < points.length; index += 1) {
    doc.line(points[index - 1].x, points[index - 1].y, points[index].x, points[index].y);
  }
  points.forEach((point, index) => {
    doc.circle(point.x, point.y, 0.8, 'F');
    doc.setTextColor(100, 116, 139);
    doc.text(formatMonth(data[index].month), point.x, y + height - 4, { align: 'center' });
  });
};

export const ReportsPage = () => {
  const { user } = useAuth();
  const { addToast } = useApp();
  const [activeTab, setActiveTab] = useState('detailed');
  const [loading, setLoading] = useState(true);
  
  // Date range
  const [startDate, setStartDate] = useState(format(startOfMonth(new Date()), 'yyyy-MM-dd'));
  const [endDate, setEndDate] = useState(format(endOfMonth(new Date()), 'yyyy-MM-dd'));
  
  // Report data
  const [detailedData, setDetailedData] = useState([]);
  const [summaryData, setSummaryData] = useState(null);
  const [statisticalData, setStatisticalData] = useState(null);
  const [invoiceSearch, setInvoiceSearch] = useState('');
  const [selectedInvoice, setSelectedInvoice] = useState(null);

  const canViewInvoices = user?.Role === 'Admin' || user?.Role === 'Cashier';

  useEffect(() => {
    loadReports();
    const refreshReports = () => loadReports();
    window.addEventListener('pawcare:data-changed', refreshReports);
    return () => {
      window.removeEventListener('pawcare:data-changed', refreshReports);
    };
  }, [activeTab, startDate, endDate]);

  const loadReports = async () => {
    setLoading(true);
    try {
      if (activeTab === 'detailed') {
        setDetailedData(await api.getReportDetailed(startDate, endDate));
      } else if (activeTab === 'summary') {
        setSummaryData(await api.getReportSummary(startDate, endDate));
      } else {
        setStatisticalData(await api.getReportStatistical());
      }
    } catch (error) {
      addToast(error.message, 'error');
    } finally {
      setLoading(false);
    }
  };

  const handleExportCSV = () => {
    let csv = '';
    
    if (activeTab === 'detailed') {
      csv = 'Invoice,Date,Customer,Pet,Services,Total,Paid,Balance,Status\n';
      detailedData.forEach(t => {
        csv += `${t.Service_Invoice_Number},${api.formatDateTime(t.Transaction_Date)},${t.Appointment?.Customer_Name || ''},${t.Appointment?.Pet_Name || ''},"${t.Details?.map(d => d.Service_Name).join('; ') || ''}",${t.Total_Amount},${t.Paid_Amount},${t.Balance},${t.Status_Name}\n`;
      });
    } else if (activeTab === 'summary') {
      // Revenue by day
      csv = 'REVENUE BY DAY\nDate,Revenue\n';
      Object.entries(summaryData?.byDay || {}).forEach(([date, amount]) => {
        csv += `${date},${amount}\n`;
      });
      
      csv += '\nREVENUE BY SERVICE\nService,Revenue\n';
      Object.entries(summaryData?.byService || {}).forEach(([service, amount]) => {
        csv += `${service},${amount}\n`;
      });
      
      csv += '\nREVENUE BY PAYMENT METHOD\nMethod,Revenue\n';
      Object.entries(summaryData?.byPaymentMethod || {}).forEach(([method, amount]) => {
        csv += `${method},${amount}\n`;
      });
    } else {
      csv = 'STATISTICAL REPORT\n\n';
      csv += 'Top Services\nService,Count,Revenue\n';
      (statisticalData?.topServices || []).forEach(s => {
        csv += `${s.name},${s.count},${s.revenue}\n`;
      });
      
      csv += '\nTop Groomers\nGroomer,Completed Appointments\n';
      (statisticalData?.topGroomers || []).forEach(g => {
        csv += `${g.name},${g.count}\n`;
      });
      
      csv += `\nDecline Rate,${statisticalData?.cancelRate || 0}%\n`;
      csv += `Average Ticket,${api.formatCurrency(statisticalData?.avgTicket || 0)}\n`;
    }

    const blob = new Blob([csv], { type: 'text/csv' });
    const url = window.URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `pawcare_report_${activeTab}_${format(new Date(), 'yyyy-MM-dd')}.csv`;
    a.click();
    window.URL.revokeObjectURL(url);
    addToast('Report exported successfully', 'success');
  };

  const handleExportPDF = async () => {
    if (!statisticalData) return;

    try {
      const { jsPDF } = await import('jspdf');
      const doc = new jsPDF({ orientation: 'landscape', unit: 'mm', format: 'a4' });
      const pageWidth = doc.internal.pageSize.getWidth();
      const margin = 12;
      const trends = statisticalData.monthlyTrends || [];
      const pdfCurrency = (value) => `PHP ${(Number(value) || 0).toLocaleString('en-PH', {
        minimumFractionDigits: 2,
        maximumFractionDigits: 2
      })}`;

      doc.setProperties({ title: 'PawCare Statistical Report', subject: 'Overall statistics and monthly trends' });
      doc.setFillColor(13, 148, 136);
      doc.rect(0, 0, pageWidth, 28, 'F');
      doc.setTextColor(255, 255, 255);
      doc.setFont('helvetica', 'bold');
      doc.setFontSize(19);
      doc.text('PawCare Statistical Report', margin, 13);
      doc.setFont('helvetica', 'normal');
      doc.setFontSize(9);
      doc.text(`Lifetime totals and monthly trends for the last 12 months | Generated ${format(new Date(), 'dd MMM yyyy')}`, margin, 21);

      doc.setTextColor(30, 41, 59);
      doc.setFont('helvetica', 'bold');
      doc.setFontSize(11);
      doc.text('Overall statistics', margin, 34);

      const metrics = [
        { label: 'Total Revenue', value: pdfCurrency(statisticalData.totalRevenue), color: [13, 148, 136] },
        { label: 'Average Ticket', value: pdfCurrency(statisticalData.avgTicket), color: [22, 163, 74] },
        { label: 'Decline Rate', value: `${Number(statisticalData.cancelRate) || 0}%`, color: [217, 119, 6] },
        { label: 'Total Appointments', value: String(Number(statisticalData.totalAppointments) || 0), color: [51, 65, 85] }
      ];
      const metricGap = 4;
      const metricWidth = (pageWidth - margin * 2 - metricGap * 3) / 4;
      metrics.forEach((metric, index) => {
        const x = margin + index * (metricWidth + metricGap);
        doc.setFillColor(248, 250, 252);
        doc.setDrawColor(226, 232, 240);
        doc.roundedRect(x, 38, metricWidth, 24, 2, 2, 'FD');
        doc.setFont('helvetica', 'normal');
        doc.setFontSize(8);
        doc.setTextColor(100, 116, 139);
        doc.text(metric.label, x + 4, 45);
        doc.setFont('helvetica', 'bold');
        doc.setFontSize(12);
        doc.setTextColor(...metric.color);
        doc.text(metric.value, x + 4, 56);
      });

      const chartGap = 5;
      const chartWidth = (pageWidth - margin * 2 - chartGap) / 2;
      drawPdfTrendChart(doc, {
        x: margin, y: 67, width: chartWidth, height: 72,
        title: 'Monthly revenue', data: trends, dataKey: 'revenue',
        color: [13, 148, 136], formatTick: formatCompactCurrency
      });
      drawPdfTrendChart(doc, {
        x: margin + chartWidth + chartGap, y: 67, width: chartWidth, height: 72,
        title: 'Monthly appointments', data: trends, dataKey: 'appointments',
        color: [217, 119, 6], formatTick: value => String(Math.round(value))
      });

      const drawRanking = (x, title, rows, valueForRow) => {
        const y = 145;
        const width = chartWidth;
        doc.setFillColor(255, 255, 255);
        doc.setDrawColor(226, 232, 240);
        doc.roundedRect(x, y, width, 51, 3, 3, 'FD');
        doc.setFont('helvetica', 'bold');
        doc.setFontSize(10);
        doc.setTextColor(30, 41, 59);
        doc.text(title, x + 5, y + 8);
        doc.setDrawColor(226, 232, 240);
        doc.line(x + 5, y + 11, x + width - 5, y + 11);
        const topRows = (rows || []).slice(0, 5);
        doc.setFont('helvetica', 'normal');
        doc.setFontSize(8);
        if (!topRows.length) {
          doc.setTextColor(100, 116, 139);
          doc.text('No data available', x + 5, y + 23);
          return;
        }
        topRows.forEach((row, index) => {
          const rowY = y + 18 + index * 6;
          doc.setTextColor(51, 65, 85);
          doc.text(`${index + 1}. ${String(row.name || 'Unknown').slice(0, 32)}`, x + 5, rowY);
          doc.setTextColor(13, 148, 136);
          doc.text(valueForRow(row), x + width - 5, rowY, { align: 'right' });
        });
      };

      drawRanking(margin, 'Top services by revenue', statisticalData.topServices, service => pdfCurrency(service.revenue));
      drawRanking(margin + chartWidth + chartGap, 'Top groomers by completed appointments', statisticalData.topGroomers, groomer => `${groomer.count} appointments`);
      doc.setFont('helvetica', 'normal');
      doc.setFontSize(7);
      doc.setTextColor(100, 116, 139);
      doc.text('PawCare | Confidential business report', margin, 204);
      doc.save(`pawcare_statistical_report_${format(new Date(), 'yyyy-MM-dd')}.pdf`);
      addToast('Statistical report downloaded as PDF', 'success');
    } catch (error) {
      addToast(`Unable to generate PDF: ${error.message}`, 'error');
    }
  };

  const tabs = [
    { id: 'detailed', label: 'Detailed', icon: Table2 },
    { id: 'summary', label: 'Summary', icon: BarChart3 },
    { id: 'statistical', label: 'Statistical', icon: TrendingUp }
  ];

  const totalRevenue = Object.values(summaryData?.byDay || {}).reduce((sum, v) => sum + v, 0);
  const filteredTransactions = detailedData.filter(transaction => {
    const query = invoiceSearch.trim().toLowerCase();
    if (!query) return true;
    return [
      transaction.Service_Invoice_Number,
      transaction.Appointment?.Customer_Name,
      transaction.Appointment?.Pet_Name
    ].some(value => value?.toLowerCase().includes(query));
  });

  return (
    <Shell>
      <div className="mb-6">
        <h1 className="text-2xl font-bold text-slate-800">Reports</h1>
        <p className="text-slate-500 mt-1">Analytics and financial reports</p>
      </div>

      {/* Tabs */}
      <Card className="p-1 mb-6 inline-flex">
        {tabs.map(tab => (
          <button
            key={tab.id}
            onClick={() => setActiveTab(tab.id)}
            className={`flex items-center gap-2 px-4 py-2 rounded-lg transition-colors ${
              activeTab === tab.id 
                ? 'bg-primary-600 text-white' 
                : 'text-slate-600 hover:bg-slate-100'
            }`}
          >
            <tab.icon className="w-4 h-4" />
            {tab.label}
          </button>
        ))}
      </Card>

      {/* Date Range (for detailed and summary) */}
      {activeTab !== 'statistical' && (
        <Card className="p-4 mb-6">
          <div className="flex flex-wrap items-end gap-4">
            <Input
              type="date"
              label="Start Date"
              value={startDate}
              onChange={(e) => setStartDate(e.target.value)}
              className="w-40"
            />
            <Input
              type="date"
              label="End Date"
              value={endDate}
              onChange={(e) => setEndDate(e.target.value)}
              className="w-40"
            />
            <div className="flex items-center gap-2 self-end mb-4">
              <Button 
                variant="ghost"
                size="sm"
                className="h-[42px] !py-0 flex items-center whitespace-nowrap"
                onClick={() => {
                  setStartDate(format(startOfMonth(new Date()), 'yyyy-MM-dd'));
                  setEndDate(format(endOfMonth(new Date()), 'yyyy-MM-dd'));
                }}
              >
                This Month
              </Button>
              <Button 
                variant="ghost"
                size="sm"
                className="h-[42px] !py-0 flex items-center whitespace-nowrap"
                onClick={() => {
                  const lastMonth = subMonths(new Date(), 1);
                  setStartDate(format(startOfMonth(lastMonth), 'yyyy-MM-dd'));
                  setEndDate(format(endOfMonth(lastMonth), 'yyyy-MM-dd'));
                }}
              >
                Last Month
              </Button>
            </div>
          </div>
        </Card>
      )}

      {/* Export Button */}
      <div className="flex justify-end gap-2 mb-4">
        {activeTab === 'statistical' && (
          <Button
            variant="primary"
            onClick={handleExportPDF}
            disabled={!statisticalData}
            className="flex items-center gap-2"
          >
            <Download className="w-4 h-4" />
            Download PDF
          </Button>
        )}
        <Button 
          variant="secondary"
          onClick={handleExportCSV}
          className="flex items-center gap-2"
        >
          <Download className="w-4 h-4" />
          Export CSV
        </Button>
      </div>

      {loading ? (
        <Loading text="Generating report..." />
      ) : (
        <>
          {/* Detailed Report */}
          {activeTab === 'detailed' && (
            <Card className="overflow-hidden">
              <div className="p-4 border-b border-slate-100">
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div>
                    <h3 className="font-semibold text-slate-800">Detailed Transactions</h3>
                    <p className="text-sm text-slate-500">{filteredTransactions.length} of {detailedData.length} invoices</p>
                  </div>
                  {canViewInvoices && detailedData.length > 0 && (
                    <Input
                      aria-label="Search invoices"
                      placeholder="Search invoice, customer, or pet"
                      value={invoiceSearch}
                      onChange={(e) => setInvoiceSearch(e.target.value)}
                      className="w-full sm:w-72"
                    />
                  )}
                </div>
              </div>
              
              {filteredTransactions.length === 0 ? (
                <EmptyState
                  title={detailedData.length === 0 ? 'No transactions found' : 'No matching invoices'}
                  description={detailedData.length === 0 ? 'Try adjusting the date range' : 'Try another invoice, customer, or pet'}
                />
              ) : (
                <div className="overflow-x-auto">
                  <table className="w-full">
                    <thead>
                      <tr className="bg-slate-50">
                        <th className="px-4 py-3 text-left text-sm font-semibold text-slate-700">Invoice</th>
                        <th className="px-4 py-3 text-left text-sm font-semibold text-slate-700">Date</th>
                        <th className="px-4 py-3 text-left text-sm font-semibold text-slate-700">Customer</th>
                        <th className="px-4 py-3 text-left text-sm font-semibold text-slate-700">Pet</th>
                        <th className="px-4 py-3 text-left text-sm font-semibold text-slate-700">Services</th>
                        <th className="px-4 py-3 text-right text-sm font-semibold text-slate-700">Total</th>
                        <th className="px-4 py-3 text-right text-sm font-semibold text-slate-700">Paid</th>
                        <th className="px-4 py-3 text-center text-sm font-semibold text-slate-700">Status</th>
                      </tr>
                    </thead>
                    <tbody>
                      {filteredTransactions.map((tx, i) => (
                        <tr key={i} className="border-b border-slate-100 hover:bg-slate-50">
                          <td className="px-4 py-3 text-sm font-medium text-primary-600">
                            {canViewInvoices ? (
                              <button
                                type="button"
                                onClick={() => setSelectedInvoice(tx)}
                                className="hover:underline"
                              >
                                {tx.Service_Invoice_Number}
                              </button>
                            ) : tx.Service_Invoice_Number}
                          </td>
                          <td className="px-4 py-3 text-sm text-slate-600">
                            {api.formatDateTime(tx.Transaction_Date)}
                          </td>
                          <td className="px-4 py-3 text-sm text-slate-800">
                            {tx.Appointment?.Customer_Name || '-'}
                          </td>
                          <td className="px-4 py-3 text-sm text-slate-800">
                            {tx.Appointment?.Pet_Name || '-'}
                          </td>
                          <td className="px-4 py-3 text-sm text-slate-600">
                            {tx.Details?.map(d => d.Service_Name).join(', ') || '-'}
                          </td>
                          <td className="px-4 py-3 text-sm text-right font-medium text-slate-800">
                            {api.formatCurrency(tx.Total_Amount)}
                          </td>
                          <td className="px-4 py-3 text-sm text-right text-green-600">
                            {api.formatCurrency(tx.Paid_Amount)}
                          </td>
                          <td className="px-4 py-3 text-center">
                            <Badge variant={tx.Status_Name === 'Completed' ? 'completed' : 'pending'}>
                              {tx.Status_Name}
                            </Badge>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </Card>
          )}

          <Modal
            isOpen={Boolean(selectedInvoice)}
            onClose={() => setSelectedInvoice(null)}
            title="Invoice Details"
            size="md"
          >
            {selectedInvoice && (
              <div className="space-y-5">
                <div className="flex items-start justify-between gap-4">
                  <div>
                    <p className="text-sm text-slate-500">Invoice Number</p>
                    <p className="text-lg font-semibold text-primary-600">{selectedInvoice.Service_Invoice_Number}</p>
                  </div>
                  <Badge variant={selectedInvoice.Status_Name === 'Completed' ? 'completed' : 'pending'}>
                    {selectedInvoice.Status_Name}
                  </Badge>
                </div>
                <div className="grid grid-cols-2 gap-4 text-sm">
                  <div><p className="text-slate-500">Invoice date</p><p className="font-medium text-slate-800">{api.formatDateTime(selectedInvoice.Invoice_Date)}</p></div>
                  <div><p className="text-slate-500">Transaction date</p><p className="font-medium text-slate-800">{api.formatDateTime(selectedInvoice.Transaction_Date)}</p></div>
                  <div><p className="text-slate-500">Customer</p><p className="font-medium text-slate-800">{selectedInvoice.Appointment?.Customer_Name || '-'}</p></div>
                  <div><p className="text-slate-500">Pet</p><p className="font-medium text-slate-800">{selectedInvoice.Appointment?.Pet_Name || '-'}</p></div>
                </div>
                <div className="border-t border-slate-200 pt-4 space-y-2">
                  {selectedInvoice.Details?.map(detail => (
                    <div key={detail.Transaction_Detail_ID} className="flex justify-between text-sm">
                      <span className="text-slate-600">{detail.Service_Name}</span>
                      <span className="font-medium text-slate-800">{api.formatCurrency(detail.Unit_Price)}</span>
                    </div>
                  ))}
                </div>
                <div className="border-t border-slate-200 pt-4 space-y-2 text-sm">
                  <div className="flex justify-between"><span className="text-slate-500">Total</span><span className="font-semibold">{api.formatCurrency(selectedInvoice.Total_Amount)}</span></div>
                  <div className="flex justify-between text-green-600"><span>Paid</span><span>{api.formatCurrency(selectedInvoice.Paid_Amount)}</span></div>
                  <div className="flex justify-between text-red-600"><span>Balance</span><span>{api.formatCurrency(selectedInvoice.Balance)}</span></div>
                </div>
              </div>
            )}
          </Modal>

          {/* Summary Report */}
          {activeTab === 'summary' && summaryData && (
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
              {/* Revenue by Day */}
              <Card className="p-6">
                <h3 className="font-semibold text-slate-800 mb-4 flex items-center gap-2">
                  <Calendar className="w-5 h-5 text-primary-600" /> Revenue by Day
                </h3>
                
                {Object.keys(summaryData.byDay).length === 0 ? (
                  <p className="text-slate-500 text-center py-8">No data available</p>
                ) : (
                  <div className="space-y-3">
                    {Object.entries(summaryData.byDay)
                      .sort(([a], [b]) => b.localeCompare(a))
                      .map(([date, amount]) => {
                        const maxAmount = Math.max(...Object.values(summaryData.byDay));
                        const percentage = (amount / maxAmount) * 100;
                        return (
                          <div key={date}>
                            <div className="flex justify-between text-sm mb-1">
                              <span className="text-slate-600">{date}</span>
                              <span className="font-medium text-slate-800">{api.formatCurrency(amount)}</span>
                            </div>
                            <div className="h-2 bg-slate-100 rounded-full overflow-hidden">
                              <div 
                                className="h-full bg-primary-500 rounded-full transition-all"
                                style={{ width: `${percentage}%` }}
                              />
                            </div>
                          </div>
                        );
                      })}
                  </div>
                )}
              </Card>

              {/* Revenue by Service */}
              <Card className="p-6">
                <h3 className="font-semibold text-slate-800 mb-4 flex items-center gap-2">
                  <Scissors className="w-5 h-5 text-primary-600" /> Revenue by Service
                </h3>
                
                {Object.keys(summaryData.byService).length === 0 ? (
                  <p className="text-slate-500 text-center py-8">No data available</p>
                ) : (
                  <div className="space-y-3">
                    {Object.entries(summaryData.byService)
                      .sort(([,a], [,b]) => b - a)
                      .map(([service, amount]) => {
                        const maxAmount = Math.max(...Object.values(summaryData.byService));
                        const percentage = (amount / maxAmount) * 100;
                        return (
                          <div key={service}>
                            <div className="flex justify-between text-sm mb-1">
                              <span className="text-slate-600">{service}</span>
                              <span className="font-medium text-slate-800">{api.formatCurrency(amount)}</span>
                            </div>
                            <div className="h-2 bg-slate-100 rounded-full overflow-hidden">
                              <div 
                                className="h-full bg-teal-500 rounded-full transition-all"
                                style={{ width: `${percentage}%` }}
                              />
                            </div>
                          </div>
                        );
                      })}
                  </div>
                )}
              </Card>

              {/* Revenue by Payment Method */}
              <Card className="p-6 lg:col-span-2">
                <h3 className="font-semibold text-slate-800 mb-4 flex items-center gap-2">
                  <TrendingUp className="w-5 h-5 text-primary-600" /> Revenue by Payment Method
                </h3>
                
                {Object.keys(summaryData.byPaymentMethod).length === 0 ? (
                  <p className="text-slate-500 text-center py-8">No data available</p>
                ) : (
                  <div className="grid grid-cols-2 md:grid-cols-5 gap-4">
                    {Object.entries(summaryData.byPaymentMethod)
                      .sort(([,a], [,b]) => b - a)
                      .map(([method, amount]) => (
                        <div key={method} className="bg-slate-50 rounded-xl p-4 text-center">
                          <p className="text-sm text-slate-500 mb-1">{method}</p>
                          <p className="text-xl font-bold text-primary-600">{api.formatCurrency(amount)}</p>
                        </div>
                      ))}
                  </div>
                )}

                <div className="mt-6 pt-6 border-t border-slate-200">
                  <div className="flex justify-between items-center">
                    <span className="text-lg font-semibold text-slate-800">Total Revenue</span>
                    <span className="text-2xl font-bold text-primary-600">{api.formatCurrency(totalRevenue)}</span>
                  </div>
                </div>
              </Card>
            </div>
          )}

          {/* Statistical Report */}
          {activeTab === 'statistical' && statisticalData && (
            <div className="space-y-6">
              {/* Key Metrics */}
              <div className="grid grid-cols-1 md:grid-cols-4 gap-4">
                <Card className="p-6 text-center">
                  <p className="text-3xl font-bold text-primary-600">{api.formatCurrency(statisticalData.totalRevenue)}</p>
                  <p className="text-sm text-slate-500 mt-1">Total Revenue</p>
                </Card>
                <Card className="p-6 text-center">
                  <p className="text-3xl font-bold text-green-600">{api.formatCurrency(statisticalData.avgTicket)}</p>
                  <p className="text-sm text-slate-500 mt-1">Average Ticket</p>
                </Card>
                <Card className="p-6 text-center">
                  <p className="text-3xl font-bold text-amber-600">{statisticalData.cancelRate}%</p>
                  <p className="text-sm text-slate-500 mt-1">Decline Rate</p>
                </Card>
                <Card className="p-6 text-center">
                  <p className="text-3xl font-bold text-slate-600">{statisticalData.totalAppointments}</p>
                  <p className="text-sm text-slate-500 mt-1">Total Appointments</p>
                </Card>
              </div>

              <div className="grid grid-cols-1 xl:grid-cols-2 gap-6">
                <TrendLineChart
                  title="Monthly Revenue"
                  data={statisticalData.monthlyTrends || []}
                  dataKey="revenue"
                  color="#0d9488"
                  formatTick={formatCompactCurrency}
                />
                <TrendLineChart
                  title="Monthly Appointments"
                  data={statisticalData.monthlyTrends || []}
                  dataKey="appointments"
                  color="#d97706"
                  formatTick={value => String(Math.round(value))}
                />
              </div>

              <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
                {/* Top Services */}
                <Card className="p-6">
                  <h3 className="font-semibold text-slate-800 mb-4 flex items-center gap-2">
                    <Scissors className="w-5 h-5 text-primary-600" /> Top Services
                  </h3>
                  
                  {statisticalData.topServices.length === 0 ? (
                    <p className="text-slate-500 text-center py-8">No data available</p>
                  ) : (
                    <div className="space-y-4">
                      {statisticalData.topServices.map((service, i) => (
                        <div key={service.name} className="flex items-center gap-4">
                          <div className={`w-8 h-8 rounded-full flex items-center justify-center font-bold text-sm ${
                            i === 0 ? 'bg-amber-100 text-amber-700' :
                            i === 1 ? 'bg-slate-200 text-slate-600' :
                            i === 2 ? 'bg-orange-100 text-orange-700' :
                            'bg-slate-100 text-slate-500'
                          }`}>
                            {i + 1}
                          </div>
                          <div className="flex-1">
                            <p className="font-medium text-slate-800">{service.name}</p>
                            <p className="text-sm text-slate-500">{service.count} transactions</p>
                          </div>
                          <p className="font-bold text-primary-600">{api.formatCurrency(service.revenue)}</p>
                        </div>
                      ))}
                    </div>
                  )}
                </Card>

                {/* Top Groomers */}
                <Card className="p-6">
                  <h3 className="font-semibold text-slate-800 mb-4 flex items-center gap-2">
                    <UserCog className="w-5 h-5 text-primary-600" /> Top Groomers
                  </h3>
                  
                  {statisticalData.topGroomers.length === 0 ? (
                    <p className="text-slate-500 text-center py-8">No data available</p>
                  ) : (
                    <div className="space-y-4">
                      {statisticalData.topGroomers.map((groomer, i) => (
                        <div key={groomer.name} className="flex items-center gap-4">
                          <div className={`w-8 h-8 rounded-full flex items-center justify-center font-bold text-sm ${
                            i === 0 ? 'bg-amber-100 text-amber-700' :
                            i === 1 ? 'bg-slate-200 text-slate-600' :
                            i === 2 ? 'bg-orange-100 text-orange-700' :
                            'bg-slate-100 text-slate-500'
                          }`}>
                            {i + 1}
                          </div>
                          <div className="flex-1">
                            <p className="font-medium text-slate-800">{groomer.name}</p>
                            <p className="text-sm text-slate-500">{groomer.count} appointments</p>
                          </div>
                        </div>
                      ))}
                    </div>
                  )}
                </Card>
              </div>
            </div>
          )}
        </>
      )}
    </Shell>
  );
};

export default ReportsPage;
