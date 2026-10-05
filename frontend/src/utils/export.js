/**
 * Data Export Utility
 * Export market data, orders, and analytics to various formats
 */

/**
 * Export data to CSV format
 */
export const exportToCSV = (data, filename = 'export.csv') => {
  if (!data || data.length === 0) {
    console.warn('No data to export');
    return false;
  }

  try {
    // Get headers from first object
    const headers = Object.keys(data[0]);
    
    // Create CSV content
    let csvContent = headers.join(',') + '\n';
    
    data.forEach(row => {
      const values = headers.map(header => {
        const value = row[header];
        // Escape quotes and wrap in quotes if contains comma
        if (typeof value === 'string' && (value.includes(',') || value.includes('"'))) {
          return `"${value.replace(/"/g, '""')}"`;
        }
        return value ?? '';
      });
      csvContent += values.join(',') + '\n';
    });

    // Create blob and download
    downloadFile(csvContent, filename, 'text/csv;charset=utf-8;');
    return true;
  } catch (error) {
    console.error('CSV export error:', error);
    return false;
  }
};

/**
 * Export data to JSON format
 */
export const exportToJSON = (data, filename = 'export.json') => {
  try {
    const jsonContent = JSON.stringify(data, null, 2);
    downloadFile(jsonContent, filename, 'application/json;charset=utf-8;');
    return true;
  } catch (error) {
    console.error('JSON export error:', error);
    return false;
  }
};

/**
 * Export price history
 */
export const exportPriceHistory = (market, prices, dates, format = 'csv') => {
  try {
    const data = dates.map((date, index) => ({
      date,
      price: prices[index],
      market,
      timestamp: new Date().toISOString()
    }));

    const filename = `${market}_history_${new Date().toISOString().split('T')[0]}.${format === 'json' ? 'json' : 'csv'}`;
    
    if (format === 'json') {
      return exportToJSON(data, filename);
    } else {
      return exportToCSV(data, filename);
    }
  } catch (error) {
    console.error('Export price history error:', error);
    return false;
  }
};

/**
 * Export trading orders
 */
export const exportOrders = (orders, format = 'csv') => {
  try {
    const data = orders.map(order => ({
      'ID': order.id || '',
      'Símbolo': order.symbol || '',
      'Tipo': order.type || '',
      'Cantidad': order.quantity || '',
      'Precio': order.price || '',
      'Monto Total': (order.quantity * order.price) || '',
      'Estado': order.status || '',
      'Fecha': order.timestamp || '',
      'PnL': order.pnl || ''
    }));

    const filename = `ordenes_${new Date().toISOString().split('T')[0]}.${format === 'json' ? 'json' : 'csv'}`;
    
    if (format === 'json') {
      return exportToJSON(data, filename);
    } else {
      return exportToCSV(data, filename);
    }
  } catch (error) {
    console.error('Export orders error:', error);
    return false;
  }
};

/**
 * Export technical analysis report
 */
export const exportAnalysisReport = (analysis, format = 'csv') => {
  try {
    const data = Array.isArray(analysis) ? analysis : [analysis];
    
    const formatted = data.map(item => ({
      'Mercado': item.market || '',
      'RSI': item.rsi?.toFixed(2) || '',
      'Tendencia RSI': item.rsi > 70 ? 'Overbought' : item.rsi < 30 ? 'Oversold' : 'Normal',
      'EMA 9': item.ema9?.toFixed(2) || '',
      'EMA 21': item.ema21?.toFixed(2) || '',
      'MACD': item.macd?.toFixed(2) || '',
      'Volatilidad': item.volatility?.toFixed(2) || '',
      'Volumen': item.volume || '',
      'Precio': item.price?.toFixed(2) || '',
      'Recomendación': item.recommendation || '',
      'Confianza': (item.confidence * 100).toFixed(1) + '%' || '',
      'Timestamp': item.timestamp || ''
    }));

    const filename = `analisis_tecnico_${new Date().toISOString().split('T')[0]}.${format === 'json' ? 'json' : 'csv'}`;
    
    if (format === 'json') {
      return exportToJSON(data, filename);
    } else {
      return exportToCSV(formatted, filename);
    }
  } catch (error) {
    console.error('Export analysis report error:', error);
    return false;
  }
};

/**
 * Export performance report
 */
export const exportPerformanceReport = (stats) => {
  try {
    const report = {
      'Fecha de Reporte': new Date().toISOString(),
      'Total de Operaciones': stats.totalTrades || 0,
      'Operaciones Ganadoras': stats.winTrades || 0,
      'Operaciones Perdedoras': stats.lossTrades || 0,
      'Win Rate (%)': stats.winRate?.toFixed(2) || 0,
      'Ganancia Total': stats.totalProfit?.toFixed(2) || 0,
      'Pérdida Total': stats.totalLoss?.toFixed(2) || 0,
      'P&L Neto': stats.netPnL?.toFixed(2) || 0,
      'ROI (%)': stats.roi?.toFixed(2) || 0,
      'Sharpe Ratio': stats.sharpeRatio?.toFixed(2) || '',
      'Max Drawdown (%)': stats.maxDrawdown?.toFixed(2) || '',
      'Promedio Ganancia': stats.avgWin?.toFixed(2) || 0,
      'Promedio Pérdida': stats.avgLoss?.toFixed(2) || 0,
      'Profit Factor': stats.profitFactor?.toFixed(2) || ''
    };

    const csvContent = Object.entries(report)
      .map(([key, value]) => `"${key}","${value}"`)
      .join('\n');

    const filename = `reporte_rendimiento_${new Date().toISOString().split('T')[0]}.csv`;
    downloadFile(csvContent, filename, 'text/csv;charset=utf-8;');
    return true;
  } catch (error) {
    console.error('Export performance report error:', error);
    return false;
  }
};

/**
 * Helper function to download file
 */
const downloadFile = (content, filename, mimeType) => {
  const element = document.createElement('a');
  element.setAttribute('href', `data:${mimeType}base64,${btoa(unescape(encodeURIComponent(content)))}`);
  element.setAttribute('download', filename);
  element.style.display = 'none';
  
  document.body.appendChild(element);
  element.click();
  document.body.removeChild(element);
};

/**
 * Copy to clipboard
 */
export const copyToClipboard = (text) => {
  try {
    navigator.clipboard.writeText(text);
    return true;
  } catch (error) {
    console.error('Copy to clipboard error:', error);
    return false;
  }
};

/**
 * Generate trading report summary
 */
export const generateTradingSummary = (orders) => {
  if (!orders || orders.length === 0) {
    return {
      totalTrades: 0,
      winTrades: 0,
      lossTrades: 0,
      winRate: 0,
      totalProfit: 0,
      totalLoss: 0,
      netPnL: 0
    };
  }

  let totalTrades = 0;
  let winTrades = 0;
  let lossTrades = 0;
  let totalProfit = 0;
  let totalLoss = 0;

  orders.forEach(order => {
    if (order.status === 'completed') {
      totalTrades++;
      const pnl = order.pnl || 0;
      
      if (pnl > 0) {
        winTrades++;
        totalProfit += pnl;
      } else if (pnl < 0) {
        lossTrades++;
        totalLoss += Math.abs(pnl);
      }
    }
  });

  const winRate = totalTrades > 0 ? (winTrades / totalTrades) * 100 : 0;
  const netPnL = totalProfit - totalLoss;

  return {
    totalTrades,
    winTrades,
    lossTrades,
    winRate,
    totalProfit,
    totalLoss,
    netPnL,
    profitFactor: totalLoss > 0 ? totalProfit / totalLoss : 0,
    avgWin: winTrades > 0 ? totalProfit / winTrades : 0,
    avgLoss: lossTrades > 0 ? totalLoss / lossTrades : 0
  };
};

const exportModule = {
  exportToCSV,
  exportToJSON,
  exportPriceHistory,
  exportOrders,
  exportAnalysisReport,
  exportPerformanceReport,
  copyToClipboard,
  generateTradingSummary
};

export default exportModule;
