/** 線のアイコン（24px・線幅 1.75）。外部のアイコン集は使わない。 */
const PATHS = {
  home: 'M3.5 10.5 12 4l8.5 6.5V20a.5.5 0 0 1-.5.5h-5v-6h-6v6H4a.5.5 0 0 1-.5-.5z',
  book: 'M5 4.5h10.5a2 2 0 0 1 2 2V20H7a2 2 0 0 1-2-2zM5 18a2 2 0 0 1 2-2h10.5M9 8.5h5',
  cheki: 'M5.5 3.5h13v17h-13zM7.5 5.5h9v10h-9z',
  log: 'M4 5.5h16v14H4zM4 9.5h16M8.5 3.5v4M15.5 3.5v4M8 13h3M8 16h6',
  user: 'M12 12a4 4 0 1 0 0-8 4 4 0 0 0 0 8zM4.5 20.5c.8-3.6 3.8-5.5 7.5-5.5s6.7 1.9 7.5 5.5',
  search: 'M10.5 17a6.5 6.5 0 1 0 0-13 6.5 6.5 0 0 0 0 13zM15.2 15.2 20 20',
  back: 'M15 5l-7 7 7 7',
  chevron: 'M9.5 5.5 16 12l-6.5 6.5',
  plus: 'M12 5v14M5 12h14',
  close: 'M6 6l12 12M18 6 6 18',
  share: 'M12 3.5v11M8 7.5l4-4 4 4M6 11H4.5v9.5h15V11H18',
  external: 'M13.5 4.5h6v6M19.5 4.5 11 13M17 14v5.5H4.5V7H10',
  star: 'M12 3.8l2.5 5.2 5.6.7-4.1 3.9 1 5.6L12 16.5l-5 2.7 1-5.6-4.1-3.9 5.6-.7z',
  edit: 'M4 20h4L19 9l-4-4L4 16zM13.5 6.5l4 4',
  trash: 'M5 7h14M10 7V4.5h4V7M7 7l1 13h8l1-13',
  rotate: 'M5 12a7 7 0 1 0 2.1-5M5 4v4h4',
  camera: 'M3.5 7.5h4l1.5-2.5h6l1.5 2.5h4v12h-17zM12 17a3.5 3.5 0 1 0 0-7 3.5 3.5 0 0 0 0 7z',
  image: 'M4 5h16v14H4zM4 15l4.5-4.5 4 4 2.5-2.5L20 17M15.5 9.5h.01',
  bell: 'M6 16.5V11a6 6 0 0 1 12 0v5.5l1.5 2H4.5zM10 20.5h4',
  palette: 'M12 3.5a8.5 8.5 0 1 0 0 17c1.2 0 1.6-.8 1.3-1.7-.5-1.4.3-2.3 1.7-2.3H18a2.5 2.5 0 0 0 2.5-2.5A8.5 8.5 0 0 0 12 3.5zM7.5 12h.01M9.5 8h.01M14.5 8h.01',
  gear: 'M12 15a3 3 0 1 0 0-6 3 3 0 0 0 0 6zM12 2.5v3M12 18.5v3M2.5 12h3M18.5 12h3M5.3 5.3l2.1 2.1M16.6 16.6l2.1 2.1M5.3 18.7l2.1-2.1M16.6 7.4l2.1-2.1',
  key: 'M14.5 9.5a4 4 0 1 1-8 0 4 4 0 0 1 8 0zM13.5 12.5 20 19v1.5h-2.5V19H16v-1.5h-1.5L11.5 13.5',
  card: 'M3.5 6h17v12h-17zM3.5 10h17M7 14.5h4',
  heart: 'M12 19.5s-7.5-4.6-7.5-10A4 4 0 0 1 12 7.3a4 4 0 0 1 7.5 2.2c0 5.4-7.5 10-7.5 10z',
  calendar: 'M4 5.5h16v14H4zM4 9.5h16M8.5 3.5v4M15.5 3.5v4',
  check: 'M5 12.5l4.5 4.5L19 7.5',
  cake: 'M4.5 20.5h15v-8h-15zM4.5 15.5c2.5 1.5 4.5-1.5 7.5 0s5 1.5 7.5 0M12 12.5V9M12 5.5c-.8.9-.8 1.9 0 2.5.8-.6.8-1.6 0-2.5z',
  filter: 'M4 6h16M7 12h10M10 18h4',
  download: 'M12 4v11M7.5 10.5 12 15l4.5-4.5M5 19.5h14',
  link: 'M10 14a4 4 0 0 0 5.7 0l3-3a4 4 0 0 0-5.7-5.7l-1 1M14 10a4 4 0 0 0-5.7 0l-3 3a4 4 0 0 0 5.7 5.7l1-1',
  more: 'M5.5 12h.01M12 12h.01M18.5 12h.01',
  sort: 'M7 4.5v15M4 16.5l3 3 3-3M17 19.5v-15M14 7.5l3-3 3 3',
  info: 'M12 20.5a8.5 8.5 0 1 0 0-17 8.5 8.5 0 0 0 0 17zM12 11v5.5M12 7.5h.01',
} as const;

export type IconName = keyof typeof PATHS;

export function Icon({ name, size = 24, filled = false, title }: { name: IconName; size?: number; filled?: boolean; title?: string }) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill={filled ? 'currentColor' : 'none'}
      stroke="currentColor"
      strokeWidth={1.75}
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden={title ? undefined : true}
      role={title ? 'img' : undefined}
      focusable="false"
    >
      {title && <title>{title}</title>}
      <path d={PATHS[name]} />
    </svg>
  );
}
