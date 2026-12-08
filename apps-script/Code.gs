/**
 * FA Network – zaplecze na Google Sheets (Google Apps Script)
 *
 * Arkusz 1 (pierwsza zakładka) = baza członków, kolumny jak w nagłówku.
 * Zakładka „Wiadomości” tworzy się sama przy pierwszej wiadomości.
 *
 * Strona pobiera TYLKO publiczne pola: ukryte imię, e-mail i telefon nigdy nie wychodzą z arkusza.
 * Wiadomości z formularza „Wyślij wiadomość” idą e-mailem na ukryty adres członka.
 */

// true = nowy wpis czeka na akceptację (zmień w arkuszu status na „aktywny”)
var MODERACJA = false;
// Twój e-mail: dostajesz kopię informacji o każdym nowym wpisie (puste = bez powiadomień)
var ADMIN_EMAIL = 'tshirtshogun@gmail.com';

var COLS = ['id','data_dodania','status','typ','imie_nazwisko','pokaz_imie','specjalizacja','tagi','opis','miasto','email','pokaz_email','telefon','pokaz_telefon'];

function sheet_() { return SpreadsheetApp.getActive().getSheets()[0]; }
function yes_(v) { return String(v).trim().toUpperCase() === 'TAK'; }
function list_(v) { return String(v || '').split(/[,;]/).map(function (x) { return x.trim(); }).filter(String); }
function out_(obj) { return ContentService.createTextOutput(JSON.stringify(obj)).setMimeType(ContentService.MimeType.JSON); }
function clean_(v, max) { return String(v == null ? '' : v).replace(/[\u0000-\u001f]/g, ' ').trim().slice(0, max || 200); }

function rows_() {
  var data = sheet_().getDataRange().getValues();
  var head = data.shift().map(String);
  return data.map(function (r) { var o = {}; head.forEach(function (h, i) { o[h] = r[i]; }); return o; });
}

// GET ?action=list → publiczna lista wpisów
function doGet(e) {
  var list = rows_().filter(function (r) { return String(r.status).trim().toLowerCase() === 'aktywny'; }).map(function (r) {
    var showName = yes_(r.pokaz_imie), showEmail = yes_(r.pokaz_email), showPhone = yes_(r.pokaz_telefon);
    return {
      id: String(r.id),
      type: String(r.typ).toLowerCase().indexOf('szuk') === 0 ? 'seek' : 'offer',
      name: showName ? String(r.imie_nazwisko) : '',
      hide: !showName,
      spec: list_(r.specjalizacja).slice(0, 3),
      tags: list_(r.tagi).slice(0, 6),
      desc: String(r.opis || ''),
      city: String(r.miasto || ''),
      email: showEmail ? String(r.email) : '',
      phone: showPhone ? String(r.telefon) : '',
      showEmail: showEmail, showPhone: showPhone,
      canMessage: !!r.email && (!showEmail || (r.telefon && !showPhone))
    };
  });
  return out_({ ok: true, entries: list });
}

// POST (treść jako tekst JSON) → {action:'add', ...} albo {action:'message', ...}
function doPost(e) {
  var lock = LockService.getScriptLock();
  lock.waitLock(10000);
  try {
    var d = JSON.parse(e.postData.contents || '{}');
    if (d.website) return out_({ ok: true }); // pułapka na boty (ukryte pole)
    if (d.action === 'add') return add_(d);
    if (d.action === 'message') return message_(d);
    return out_({ ok: false, error: 'Nieznana akcja' });
  } catch (err) {
    return out_({ ok: false, error: String(err) });
  } finally {
    lock.releaseLock();
  }
}

function add_(d) {
  var email = clean_(d.email, 80);
  var spec = (d.spec || []).map(function (x) { return clean_(x, 40); }).filter(String).slice(0, 3);
  if (!clean_(d.name, 60)) return out_({ ok: false, error: 'Brak imienia i nazwiska' });
  if (!spec.length) return out_({ ok: false, error: 'Brak specjalizacji' });
  if (!/^\S+@\S+\.\S+$/.test(email)) return out_({ ok: false, error: 'Niepoprawny e-mail' });
  var id = 'fa' + new Date().getTime().toString(36);
  var row = {
    id: id,
    data_dodania: Utilities.formatDate(new Date(), 'Europe/Warsaw', 'yyyy-MM-dd HH:mm'),
    status: MODERACJA ? 'nowy' : 'aktywny',
    typ: d.type === 'seek' ? 'szukam' : 'oferuje',
    imie_nazwisko: clean_(d.name, 60),
    pokaz_imie: d.showName ? 'TAK' : 'NIE',
    specjalizacja: spec.join(', '),
    tagi: (d.tags || []).map(function (x) { return clean_(x, 40); }).filter(String).slice(0, 6).join(', '),
    opis: clean_(d.desc, 300),
    miasto: clean_(d.city, 40),
    email: email,
    pokaz_email: d.showEmail ? 'TAK' : 'NIE',
    telefon: clean_(d.phone, 20),
    pokaz_telefon: d.showPhone ? 'TAK' : 'NIE'
  };
  var sh = sheet_();
  var head = sh.getRange(1, 1, 1, sh.getLastColumn()).getValues()[0].map(String);
  // zapis jako tekst, żeby arkusz nie zamieniał numerów telefonu ani nie wykonywał formuł
  sh.appendRow(head.map(function (h) { var v = row[h] == null ? '' : String(row[h]); return /^[=+\-@]/.test(v) ? "'" + v : v; }));
  if (ADMIN_EMAIL) {
    MailApp.sendEmail(ADMIN_EMAIL, 'FA Network: nowy wpis – ' + row.imie_nazwisko,
      'Nowy wpis w FA Network:\n\n' + row.imie_nazwisko + '\n' + row.specjalizacja + '\nTagi: ' + row.tagi + '\n' + row.email +
      '\n\nStatus: ' + row.status + (MODERACJA ? ' (zmień na „aktywny” w arkuszu, żeby był widoczny)' : ''));
  }
  return out_({ ok: true, id: id, status: row.status });
}

function message_(d) {
  var r = rows_().filter(function (x) { return String(x.id) === String(d.id) && String(x.status).trim().toLowerCase() === 'aktywny'; })[0];
  if (!r || !r.email) return out_({ ok: false, error: 'Nie znaleziono odbiorcy' });
  var from = clean_(d.from, 60), reply = clean_(d.reply, 80), text = clean_(d.text, 2000).replace(/ {2,}/g, ' ');
  if (!from || !reply || !text) return out_({ ok: false, error: 'Uzupełnij wszystkie pola' });
  var body = 'Cześć ' + (r.imie_nazwisko || '') + ',\n\n' +
    'ktoś z FA Network napisał do Ciebie w sprawie wpisu „' + r.specjalizacja + '”.\n\n' +
    'Od: ' + from + '\nKontakt zwrotny: ' + reply + '\n\n' + text + '\n\n' +
    '— Wiadomość wysłana przez formularz na www.familyadventure.site/network. Twój adres e-mail nie został nikomu pokazany.';
  var opts = { name: 'FA Network' };
  if (/^\S+@\S+\.\S+$/.test(reply)) opts.replyTo = reply;
  MailApp.sendEmail(String(r.email), 'FA Network: wiadomość od ' + from, body, opts);
  var ss = SpreadsheetApp.getActive();
  var log = ss.getSheetByName('Wiadomości') || ss.insertSheet('Wiadomości');
  if (log.getLastRow() === 0) log.appendRow(['data', 'do_id', 'do_kogo', 'od', 'kontakt_zwrotny', 'tresc']);
  log.appendRow([new Date(), r.id, r.imie_nazwisko, "'" + from, "'" + reply, "'" + text]);
  return out_({ ok: true });
}
