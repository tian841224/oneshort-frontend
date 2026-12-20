{
  const root = globalThis.document.documentElement;
  try {
    const saved = globalThis.localStorage.getItem('oneshort.theme');
    root.dataset.theme = ['default', 'night', 'henesys', 'ellinia', 'orbis'].includes(saved)
      ? saved
      : 'default';
  } catch {
    root.dataset.theme = 'default';
  }
}
