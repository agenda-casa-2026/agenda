// Cifra il file dati in chiaro e scrive data.json (AES-256-GCM).
// Uso: AGENDA_KEY=<chiave base64url> node build.js /percorso/fuori/dal/repo/plain.json
// Il file in chiaro e la chiave non devono MAI finire nel repository.
'use strict';
var crypto = require('crypto');
var fs = require('fs');
var path = require('path');

function fail(m) { console.error('ERRORE: ' + m); process.exit(1); }

var keyStr = process.env.AGENDA_KEY;
if (!keyStr) fail('manca AGENDA_KEY');
var key = Buffer.from(keyStr, 'base64url');
if (key.length !== 32) fail('la chiave deve essere di 32 byte');

var src = process.argv[2];
if (!src) fail('indica il file dati in chiaro');
var repo = path.resolve(__dirname);
if (path.resolve(src).indexOf(repo + path.sep) === 0) fail('il file in chiaro non deve stare dentro il repository');

var data;
try { data = JSON.parse(fs.readFileSync(src, 'utf8')); } catch (e) { fail('JSON non valido: ' + e.message); }

// Controlli di forma
var re = /^\d{4}-\d{2}-\d{2}$/;
if (!data.days || typeof data.days !== 'object') fail('manca "days"');
Object.keys(data.days).forEach(function (k) {
  if (!re.test(k)) fail('chiave giorno non valida: ' + k);
  var d = data.days[k];
  ['ev', 'sg', 'td'].forEach(function (f) {
    if (d[f] != null && !Array.isArray(d[f])) fail(k + '.' + f + ' deve essere una lista');
  });
  (d.ev || []).forEach(function (e) {
    if (!e.title) fail(k + ': evento senza titolo');
    if (!e.allday && !/^\d{2}:\d{2}$/.test(e.t || '')) fail(k + ': orario non valido in "' + e.title + '"');
    if (e.end && !/^\d{2}:\d{2}$/.test(e.end)) fail(k + ': fine non valida in "' + e.title + '"');
  });
});
['mail', 'gaps', 'pending'].forEach(function (f) {
  if (data[f] != null && !Array.isArray(data[f])) fail('"' + f + '" deve essere una lista');
});
data.generated_ms = Date.now();

var iv = crypto.randomBytes(12);
var c = crypto.createCipheriv('aes-256-gcm', key, iv);
var ct = Buffer.concat([c.update(Buffer.from(JSON.stringify(data), 'utf8')), c.final(), c.getAuthTag()]);
fs.writeFileSync(path.join(repo, 'data.json'), JSON.stringify({ v: 1, iv: iv.toString('base64'), ct: ct.toString('base64') }));
console.log('OK: data.json scritto (' + Object.keys(data.days).length + ' giorni)');
