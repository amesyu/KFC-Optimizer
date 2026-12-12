import React from 'react'

const paths = {
  edit: 'M13 6l5 5M4 15 16 3a2 2 0 0 1 3 0l2 2a2 2 0 0 1 0 3L9 20l-6 1z',
  copy: 'M9 9h12v12H9zM15 6V3H3v12h3',
  tools: 'M9 3h6l.5 2.5 2 1.2 2.4-.8 2.6 4.4L20 12l.1 1 2 1.6-2.7 4.5-2.5-.8-1.8 1-.5 2.5H9l-.6-2.5-1.8-1-2.5.8-2.7-4.5L4 13v-2L1.7 9.6l2.6-4.4 2.5.8 1.8-1zM15.5 12a3.5 3.5 0 1 1-7 0 3.5 3.5 0 0 1 7 0',

  order: 'M4 3v5a3 3 0 0 0 6 0V3M7 3v18M19 21V3c-3 1-5 5-5 10h5',
  settings: 'M3 6h4m4 0h10M3 18h10m4 0h4M3 12h10m4 0h4M11 6a2 2 0 1 1-4 0 2 2 0 0 1 4 0M17 12a2 2 0 1 1-4 0 2 2 0 0 1 4 0M17 18a2 2 0 1 1-4 0 2 2 0 0 1 4 0',
  layers: 'M2 7l10-5 10 5-10 5zM2 12l10 5 10-5M2 17l10 5 10-5',
  down: 'M6 9l6 6 6-6',
  right: 'M9 6l6 6-6 6',
  search: 'M18 10.5a7.5 7.5 0 1 1-15 0 7.5 7.5 0 0 1 15 0ZM16 16l5 5',
  grid: 'M3 3h7v7H3zM14 3h7v7h-7zM3 14h7v7H3zM14 14h7v7h-7z',
  chicken: 'M9.4 14.6c-2.7-2.7-.8-7 1.6-9.4a6 6 0 0 1 8.5 8.5c-2.4 2.4-7.4 3.6-10.1.9ZM8.2 12.6l-3 3a2.1 2.1 0 1 0-.9 4.1 2.1 2.1 0 1 0 4.1-.9l3-3M14 7q2-1 3 .5',
  burger: 'M3 10a9 7 0 0 1 18 0zM3 17h18q0 4-4 4H7q-4 0-4-4ZM2 14l4-1 4 1 4-1 4 1 4-1M10 6h.1M14 7h.1',
  wrap: 'M5 9l5 13h5l4-13M6 12l13-3-11 8M5 9q-3-5 2-5 2-4 6-1 5-2 5 2 4 0 1 4M11 7l2-1',
  fries: 'M4 10q8 5 16 0l-2 11H6zM6 11 4 4l3-1 2 8M10 11V2h4v9M15 11l2-8 3 1-2 7',
  drink: 'M5 8h14l-2 14H7zM4 8h16M12 8l2-5 5-1M6 14h12',
  more: 'M4 12h.2m7.7 0h.2m7.7 0h.2',
  bag: 'M4 7h16l1 14H3zM8 10V6a4 4 0 0 1 8 0v4',
  plus: 'M5 12h14M12 5v14',
  minus: 'M5 12h14',
  close: 'M6 6l12 12M6 18 18 6',
  trash: 'M3 6h18M9 6V3h6v3M6 6l1 15h10l1-15M10 10v7M14 10v7',
  calculator: 'M7 2h10a2 2 0 0 1 2 2v16a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2ZM9 7h6M9 11h.1m3 0h.1m3 0h.1M9 14.5h.1m3 0h.1m3 0V18M9 18h.1m3 0h.1',
  folder: 'M2 6a2 2 0 0 1 2-2h5l2 3h9a2 2 0 0 1 2 2v9a2 2 0 0 1-2 2H4a2 2 0 0 1-2-2z',
  save: 'M4 3h13l4 4v14H3V3zM8 3v6h8V3M8 21v-8h8v8',
  check: 'M4 12l5 5L20 6',
}

export default function Icon({ name, size = 20 }) {
  return <svg aria-hidden="true" width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={name === 'more' ? 3.5 : 1.9} strokeLinecap="round" strokeLinejoin="round">
    <path d={paths[name]} />
  </svg>
}
