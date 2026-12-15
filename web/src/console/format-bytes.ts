export function formatBytes(value: number) {
  if (value < 1024) return `${Math.round(value)} B`;
  const units = ['B', 'KiB', 'MiB', 'GiB', 'TiB'];
  const index = Math.min(Math.floor(Math.log(value) / Math.log(1024)), units.length - 1);
  const amount = value / 1024 ** index;
  return `${amount.toFixed(amount >= 100 ? 0 : 1)} ${units[index]}`;
}
