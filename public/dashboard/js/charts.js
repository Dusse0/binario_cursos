(function () {
  'use strict';

  const COLORS = {
    teal: '#35C8B3',
    amber: '#EAB96C',
    blue: '#7BAFD1',
    purple: '#A99BD9',
    coral: '#D98276',
    muted: '#7892A3',
    grid: 'rgba(191, 215, 226, 0.10)',
    text: '#9DB1BF'
  };

  const STATUS_COLORS = {
    ATIVA: COLORS.teal,
    CONCLUIDA: COLORS.blue,
    TRANCADA: COLORS.amber,
    SUSPENSA: COLORS.purple,
    CANCELADA: COLORS.coral
  };

  const STATUS_LABELS = {
    ATIVA: 'Ativa',
    CONCLUIDA: 'Concluída',
    TRANCADA: 'Trancada',
    SUSPENSA: 'Suspensa',
    CANCELADA: 'Cancelada'
  };

  const instances = {};

  function chartAvailable() {
    return typeof window.Chart !== 'undefined';
  }

  function showEmpty(canvasId, emptyId, hasData) {
    const canvas = document.getElementById(canvasId);
    const empty = document.getElementById(emptyId);
    if (canvas) canvas.hidden = !hasData;
    if (empty) empty.hidden = hasData;
  }

  function replaceChart(key, canvasId, config) {
    if (!chartAvailable()) return;
    if (instances[key]) instances[key].destroy();
    const canvas = document.getElementById(canvasId);
    if (!canvas) return;
    instances[key] = new window.Chart(canvas, config);
  }

  function sharedScales() {
    return {
      x: {
        grid: { display: false },
        ticks: { color: COLORS.text, font: { family: 'DM Sans', size: 10 } },
        border: { display: false }
      },
      y: {
        beginAtZero: true,
        grid: { color: COLORS.grid, drawTicks: false },
        ticks: { color: COLORS.text, precision: 0, padding: 9, font: { family: 'DM Sans', size: 10 } },
        border: { display: false }
      }
    };
  }

  function renderCategoryChart(rows) {
    const hasData = rows.length > 0;
    showEmpty('categoryChart', 'categoryEmpty', hasData);
    if (!hasData || !chartAvailable()) return;

    const sorted = [...rows].sort((a, b) => b.quantity - a.quantity);
    replaceChart('category', 'categoryChart', {
      type: 'bar',
      data: {
        labels: sorted.map(item => item.label),
        datasets: [{
          data: sorted.map(item => item.quantity),
          backgroundColor: sorted.map((_, index) => index === 0 ? COLORS.teal : 'rgba(123, 175, 209, .62)'),
          borderRadius: 5,
          borderSkipped: false,
          barThickness: 15,
          maxBarThickness: 18
        }]
      },
      options: {
        indexAxis: 'y',
        responsive: true,
        maintainAspectRatio: false,
        animation: { duration: 350 },
        plugins: { legend: { display: false }, tooltip: { displayColors: false } },
        scales: {
          x: { beginAtZero: true, grid: { color: COLORS.grid }, ticks: { color: COLORS.text, precision: 0, font: { family: 'DM Sans', size: 10 } }, border: { display: false } },
          y: { grid: { display: false }, ticks: { color: COLORS.text, font: { family: 'DM Sans', size: 10 } }, border: { display: false } }
        }
      }
    });
  }

  function renderStatusChart(counts) {
    const keys = Object.keys(STATUS_LABELS);
    const values = keys.map(key => Number(counts[key]) || 0);
    const total = values.reduce((sum, value) => sum + value, 0);
    const hasData = total > 0;
    showEmpty('statusChart', 'statusEmpty', hasData);

    const totalElement = document.getElementById('statusChartTotal');
    if (totalElement) totalElement.textContent = total.toLocaleString('pt-BR');

    const legend = document.getElementById('statusLegend');
    if (legend) {
      legend.replaceChildren();
      keys.filter((key, index) => values[index] > 0).forEach(key => {
        const index = keys.indexOf(key);
        const item = document.createElement('div');
        item.className = 'legend-item';
        const swatch = document.createElement('span');
        swatch.className = 'legend-swatch';
        swatch.style.backgroundColor = STATUS_COLORS[key];
        const label = document.createElement('span');
        label.textContent = STATUS_LABELS[key];
        const value = document.createElement('strong');
        value.textContent = values[index].toLocaleString('pt-BR');
        item.append(swatch, label, value);
        legend.append(item);
      });
      if (!hasData) {
        const message = document.createElement('p');
        message.className = 'cell-secondary';
        message.textContent = 'Sem registros';
        legend.append(message);
      }
    }

    if (!hasData || !chartAvailable()) return;
    replaceChart('status', 'statusChart', {
      type: 'doughnut',
      data: {
        labels: keys.map(key => STATUS_LABELS[key]),
        datasets: [{
          data: values,
          backgroundColor: keys.map(key => STATUS_COLORS[key]),
          borderColor: '#152A3D',
          borderWidth: 3,
          hoverOffset: 4
        }]
      },
      options: {
        responsive: true,
        maintainAspectRatio: false,
        cutout: '76%',
        animation: { duration: 350 },
        plugins: { legend: { display: false }, tooltip: { callbacks: { label: context => `${context.label}: ${context.raw}` } } }
      }
    });
  }

  function renderTrendChart(months) {
    const hasData = months.some(item => item.quantity > 0);
    showEmpty('trendChart', 'trendEmpty', hasData);
    if (!hasData || !chartAvailable()) return;

    replaceChart('trend', 'trendChart', {
      type: 'line',
      data: {
        labels: months.map(item => item.label),
        datasets: [{
          label: 'Matrículas',
          data: months.map(item => item.quantity),
          borderColor: COLORS.teal,
          backgroundColor: 'rgba(53, 200, 179, .10)',
          pointBackgroundColor: '#152A3D',
          pointBorderColor: COLORS.teal,
          pointBorderWidth: 2,
          pointRadius: 4,
          pointHoverRadius: 6,
          fill: true,
          tension: .34,
          borderWidth: 2
        }]
      },
      options: {
        responsive: true,
        maintainAspectRatio: false,
        animation: { duration: 350 },
        plugins: { legend: { display: false }, tooltip: { displayColors: false } },
        scales: sharedScales()
      }
    });
  }

  window.BinarioCharts = Object.freeze({
    renderCategoryChart,
    renderStatusChart,
    renderTrendChart,
    statusLabels: STATUS_LABELS
  });
}());
