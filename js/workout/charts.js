// =====================================================================
//  workout/charts.js – one small helper to draw calm Chart.js charts
//  that follow light/dark mode.
// =====================================================================

/**
 * drawChart(canvas, { type: 'bar' | 'line', labels, datasets, yTitle, max })
 * datasets: [{ label, data, color: 'accent' | 'blue' | 'neutral', type? }]
 */
export function drawChart(canvas, { type = 'bar', labels, datasets, yTitle = '', max = undefined }) {
  if (!canvas || !window.Chart) return null;
  window.Chart.getChart(canvas)?.destroy(); // remove an old chart on the same canvas

  const css = getComputedStyle(document.documentElement);
  const color = (name) => css.getPropertyValue(name === 'blue' ? '--blue' : name === 'neutral' ? '--neutral' : '--sage').trim();
  const muted = css.getPropertyValue('--muted').trim();
  const border = css.getPropertyValue('--border').trim();
  window.Chart.defaults.font.family = getComputedStyle(document.body).fontFamily;

  return new window.Chart(canvas, {
    type,
    data: {
      labels,
      datasets: datasets.map(d => ({
        type: d.type || type,
        label: d.label,
        data: d.data,
        backgroundColor: color(d.color),
        borderColor: color(d.color),
        borderRadius: 6,
        maxBarThickness: 34,
        borderWidth: (d.type || type) === 'line' ? 2.5 : 0,
        tension: 0.35,
        pointRadius: 3,
        spanGaps: true,
        yAxisID: d.yAxisID || 'y',
      })),
    },
    options: {
      responsive: true,
      maintainAspectRatio: false,
      plugins: { legend: { display: datasets.length > 1, labels: { color: muted, boxWidth: 12 } } },
      scales: {
        x: { grid: { display: false }, ticks: { color: muted, maxRotation: 0, autoSkip: true } },
        y: {
          beginAtZero: true, max,
          title: { display: !!yTitle, text: yTitle, color: muted },
          ticks: { precision: 0, color: muted },
          grid: { color: border }, border: { display: false },
        },
      },
    },
  });
}
