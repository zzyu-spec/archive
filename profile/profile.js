import {account, authReady, emailLogin, googleLogin, listRecords, logout, toggleSaved, subscribe, validDate, validKey} from '../membership.js?v=2';

const $ = id => document.getElementById(id);
const status = $('profileStatus');
const site = new URL('../', location.href);
const params = new URLSearchParams(location.search);
const requestedBookmark = params.get('bookmark');
let returnTo;
try {
  const candidate = new URL(params.get('next') || '', site);
  if (candidate.origin === site.origin && [site.pathname, site.pathname + 'briefings/'].includes(candidate.pathname)) returnTo = candidate;
} catch {}
let pendingBookmark = validDate(requestedBookmark) ? requestedBookmark : null;
const requestedItem = params.get('item');
const pendingItem = validKey(requestedItem) ? requestedItem : null;
let entries = new Map();

async function loadEntries() {
  const response = await fetch(new URL('briefings/index.json', site), {cache:'no-cache'});
  if (!response.ok) throw new Error('archive-unavailable');
  const rows = await response.json();
  if (!Array.isArray(rows)) throw new Error('archive-unavailable');
  entries = new Map(rows.filter(row => validDate(row.date)).sort((a,b) => b.date.localeCompare(a.date)).map(row => [row.date, row]));
}

const shortDate = date => `${+date.slice(5, 7)}월 ${+date.slice(8)}일`;
function savedRows(user) {
  const rows = [];
  for (const record of listRecords(user)) {
    const info = entries.get(record.date);
    for (const item of record.items || []) {
      const story = (info?.stories || []).find(x => x.key === item);
      rows.push({date: record.date, item, genre: story?.genre || '', title: story?.title || '기사'});
    }
    if (record.saved) rows.push({date: record.date, item: null, genre: '', title: shortDate(record.date) + ' 브리핑 전체'});
  }
  return rows.sort((a, b) => b.date.localeCompare(a.date));
}
function drawRecords(user) {
  if (!user) return;
  const node = $('savedList');
  try {
    const rows = savedRows(user);
    node.replaceChildren();
    for (const row of rows) {
      const li = document.createElement('li');
      li.className = 'saved-row';
      const link = document.createElement('a');
      const destination = new URL('briefings/', site);
      destination.searchParams.set('date', row.date);
      if (row.item) destination.hash = row.item;
      link.href = destination;
      const meta = document.createElement('small');
      meta.textContent = shortDate(row.date) + ' 브리핑' + (row.genre ? ' · ' + row.genre : '');
      const title = document.createElement('b');
      title.textContent = row.title;
      link.append(meta, title);
      const remove = document.createElement('button');
      remove.type = 'button';
      remove.textContent = '북마크 해제';
      remove.addEventListener('click', () => {
        try { toggleSaved(user, row.date, row.item, false); } catch { status.textContent = '북마크를 변경하지 못했습니다.'; }
      });
      li.append(link, remove);
      node.append(li);
    }
    if (!rows.length) {
      const li = document.createElement('li');
      li.textContent = '북마크한 기사가 없습니다.';
      node.append(li);
    }
  } catch {
    status.textContent = '이 브라우저에서 기록을 불러오지 못했습니다.';
  }
}
async function action(button, perform, failure) {
  button.disabled = true;
  status.textContent = '';
  try {
    await perform();
  } catch (error) {
    status.textContent = error?.code === 'auth/popup-closed-by-user' ? '로그인을 취소했습니다.' : failure;
  } finally {
    button.disabled = false;
  }
}

$('googleLogin').addEventListener('click', event => action(event.currentTarget, googleLogin, 'Google 로그인에 실패했습니다. 팝업 설정을 확인해 주세요.'));
$('emailLogin').addEventListener('submit', event => {
  event.preventDefault();
  return action(event.submitter, async () => {
    await emailLogin($('email').value, $('password').value);
    $('password').value = '';
  }, '이메일과 비밀번호를 확인해 주세요.');
});
$('logout').addEventListener('click', event => action(event.currentTarget, logout, '로그아웃하지 못했습니다.'));
window.addEventListener('storage', () => drawRecords(account()));
window.addEventListener('morning-records-change', () => drawRecords(account()));

subscribe(user => {
  $('signInPanel').hidden = Boolean(user);
  $('memberPanel').hidden = !user;
  status.textContent = '';
  if (!user) {
    $('savedList').replaceChildren();
    return;
  }
  try {
    if (pendingBookmark) {
      const date = pendingBookmark;
      pendingBookmark = null;
      toggleSaved(user, date, pendingItem, true);
      if (returnTo) {
        location.replace(returnTo);
        return;
      }
    }
  } catch {
    status.textContent = '이 브라우저에서 개인 기록을 사용할 수 없습니다.';
  }
  drawRecords(user);
});
authReady.catch(() => { status.textContent = '로그인 서비스를 불러오지 못했습니다.'; });
loadEntries().then(() => {
  const user = account();
  if (user) {
    drawRecords(user);
  }
}).catch(() => { status.textContent = '브리핑 목록을 불러오지 못했습니다.'; });
