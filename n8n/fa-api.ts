import { workflow, node, trigger, newCredential, ifElse, switchCase, expr } from '@n8n/workflow-sdk';

const sheetsCred = { googleSheetsOAuth2Api: { id: 'qAfQUgP4GIIT3APd', name: 'Google Sheets account' } };
const smtpCred = { smtp: newCredential('SMTP info@familyadventure.site') };
const doc = { __rl: true, mode: 'id', value: '1q1k9TivxbGRUGkwLSggF0l325CWxCA5BsVyZQdEk1y8', cachedResultName: 'FA Network – baza członków' };
const tab = { __rl: true, mode: 'id', value: '0', cachedResultName: 'Członkowie' };
const cors = { allowedOrigins: 'https://www.familyadventure.site,https://familyadventure.site' };

const getHook = trigger({ type: 'n8n-nodes-base.webhook', version: 2.2, config: { name: 'GET lista', parameters: { httpMethod: 'GET', path: 'fa-network', responseMode: 'responseNode', options: cors } } });
const readAll = node({ type: 'n8n-nodes-base.googleSheets', version: 4.7, config: { name: 'Czytaj członków', alwaysOutputData: true, credentials: sheetsCred, parameters: { resource: 'sheet', operation: 'read', authentication: 'oAuth2', documentId: doc, sheetName: tab } } });
const publicFields = node({ type: 'n8n-nodes-base.code', version: 2, config: { name: 'Tylko publiczne pola', parameters: { mode: 'runOnceForAllItems', jsCode: "\nconst yes = v => String(v ?? '').trim().toUpperCase() === 'TAK';\nconst list = v => String(v ?? '').split(/[,;]/).map(x => x.trim()).filter(Boolean);\nconst entries = $input.all().map(i => i.json)\n  .filter(r => r.id && String(r.status ?? '').trim().toLowerCase() === 'aktywny')\n  .map(r => {\n    const showName = yes(r.pokaz_imie), showEmail = yes(r.pokaz_email), showPhone = yes(r.pokaz_telefon);\n    return {\n      id: String(r.id),\n      type: String(r.typ ?? '').toLowerCase().startsWith('szuk') ? 'seek' : 'offer',\n      name: showName ? String(r.imie_nazwisko ?? '') : '',\n      hide: !showName,\n      spec: list(r.specjalizacja).slice(0, 3),\n      tags: list(r.tagi).slice(0, 6),\n      desc: String(r.opis ?? ''),\n      city: String(r.miasto ?? ''),\n      email: showEmail ? String(r.email ?? '') : '',\n      phone: showPhone ? String(r.telefon ?? '') : '',\n      showEmail, showPhone,\n      canMessage: !!r.email && (!showEmail || (!!r.telefon && !showPhone))\n    };\n  });\nreturn [{ json: { ok: true, entries } }];\n" } } });
const respondList = node({ type: 'n8n-nodes-base.respondToWebhook', version: 1.5, config: { name: 'Odpowiedz lista', parameters: { respondWith: 'firstIncomingItem' } } });

const postHook = trigger({ type: 'n8n-nodes-base.webhook', version: 2.2, config: { name: 'POST zapis i wiadomość', parameters: { httpMethod: 'POST', path: 'fa-network', responseMode: 'responseNode', options: cors } } });
const parse = node({ type: 'n8n-nodes-base.code', version: 2, config: { name: 'Odczytaj żądanie', parameters: { mode: 'runOnceForAllItems', jsCode: "\nconst req = $input.first().json;\nlet d = req.body;\nif (typeof d === 'string') { try { d = JSON.parse(d); } catch (e) { d = {}; } }\nif (!d || typeof d !== 'object') d = {};\nconst clean = (v, max) => String(v ?? '').replace(/[\\u0000-\\u001f]/g, ' ').trim().slice(0, max || 200);\nconst safe = v => /^[=+\\-@]/.test(v) ? \"'\" + v : v;\nconst fail = msg => [{ json: { route: 'reply', response: { ok: false, error: msg } } }];\nconst emailRe = /^\\S+@\\S+\\.\\S+$/;\nif (d.website) return [{ json: { route: 'reply', response: { ok: true } } }];\nif (d.action === 'add') {\n  const name = clean(d.name, 60), email = clean(d.email, 80);\n  const spec = (Array.isArray(d.spec) ? d.spec : []).map(x => clean(x, 40)).filter(Boolean).slice(0, 3);\n  const tags = (Array.isArray(d.tags) ? d.tags : []).map(x => clean(x, 40)).filter(Boolean).slice(0, 6);\n  if (!name) return fail('Brak imienia i nazwiska');\n  if (!spec.length) return fail('Brak specjalizacji');\n  if (!emailRe.test(email)) return fail('Niepoprawny e-mail');\n  const now = new Date();\n  const stamp = now.toLocaleString('sv-SE', { timeZone: 'Europe/Warsaw' }).slice(0, 16);\n  return [{ json: {\n    route: 'add',\n    id: 'fa' + now.getTime().toString(36),\n    data_dodania: stamp,\n    status: 'aktywny',\n    typ: d.type === 'seek' ? 'szukam' : 'oferuje',\n    imie_nazwisko: safe(name),\n    pokaz_imie: d.showName ? 'TAK' : 'NIE',\n    specjalizacja: safe(spec.join(', ')),\n    tagi: safe(tags.join(', ')),\n    opis: safe(clean(d.desc, 300)),\n    miasto: safe(clean(d.city, 40)),\n    email: safe(email),\n    pokaz_email: d.showEmail ? 'TAK' : 'NIE',\n    telefon: safe(clean(d.phone, 20)),\n    pokaz_telefon: d.showPhone ? 'TAK' : 'NIE'\n  } }];\n}\nif (d.action === 'message') {\n  const from = clean(d.from, 60), reply = clean(d.reply, 80), text = clean(String(d.text ?? '').slice(0, 2000), 2000).replace(/ {2,}/g, ' ');\n  if (!clean(d.id, 40) || !from || !reply || !text) return fail('Uzupe\u0142nij wszystkie pola');\n  return [{ json: { route: 'message', id: clean(d.id, 40), from, reply, replyIsEmail: emailRe.test(reply), text } }];\n}\nreturn fail('Nieznana akcja');\n" } } });
const route = switchCase({ version: 3.2, config: { name: 'Rodzaj żądania', parameters: {
  rules: { values: [
    { outputKey: 'add', conditions: { options: { caseSensitive: true, leftValue: '', typeValidation: 'strict' }, conditions: [{ leftValue: expr('{{ $json.route }}'), operator: { type: 'string', operation: 'equals' }, rightValue: 'add' }], combinator: 'and' } },
    { outputKey: 'message', conditions: { options: { caseSensitive: true, leftValue: '', typeValidation: 'strict' }, conditions: [{ leftValue: expr('{{ $json.route }}'), operator: { type: 'string', operation: 'equals' }, rightValue: 'message' }], combinator: 'and' } }
  ] },
  options: { fallbackOutput: 'extra', renameFallbackOutput: 'Odpowiedź od razu' }
} } });
const respondDirect = node({ type: 'n8n-nodes-base.respondToWebhook', version: 1.5, config: { name: 'Odpowiedz od razu', parameters: { respondWith: 'json', responseBody: expr('{{ JSON.stringify($json.response) }}') } } });

const appendRow = node({ type: 'n8n-nodes-base.googleSheets', version: 4.7, config: { name: 'Dodaj wiersz', credentials: sheetsCred, parameters: {
  resource: 'sheet', operation: 'append', authentication: 'oAuth2', documentId: doc, sheetName: tab,
  columns: { mappingMode: 'autoMapInputData', value: {}, schema: [
    { id: 'id', displayName: 'id', required: false, defaultMatch: false, display: true, type: 'string', canBeUsedToMatch: true },
    { id: 'data_dodania', displayName: 'data_dodania', required: false, defaultMatch: false, display: true, type: 'string', canBeUsedToMatch: true },
    { id: 'status', displayName: 'status', required: false, defaultMatch: false, display: true, type: 'string', canBeUsedToMatch: true },
    { id: 'typ', displayName: 'typ', required: false, defaultMatch: false, display: true, type: 'string', canBeUsedToMatch: true },
    { id: 'imie_nazwisko', displayName: 'imie_nazwisko', required: false, defaultMatch: false, display: true, type: 'string', canBeUsedToMatch: true },
    { id: 'pokaz_imie', displayName: 'pokaz_imie', required: false, defaultMatch: false, display: true, type: 'string', canBeUsedToMatch: true },
    { id: 'specjalizacja', displayName: 'specjalizacja', required: false, defaultMatch: false, display: true, type: 'string', canBeUsedToMatch: true },
    { id: 'tagi', displayName: 'tagi', required: false, defaultMatch: false, display: true, type: 'string', canBeUsedToMatch: true },
    { id: 'opis', displayName: 'opis', required: false, defaultMatch: false, display: true, type: 'string', canBeUsedToMatch: true },
    { id: 'miasto', displayName: 'miasto', required: false, defaultMatch: false, display: true, type: 'string', canBeUsedToMatch: true },
    { id: 'email', displayName: 'email', required: false, defaultMatch: false, display: true, type: 'string', canBeUsedToMatch: true },
    { id: 'pokaz_email', displayName: 'pokaz_email', required: false, defaultMatch: false, display: true, type: 'string', canBeUsedToMatch: true },
    { id: 'telefon', displayName: 'telefon', required: false, defaultMatch: false, display: true, type: 'string', canBeUsedToMatch: true },
    { id: 'pokaz_telefon', displayName: 'pokaz_telefon', required: false, defaultMatch: false, display: true, type: 'string', canBeUsedToMatch: true }
  ] },
  options: { cellFormat: 'RAW', handlingExtraData: 'ignoreIt' }
} } });
const respondAdded = node({ type: 'n8n-nodes-base.respondToWebhook', version: 1.5, config: { name: 'Odpowiedz dodano', parameters: { respondWith: 'json', responseBody: expr('{{ JSON.stringify({ ok: true, id: $("Odczytaj żądanie").first().json.id, status: "aktywny" }) }}') } } });
const notifyAdmin = node({ type: 'n8n-nodes-base.emailSend', version: 2.1, config: { name: 'Powiadom admina', onError: 'continueRegularOutput', credentials: smtpCred, parameters: {
  operation: 'send', fromEmail: 'FA Network <info@familyadventure.site>', toEmail: 'tshirtshogun@gmail.com',
  subject: expr('FA Network: nowy wpis – {{ $("Odczytaj żądanie").first().json.imie_nazwisko }}'),
  emailFormat: 'text',
  text: expr('Nowy wpis w FA Network:\n\n{{ $("Odczytaj żądanie").first().json.imie_nazwisko }}\n{{ $("Odczytaj żądanie").first().json.specjalizacja }}\nTagi: {{ $("Odczytaj żądanie").first().json.tagi }}\n{{ $("Odczytaj żądanie").first().json.email }}\n\nStatus: aktywny. Żeby ukryć wpis, zmień status w arkuszu.'),
  options: { appendAttribution: false }
} } });

const readForMsg = node({ type: 'n8n-nodes-base.googleSheets', version: 4.7, config: { name: 'Czytaj odbiorców', alwaysOutputData: true, credentials: sheetsCred, parameters: { resource: 'sheet', operation: 'read', authentication: 'oAuth2', documentId: doc, sheetName: tab } } });
const findRecipient = node({ type: 'n8n-nodes-base.code', version: 2, config: { name: 'Znajdź odbiorcę', parameters: { mode: 'runOnceForAllItems', jsCode: "\nconst m = $('Odczytaj \u017c\u0105danie').first().json;\nconst r = $input.all().map(i => i.json).find(x => String(x.id ?? '') === m.id && String(x.status ?? '').trim().toLowerCase() === 'aktywny');\nif (!r || !r.email) return [{ json: { found: false } }];\nconst body = 'Cze\u015b\u0107 ' + (r.imie_nazwisko || '') + ',\\n\\n' +\n  'kto\u015b z FA Network napisa\u0142 do Ciebie w sprawie wpisu \u201e' + (r.specjalizacja || '') + '\u201d.\\n\\n' +\n  'Od: ' + m.from + '\\nKontakt zwrotny: ' + m.reply + '\\n\\n' + m.text + '\\n\\n' +\n  '\u2014 Wiadomo\u015b\u0107 wys\u0142ana przez formularz na www.familyadventure.site/network. Tw\u00f3j adres e-mail nie zosta\u0142 nikomu pokazany.';\nreturn [{ json: { found: true, to: String(r.email), subject: 'FA Network: wiadomo\u015b\u0107 od ' + m.from, body, replyTo: m.replyIsEmail ? m.reply : '' } }];\n" } } });
const found = ifElse({ version: 2.2, config: { name: 'Odbiorca znaleziony?', parameters: { conditions: { options: { caseSensitive: true, leftValue: '', typeValidation: 'strict' }, conditions: [{ leftValue: expr('{{ $json.found }}'), operator: { type: 'boolean', operation: 'true', singleValue: true } }], combinator: 'and' } } } });
const sendMsg = node({ type: 'n8n-nodes-base.emailSend', version: 2.1, config: { name: 'Wyślij wiadomość', credentials: smtpCred, parameters: {
  operation: 'send', fromEmail: 'FA Network <info@familyadventure.site>', toEmail: expr('{{ $json.to }}'),
  subject: expr('{{ $json.subject }}'), emailFormat: 'text', text: expr('{{ $json.body }}'),
  options: { appendAttribution: false, replyTo: expr('{{ $json.replyTo }}') }
} } });
const respondSent = node({ type: 'n8n-nodes-base.respondToWebhook', version: 1.5, config: { name: 'Odpowiedz wysłano', parameters: { respondWith: 'json', responseBody: '{"ok":true}' } } });
const respondNotFound = node({ type: 'n8n-nodes-base.respondToWebhook', version: 1.5, config: { name: 'Odpowiedz brak odbiorcy', parameters: { respondWith: 'json', responseBody: '{"ok":false,"error":"Nie znaleziono odbiorcy"}' } } });

export default workflow('fa-network-api', 'FA Network – API', { settings: { timezone: 'Europe/Warsaw', executionOrder: 'v1' } })
  .add(getHook)
  .to(readAll)
  .to(publicFields)
  .to(respondList)
  .add(postHook)
  .to(parse)
  .to(route
    .onCase(0, appendRow.to(respondAdded.to(notifyAdmin)))
    .onCase(1, readForMsg.to(findRecipient.to(found.onTrue(sendMsg.to(respondSent)).onFalse(respondNotFound))))
    .onCase(2, respondDirect))
  .group('Lista wpisów', [readAll, publicFields, respondList], { description: 'Czyta arkusz i oddaje stronie tylko aktywne wpisy i pola publiczne' })
  .group('Nowy wpis', [appendRow, respondAdded, notifyAdmin], { description: 'Dopisuje członka do arkusza i powiadamia admina' })
  .group('Wiadomość do członka', [readForMsg, findRecipient, found, sendMsg, respondSent, respondNotFound], { description: 'Szuka ukrytego e-maila i wysyła wiadomość z info@familyadventure.site' });
