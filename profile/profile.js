import {account, authReady, emailLogin, googleLogin, listRecords, logout, saveRecord, subscribe, validDate} from '../membership.js';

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
let entries = new Map();

async function loadEntries() {
  const response = await fetch(new URL('briefings/index.json', site), {cache:'no-cache'});
  if (!response.ok) throw new Error('archive-unavailable');
  const rows = await response.json();
  if (!Array.isArray(rows)) throw new Error('archive-unavailable');
  entries = new Map(rows.filter(row => validDate(row.date)).sort((a,b) => b.date.localeCompare(a.date)).map(row => [row.date, row]));
}

function drawList(node, rows, placeholder) {
  node.replaceChildren();
  for (const row of rows) {
    const item = document.createElement('li');
    const link = document.createElement('a');
    const info = entries.get(row.date);
    const destination = new URL('briefings/', site);
    destination.searchParams.set('date', row.date);
    link.href = destination;
    link.textContent = info ? row.date + ' ' + info.cur + ' / ' + info.eco : row.date;
    item.append(link);
    node.append(item);
  }
  if (!rows.length) {
    const item = document.createElement('li');
    item.textContent = placeholder;
    node.append(item);
  }
}

function drawRecords(user) {
  if (!user) return;
  try {
    const records = listRecords(user);
    drawList($('savedList'), records.filter(row => row.saved).sort((a,b) => b.date.localeCompare(a.date)), '스크랩한 브리핑이 없습니다.');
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
      saveRecord(user, date, {saved:true});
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
