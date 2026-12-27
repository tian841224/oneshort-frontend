const sizes = {
  mini: 'size-5 text-xs',
  trigger: 'size-7.5 text-sm',
  member: 'size-8 text-md',
  chat: 'size-8.5 text-md',
  menu: 'size-9 text-lg',
  list: 'size-10 text-prominent',
  card: 'size-13 text-xl',
};

export function Initial({
  name,
  size = 'trigger',
  other = false,
}: {
  name: string;
  size?: keyof typeof sizes;
  other?: boolean;
}) {
  return (
    <span
      aria-hidden="true"
      className={
        'grid shrink-0 place-items-center rounded-full font-bold ' +
        (other ? 'bg-other-role text-other-role-text ' : 'bg-badge text-badge-text ') +
        sizes[size]
      }
    >
      {Array.from(name)[0]}
    </span>
  );
}
