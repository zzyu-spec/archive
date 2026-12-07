import {account, authReady, changeName, emailLogin, googleLogin, listRecords, logout, readRecord, saveRecord, subscribe, validDate} from '../membership.js';

const $ = id => document.getElementById(id);
const status = $('profileStatus');
const noteDate = $('noteDate');
const note = $('note');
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
    drawList($('readList'), records.filter(row => row.readAt).sort((a,b) => b.readAt - a.readAt), '열어 본 브리핑이 없습니다.');
  } catch {
    status.textContent = '이 브라우저에서 기록을 불러오지 못했습니다.';
  }
}
function populateNotes(user) {
  const current = noteDate.value;
  const dates = new Set(entries.keys());
  for (const record of listRecords(user)) if (record.note) dates.add(record.date);
  noteDate.replaceChildren();
  for (const date of [...dates].sort().reverse()) {
    const option = document.createElement('option');
    const item = entries.get(date);
    option.value = date;
    option.textContent = item ? date + ' ' + item.cur : date;
    noteDate.append(option);
  }
  if (dates.has(current)) noteDate.value = current;
  note.disabled = $('noteSave').disabled = !noteDate.value;
  note.value = noteDate.value ? readRecord(user, noteDate.value).note || '' : '';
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
$('nameForm').addEventListener('submit', event => {
  event.preventDefault();
  return action(event.submitter, async () => {
    await changeName($('displayName').value.trim());
    status.textContent = '이름을 저장했습니다.';
  }, '이름을 저장하지 못했습니다.');
});
$('noteForm').addEventListener('submit', event => {
  event.preventDefault();
  return action(event.submitter, () => {
    saveRecord(account(), noteDate.value, {note:note.value.trim()});
    status.textContent = '메모를 저장했습니다.';
  }, '메모를 저장하지 못했습니다.');
});
noteDate.addEventListener('change', () => {
  try {
    note.value = account() && noteDate.value ? readRecord(account(), noteDate.value).note || '' : '';
  } catch {
    note.value = '';
    status.textContent = '메모를 불러오지 못했습니다.';
  }
});
window.addEventListener('storage', () => drawRecords(account()));
window.addEventListener('morning-records-change', () => drawRecords(account()));

subscribe(user => {
  $('signInPanel').hidden = Boolean(user);
  $('memberPanel').hidden = !user;
  status.textContent = '';
  if (!user) {
    $('savedList').replaceChildren();
    $('readList').replaceChildren();
    $('accountEmail').textContent = '';
    $('displayName').value = note.value = '';
    noteDate.replaceChildren();
    return;
  }
  $('accountEmail').textContent = user.email || '';
  $('displayName').value = user.displayName || '';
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
    populateNotes(user);
  } catch {
    status.textContent = '이 브라우저에서 개인 기록을 사용할 수 없습니다.';
  }
  drawRecords(user);
});
authReady.catch(() => { status.textContent = '로그인 서비스를 불러오지 못했습니다.'; });
loadEntries().then(() => {
  const user = account();
  if (user) {
    populateNotes(user);
    drawRecords(user);
  }
}).catch(() => { status.textContent = '브리핑 목록을 불러오지 못했습니다.'; });
