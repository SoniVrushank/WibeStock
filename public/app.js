'use strict';
const get = id => document.getElementById(id);
const pageSize = 12;
let catalogue = [];
let page = 0;
let savedOnly = false;
let selected = '';
let watchlist = new Set();
let storageAvailable = true;
try {
  const saved = JSON.parse(localStorage.getItem('wibe-favorites') || '[]');
  if (Array.isArray(saved)) watchlist = new Set(saved);
} catch {
  storageAvailable = false;
}
const formatCount = new Intl.NumberFormat('en-IN');
function element(tag, text, className) {
  const node = document.createElement(tag);
  if (text) node.textContent = text;
  if (className) node.className = className;
  return node;
}
function toggle(symbol) {
  if (watchlist.has(symbol)) watchlist.delete(symbol);
  else watchlist.add(symbol);
  try {
    localStorage.setItem('wibe-favorites', JSON.stringify([...watchlist]));
  } catch {
    storageAvailable = false;
  }
  render();
  detail();
}
function detail() {
  const entry = catalogue.find(([symbol]) => symbol === selected);
  if (!entry) return;
  const [symbol, name] = entry;
  const button = element('button', watchlist.has(symbol) ? 'Remove from watchlist' : 'Add to watchlist', 'market-save');
  button.type = 'button';
  button.onclick = () => { toggle(symbol); get('detail-content').querySelector('button').focus(); };
  const facts = element('dl', '', 'stock-facts');
  facts.append(element('dt', 'Exchange'), element('dd', 'NSE'), element('dt', 'Symbol'), element('dd', symbol));
  get('detail-content').replaceChildren(element('p', 'STOCK OVERVIEW', 'eyebrow'), element('h2', name), facts, button);
}
function render() {
  const query = get('search').value.trim().toUpperCase();
  const matches = catalogue.filter(([symbol, name]) =>
    (!savedOnly || watchlist.has(symbol)) && (symbol.includes(query) || name.toUpperCase().includes(query))
  );
  const count = Math.ceil(matches.length / pageSize);
  page = Math.min(page, Math.max(0, count - 1));
  get('all').setAttribute('aria-pressed', String(!savedOnly));
  get('saved').setAttribute('aria-pressed', String(savedOnly));
  get('saved-count').textContent = formatCount.format(watchlist.size);
  get('status').textContent = formatCount.format(matches.length) + ' NSE stocks' + (storageAvailable ? '' : ' · Watchlist available for this session');
  get('page').textContent = count ? 'Page ' + (page + 1) + ' of ' + count : '';
  get('prev').disabled = page === 0;
  get('next').disabled = page + 1 >= count;
  const rows = matches.slice(page * pageSize, (page + 1) * pageSize).map(([symbol, name]) => {
    const row = element('li', '', 'company-row');
    const company = element('button', '', 'company');
    company.type = 'button';
    company.setAttribute('aria-pressed', String(symbol === selected));
    const identity = element('span');
    identity.append(element('strong', symbol), element('small', name));
    company.append(element('span', symbol.slice(0, 2), 'ticker-tile'), identity);
    company.onclick = () => {
      selected = symbol;
      render();
      detail();
      get('detail').focus();
      get('detail').scrollIntoView({block: 'nearest'});
    };
    const saved = watchlist.has(symbol);
    const star = element('button', saved ? '★' : '☆', 'watch-star');
    star.type = 'button';
    star.dataset.symbol = symbol;
    star.setAttribute('aria-label', (saved ? 'Remove ' : 'Save ') + symbol);
    star.setAttribute('aria-pressed', String(saved));
    star.onclick = () => {
      toggle(symbol);
      [...get('stocks').querySelectorAll('.watch-star')].find(item => item.dataset.symbol === symbol)?.focus();
    };
    row.append(company, star);
    return row;
  });
  get('stocks').replaceChildren(...(rows.length ? rows : [element('li', savedOnly && !query ? 'Your watchlist is empty. Star a stock to save it.' : 'No matching stocks.', 'market-empty')]));
}
get('search').addEventListener('input', () => { page = 0; render(); });
get('all').onclick = () => { savedOnly = false; page = 0; render(); };
get('saved').onclick = () => { savedOnly = true; page = 0; render(); };
get('prev').onclick = () => { if (page > 0) page--; render(); };
get('next').onclick = () => { if (!get('next').disabled) page++; render(); };
fetch('/catalog.json').then(response => {
  if (!response.ok) throw new Error('Catalogue request failed');
  return response.json();
}).then(rows => {
  catalogue = rows;
  render();
}).catch(() => { get('status').textContent = 'Stock catalogue is unavailable. Refresh to try again.'; });
