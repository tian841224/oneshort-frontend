interface Shift {
  startTime: number;
  value: number;
  hadRecentInput: boolean;
}

// CLS 取最高分的位移群組。群組內相鄰位移間隔小於一秒，從第一筆起算未滿五秒。
export function cumulativeLayoutShift(shifts: Shift[]) {
  let highest = 0;
  let score = 0;
  let start = 0;
  let last = -Infinity;
  for (const { startTime, value, hadRecentInput } of shifts) {
    if (hadRecentInput) continue;
    if (startTime - last >= 1000 || startTime - start >= 5000) {
      start = startTime;
      score = 0;
    }
    last = startTime;
    score += value;
    highest = Math.max(highest, score);
  }
  return highest;
}

export async function readHomeMetrics() {
  await document.fonts.ready;
  const weights = new Set<string>();
  document.fonts.forEach((face) => {
    if (face.family.includes('Noto Sans TC') && face.status === 'loaded') weights.add(face.weight);
  });

  // 在互動前收集自導覽開始的紀錄，涵蓋系統字型換成網頁字型後的繪製。
  const entries: PerformanceEntry[] = [];
  const observer = new PerformanceObserver((list) => entries.push(...list.getEntries()));
  const supported = PerformanceObserver.supportedEntryTypes;
  for (const type of ['largest-contentful-paint', 'layout-shift']) {
    if (supported.includes(type)) observer.observe({ type, buffered: true });
  }
  await new Promise<void>((resolve) => {
    requestAnimationFrame(() =>
      requestAnimationFrame(() => {
        resolve();
      }),
    );
  });
  entries.push(...observer.takeRecords());
  observer.disconnect();
  const paints = entries.filter((entry) => entry.entryType === 'largest-contentful-paint');
  return {
    weights: [...weights],
    lcpMs: supported.includes('largest-contentful-paint') ? (paints.at(-1)?.startTime ?? 0) : null,
    shifts: supported.includes('layout-shift')
      ? entries
          .filter((entry) => entry.entryType === 'layout-shift')
          .map((entry) => {
            const { startTime, value, hadRecentInput } = entry as PerformanceEntry & Shift;
            return { startTime, value, hadRecentInput };
          })
      : null,
  };
}
