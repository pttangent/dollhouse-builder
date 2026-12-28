const paths={
  walk:'M13 5a2 2 0 1 0 0-4 2 2 0 0 0 0 4M6 13l2-4 5-2 3 5 4 1m-7-6-2 8 4 2 1 5m-5-7-5 7',
  exterior:'M2 10 9 4l8 6v11H2zM9 4h7l6 6v11h-5M6 21v-7h5v7m6-11h5',
  heart:'M12 21 3 12a5.6 5.6 0 0 1 9-7 5.6 5.6 0 0 1 9 7z',
  recent:'M3 11a9 9 0 1 1 2 7M3 5v6h5m4-4v6l4 2',
  ruler:'M3 7h18v10H3zM7 7v5m5-5v3m5-3v5',
  info:'M21 12a9 9 0 1 1-18 0 9 9 0 1 1 18 0M12 12v5m0-10v1',
  table:'M2 8h20v3H2zM5 11v9m14-9v9',
  bed:'M3 20V5m0 11h18v4m0-4v-6H9v6M4 10h4v5',
  storage:'M4 3h16v18H4zM4 12h16M10 7h4m-4 9h4',
  lighting:'M5 13l3-9h8l3 9zM12 13v7m-5 0h10',
  av:'M2 5h20v13H2zM9 21h6',
  computer:'M4 4h16v13H4zM2 20h20',
  kitchen:'M3 5h18v16H3zM3 10h18M7 7h1m3 0h1M7 13h10v5H7z',
  bath:'M2 12h20m-19 0q0 8 9 8t9-8M5 12V5a2 2 0 0 1 4 0',
  appliance:'M5 2h14v20H5zM5 7h14M16 14a4 4 0 1 1-8 0 4 4 0 1 1 8 0',
  tableware:'M3 6h14v7a7 7 0 0 1-14 0zM17 8h3a3 3 0 0 1 0 6h-3M3 21h16',
  rug:'M5 5h14v14H5zM3 7h2m-2 5h2m-2 5h2M19 7h2m-2 5h2m-2 5h2',
  decor:'M3 4h18v16H3zM3 17l6-7 5 5 3-3 4 4',
  books:'M4 3h4v18H4zM9 6h4v15H9zM14 6l3-1 4 15-3 1z',
  plant:'M12 14Q1 14 3 4q9 0 9 10 0-8 9-9 0 9-9 9v2m-5 0h10l-1 6H8z',
  toy:'M6 11a6 6 0 1 1 12 0v8H6zM9 11h.1m5.9 0h.1M12 4V2',
  outdoor:'M3 11a9 8 0 0 1 18 0H3m9 0v10m-4 0h8',
  pet:'M4 9V3l5 4h6l5-4v10a8 8 0 0 1-16 0zM9 12h.1m5.9 0h.1M11 16h2',
  chair:'M5 11V6Q5 3 8 3h8q3 0 3 3v5M5 17v4m14-4v4M3 10q-2 0-2 2v4q0 2 2 2h18q2 0 2-2v-4a2 2 0 0 0-4 0v2H5v-2q0-2-2-2',
  build:'M3 3h18v18H3zM3 11h7m4 0h7M10 3v8m0 4v6',
  paint:'M3 4h15v6H3zM18 7h3v6h-9v3m-1 0h2v5h-2z',
  list:'M8 5h13M8 12h13M8 19h13M3 5h.3M3 12h.3M3 19h.3',
  undo:'m9 5-6 6 6 6M3 11h11q7 0 7 8',
  redo:'m15 5 6 6-6 6m6-6H10q-7 0-7 8',
  check:'M21 12a9 9 0 1 1-18 0 9 9 0 0 1 18 0M8 12l3 3 5-6',
  link:'M10 7l2-2a5 5 0 0 1 7 7l-2 2m-3 3-2 2a5 5 0 0 1-7-7l2-2m2 5 6-6',
  export:'M12 3v12m-5-5 5 5 5-5M4 15v5h16v-5',
  sun:'M17 12a5 5 0 1 1-10 0 5 5 0 0 1 10 0M12 1v2m0 18v2M1 12h2m18 0h2M4 4l1.6 1.6m12.8 12.8L20 20M4 20l1.6-1.6M18.4 5.6 20 4',
  search:'M17 10a7 7 0 1 1-14 0 7 7 0 0 1 14 0m-2 5 6 6',
  room:'M3 8V3h5m8 0h5v5m0 8v5h-5m-8 0H3v-5M12 8v8m-4-4h8',
  wall:'M10 3h4v18h-4zM1 12h6m-3-3-3 3 3 3m13-3h6m-3-3 3 3-3 3',
  door:'M3 21h18M5 21V3h14v18M14 12h1',
  window:'M4 3h16v17H4zM12 3v17M4 11h16M2 21h20',
  box:'m12 2 9 5v10l-9 5-9-5V7zM3 7l9 5 9-5m-9 5v10',
  front:'M3 21V10l9-7 9 7v11zM9 21v-8h6v8',
  top:'M3 3h18v18H3zM3 10h10m0-7v11m0 4v3',
  panel:'M3 4h18v16H3zM9 4v16',
  power:'M12 2v10M7 5a9 9 0 1 0 10 0',
  rotate:'M4 8a9 9 0 1 1 0 8m0-13v5h5',
  bin:'M3 6h18M9 6V3h6v3M5 6l1 15h12l1-15M10 10v7m4-7v7',
  close:'m5 5 14 14M19 5 5 19',
  plus:'M5 12h14M12 5v14'
}
export function icons() {
  for (const el of document.querySelectorAll('[data-icon]')) {
    el.insertAdjacentHTML('afterbegin','<svg aria-hidden="true" viewBox="0 0 24 24"><path d="'+paths[el.dataset.icon]+'"/></svg>')
  }
}

export function icon(key) {
  const svg=document.createElementNS('http://www.w3.org/2000/svg','svg')
  svg.setAttribute('viewBox','0 0 24 24')
  svg.setAttribute('aria-hidden','true')
  const path=document.createElementNS(svg.namespaceURI,'path')
  path.setAttribute('d',paths[key==='seating'?'chair':key]??paths.box)
  svg.append(path)
  return svg
}
