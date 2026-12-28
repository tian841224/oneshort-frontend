/** 圓形的數字，超過 99 顯示 99+。label 是輔助技術讀到的完整說明。 */
export function Count({
  count,
  label,
  tone = 'primary',
  className,
}: {
  count: number;
  label: string;
  tone?: 'primary' | 'mention';
  className: string;
}) {
  if (!count) return null;
  return (
    <>
      <span
        aria-hidden="true"
        className={
          'grid shrink-0 place-items-center rounded-full px-1 font-bold ' +
          (tone === 'mention' ? 'bg-mention text-on-mention ' : 'bg-primary text-on-primary ') +
          className
        }
      >
        {count > 99 ? '99+' : count}
      </span>
      <span className="sr-only">{label}</span>
    </>
  );
}
