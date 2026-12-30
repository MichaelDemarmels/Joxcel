// ==================================================================
// app.js: Anmeldung und Liste der Läufe
//
// Aufbau dieser Datei:
//   1. Verbindung   Zugang zu Supabase vorbereiten
//   2. Umwandeln    Werte der Datenbank -> lesbarer Text
//   3. Anzeigen     Vorlage kopieren, ausfüllen, in die Liste hängen
//   4. Laden        Läufe aus Supabase holen
//   5. Anmelden     das Anmeldeformular
//   6. Bearbeiten   Sperre holen und freigeben
//   7. Formular     einen Lauf erfassen oder ändern
//   8. Wischen      nach rechts = ändern, nach links = löschen
//   9. Live         automatisch aktualisieren, wenn sich in Calc etwas ändert
//  10. Start        hier geht es los
//
// 'use strict' macht den Browser strenger: Ein vertippter Variablenname
// gibt dann eine Fehlermeldung, statt still eine neue Variable anzulegen.
// ==================================================================
'use strict';


// ------------------------------------------------------------------
// 1. VERBINDUNG
// "supabase" kommt aus lib/supabase.js, die beiden Werte aus js/konfig.js.
// Hier wird noch nichts übertragen. db ist unser Werkzeug für alles Weitere.
// ------------------------------------------------------------------
const db = supabase.createClient(SUPABASE_URL, SUPABASE_KEY);


// ------------------------------------------------------------------
// 2. UMWANDELN
// Jede Funktion nimmt einen Wert entgegen und gibt mit return Text zurück.
// ------------------------------------------------------------------

// getDay() liefert den Wochentag als Zahl: 0 = Sonntag, 1 = Montag, ...
const WOCHENTAGE = ['So', 'Mo', 'Di', 'Mi', 'Do', 'Fr', 'Sa'];

// '2026-12-24'  ->  'Do 24.12.2026'
function datumText(datum) {
  // split zerlegt den Text bei jedem '-' in drei Teile: '2026', '12', '24'
  const [jahr, monat, tag] = datum.split('-');

  // Aus den Teilen ein echtes Datum machen, um den Wochentag zu erfahren.
  // Achtung: JavaScript zählt die Monate ab 0 (Januar = 0), darum monat - 1.
  const wochentag = WOCHENTAGE[new Date(jahr, monat - 1, tag).getDay()];

  // Text in `...` darf Variablen enthalten, geschrieben als ${name}.
  return `${wochentag} ${tag}.${monat}.${jahr}`;
}

// '00:52:40'  ->  '52:40'      (unter einer Stunde: Stunden weglassen)
// '01:10:32'  ->  '1:10:32'    (sonst: nur die führende Null weglassen)
function dauerText(dauer) {
  
  if (dauer == null) {
    return `-`;
  }
  if (dauer.startsWith('00:')) {
    return dauer.slice(3);   // alles ab dem 4. Zeichen (gezählt wird ab 0)
  }
  if (dauer.startsWith('0')) {
    return dauer.slice(1);
  }

  return dauer;
}

// Baut die graue Zeile: 'Do 24.12.2026 · 12:30 Uhr · Bedeckt · 6 °C · ...'
function detailsText(lauf) {
  // Das Datum ist immer vorhanden. Alles andere fügen wir nur an, wenn es
  // nicht null ist. So gibt es bei Lücken keine leeren Stellen.
  const teile = [datumText(lauf.datum)];

  // !== bedeutet "ist nicht gleich"
  if (lauf.startzeit !== null) {
    teile.push(`${lauf.startzeit.slice(0, 5)} Uhr`);   // '12:30:00' -> '12:30'
  }
  if (lauf.wetter !== null) {
    teile.push(lauf.wetter);
  }
  if (lauf.temp_c !== null) {
    teile.push(`${lauf.temp_c} °C`);
  }
  if (lauf.zwischenzeit !== null) {
    teile.push(`Zwischenzeit ${dauerText(lauf.zwischenzeit)}`);
  }

  // join klebt alle Teile zu einem Text zusammen, mit ' · ' dazwischen.
  return teile.join(' · ');
}


// ------------------------------------------------------------------
// 3. ANZEIGEN
// ------------------------------------------------------------------

// document ist die ganze Seite. querySelector sucht darin ein Element,
// mit denselben Auswahlregeln wie CSS: # steht für eine id.
const liste = document.querySelector('#liste');
const vorlage = document.querySelector('#vorlage-lauf');

// Erzeugt aus einem Lauf das fertige <li>.
function laufElement(lauf) {
  // Kopie der Vorlage. true = mit allem, was darin steckt.
  const kopie = vorlage.content.cloneNode(true);

  // Die id am <li> merken, damit wir beim Wischen wissen, welcher Lauf es ist.
  // Im HTML wird daraus data-id="...".
  kopie.querySelector('li').dataset.id = lauf.id;

  // [data-feld="..."] sucht das Element mit diesem Attribut, nur in der Kopie.
  // textContent setzt reinen Text. Zeichen wie < werden dabei nie als HTML gelesen.
  // a ?? b bedeutet: nimm a, ausser a ist null, dann nimm b.
  kopie.querySelector('[data-feld="strecke"]').textContent = lauf.strecke ?? '-';
  kopie.querySelector('[data-feld="details"]').textContent = detailsText(lauf);

  // Endzeit: fehlt sie, wird ein Bindestrich eingesetzt
  kopie.querySelector('[data-feld="dauer"]').textContent = dauerText(lauf.dauer);

  // Bemerkung: fehlt sie, entfernen wir die ganze Zeile.
  const sonstiges = kopie.querySelector('[data-feld="sonstiges"]');
  if (lauf.sonstiges !== null) {
    sonstiges.textContent = lauf.sonstiges;
  } else {
    sonstiges.remove();
  }

  return kopie;
}

// Zeigt alle Läufe an, in der Reihenfolge des Arrays.
function listeZeigen(alleLaeufe) {
  liste.replaceChildren();   // zuerst leeren, sonst stünde beim zweiten Mal alles doppelt da

  // Die Schleife läuft einmal pro Lauf durch.
  for (const lauf of alleLaeufe) {
    liste.append(laufElement(lauf));
  }
}


// Zeigt eine Meldung an. art ist eine Farbe von Bootstrap:
// 'secondary' = grau, 'danger' = rot. Ein leerer Text blendet die Meldung aus.
function melden(text, art = 'secondary') {
  const meldung = document.querySelector('#meldung');
  meldung.textContent = text;
  meldung.className = `alert alert-${art} m-3`;
  meldung.hidden = text === '';
}

// Schaltet zwischen den zwei Ansichten um. angemeldet ist true oder false,
// das ! davor kehrt den Wert um.
function ansichtZeigen(angemeldet) {
  document.querySelector('#anmeldung').hidden = angemeldet;
  document.querySelector('#bearbeiten').hidden = !angemeldet;
  liste.hidden = !angemeldet;
}


// ------------------------------------------------------------------
// 4. LADEN
// Eine Antwort aus dem Internet braucht Zeit. await bedeutet: Hier warten, bis
// sie da ist. Die Seite bleibt dabei bedienbar. await ist nur in Funktionen
// erlaubt, vor denen async steht.
// ------------------------------------------------------------------

// Supabase liefert pro Anfrage standardmässig höchstens 1000 Zeilen und lässt
// den Rest OHNE Fehlermeldung weg. Darum holen wir die Läufe in Portionen.
const PORTION = 500;

async function laeufeHolen() {
  const alle = [];

  // while (true) wiederholt, bis return die Funktion beendet.
  while (true) {
    // Entspricht in SQL:
    //   SELECT id, datum, ... FROM laufen
    //   ORDER BY datum DESC, startzeit DESC NULLS LAST, id DESC
    const { data, error } = await db
      .from('laufen')
      .select('id, datum, strecke, startzeit, wetter, temp_c, zwischenzeit, dauer, sonstiges')
      .order('datum', { ascending: false })
      .order('startzeit', { ascending: false, nullsFirst: false })
      .order('id', { ascending: false })
      .range(alle.length, alle.length + PORTION - 1);   // zuerst 0-499, dann 500-999, ...

    // throw bricht ab und springt zum nächsten catch (in der aufrufenden Funktion).
    if (error) throw error;

    // ...data heisst: jede Zeile einzeln anhängen, nicht das Array als Ganzes.
    alle.push(...data);

    // Eine nicht ganz volle Portion war die letzte.
    if (data.length < PORTION) return alle;
  }
}

// Holt die Läufe und zeigt sie an. Geht etwas schief, erscheint eine Meldung.
// Die Antwort ist true (hat geklappt) oder false (Fehler).
// Alle Läufe, wie sie zuletzt geladen wurden. Das Wischen schlägt hier nach.
let geladeneLaeufe = [];

// Übernimmt frisch geholte Läufe: merken, anzeigen, Vorschläge erneuern.
function laeufeUebernehmen(laeufe) {
  geladeneLaeufe = laeufe;
  listeZeigen(laeufe);
  vorschlaegeFuellen('strecke', laeufe);
  vorschlaegeFuellen('wetter', laeufe);
}

async function laden() {
  // melden('Läufe werden geladen ...');
  try {
    const laeufe = await laeufeHolen();
    laeufeUebernehmen(laeufe);

    if (laeufe.length === 0) {
      // Der Zeilenschutz meldet keinen Fehler, er liefert einfach nichts.
      melden('Keine Läufe erhalten. Wurde 01_lesen.sql mit deiner E-Mail ausgeführt?', 'secondary');
    } else {
      melden('');
    }
    return true;
  } catch (fehler) {
    melden(fehlerText(fehler), 'secondary');
    return false;
  }
}

// Übersetzt häufige Fehler. Alle anderen zeigen wir im Original.
function fehlerText(fehler) {
  console.error(fehler);   // alle Einzelheiten stehen unter F12 > Console

  if (fehler.code === 'invalid_credentials') {
    return 'E-Mail oder Passwort stimmt nicht.';
  }
  if (fehler.code === '42501') {   // Code von Postgres für "keine Berechtigung"
    return 'Kein Zugriff auf die Tabelle. Wurden die Dateien im Ordner sql ausgeführt?';
  }
  if (fehler.code === 'PGRST202') {   // Code von Supabase für "Funktion nicht gefunden"
    return 'In Supabase fehlt eine Funktion. Wurden alle Dateien im Ordner sql ausgeführt?';
  }
  if (fehler.code === 'JX001') {   // unser eigener Code aus 03_erfassen.sql
    return 'Die Sperre gehört nicht mehr der App. Es wurde nichts gespeichert.';
  }
  if (fehler.code === 'JX002') {   // aus 04_aendern_loeschen.sql
    return 'Diesen Lauf gibt es in der Datenbank nicht mehr. Es wurde nichts gespeichert.';
  }
  if (fehler.message.includes('fetch')) {   // fetch = Anfrage ins Internet
    return 'Keine Verbindung zu Supabase. Bitte Internet und die Adresse in konfig.js prüfen.';
  }
  return `Fehler: ${fehler.message}`;
}


// ------------------------------------------------------------------
// 5. ANMELDEN
// addEventListener bedeutet: Wenn das passiert, führe diese Funktion aus.
// ------------------------------------------------------------------
document.querySelector('#anmeldung').addEventListener('submit', async (ereignis) => {
  // Normalerweise lädt der Browser beim Abschicken die Seite neu. Das verhindern wir.
  ereignis.preventDefault();

  const email = document.querySelector('#email');
  const passwort = document.querySelector('#passwort');
  const knopf = document.querySelector('#anmelden');

  knopf.disabled = true;   // verhindert doppeltes Absenden
  melden('Anmeldung läuft ...');

  const { error } = await db.auth.signInWithPassword({
    email: email.value,
    password: passwort.value,
  });

  knopf.disabled = false;

  if (error) {
    melden(fehlerText(error), 'secondary');
    return;   // hier aufhören, das Formular bleibt stehen
  }

  passwort.value = '';   // das Passwort nicht im Feld stehen lassen
  ansichtZeigen(true);
  await laden();
  liveStarten();
});


// ------------------------------------------------------------------
// 6. BEARBEITEN
// Calc und App teilen sich eine Sperre: die Tabelle sperre mit einer einzigen
// Zeile. Nur wer dort eingetragen ist, darf ändern. Calc trägt sich als 'pc' ein,
// die App als 'android'. Nach 2 Stunden gilt eine Sperre als abgelaufen.
//
// db.rpc('name') ruft eine Funktion auf, die IN der Datenbank liegt.
// Die Funktionen für die Sperre stehen in sql/02_sperre.sql.
// ------------------------------------------------------------------

// Merkt sich, ob gerade bearbeitet wird. let statt const, weil der Wert wechselt.
let inBearbeitung = false;

const bearbeitenKnopf = document.querySelector('#bearbeiten');

// Setzt den Zustand und passt die Beschriftung an.
// bedingung ? a : b bedeutet: a, wenn die Bedingung stimmt, sonst b.
function bearbeitungSetzen(aktiv) {
  inBearbeitung = aktiv;
  bearbeitenKnopf.textContent = aktiv ? 'Bearbeitung beenden' : 'Bearbeitung starten';
  document.querySelector('#neu-bereich').hidden = !aktiv;
  liste.classList.toggle('bearbeitbar', aktiv);   // Klasse setzen oder entfernen
}

// Holt die Sperre. Die Antwort ist true (bekommen) oder false (nicht bekommen,
// dann steht der Grund in der Meldung). Haben wir sie schon, verlängert das die Frist.
async function sperreHolen() {
  const { data, error } = await db.rpc('app_sperre_holen');

  if (error) {
    melden(fehlerText(error));
    return false;
  }

  // data ist die Antwort der Datenbank: { ok: true } oder
  // { ok: false, von: 'pc', seit: '2026-12-28T11:30:00+00:00' }
  if (!data.ok) {
    // new Date rechnet die Zeit des Servers in unsere Ortszeit um.
    const seit = new Date(data.seit).toLocaleTimeString('de-CH', { hour: '2-digit', minute: '2-digit' });
    const wer = data.von === 'pc' ? 'Calc am PC' : data.von;
    melden(`Gesperrt: ${wer} bearbeitet die Läufe seit ${seit} Uhr.`);
    return false;
  }

  return true;
}

async function bearbeitungStarten() {
  const bekommen = await sperreHolen();
  if (!bekommen) return;

  // Neu laden, damit wir sicher den neusten Stand bearbeiten: Calc könnte seit dem
  // letzten Laden etwas geändert haben. Klappt das nicht, geben wir die Sperre
  // zurück. Der Grund steht dann schon in der Meldung.
  const geladen = await laden();
  if (!geladen) {
    await db.rpc('app_sperre_freigeben');
    return;
  }

  bearbeitungSetzen(true);
}

async function bearbeitungBeenden() {
  const { error } = await db.rpc('app_sperre_freigeben');

  if (error) {
    // Die Bearbeitung bleibt aktiv, damit man es nochmals versuchen kann.
    melden(fehlerText(error));
    return;
  }

  bearbeitungSetzen(false);
  melden('');
}

// Ein Knopf, zwei Aufgaben: Der aktuelle Zustand entscheidet, was passiert.
bearbeitenKnopf.addEventListener('click', async () => {
  bearbeitenKnopf.disabled = true;   // verhindert doppeltes Tippen
  if (inBearbeitung) {
    await bearbeitungBeenden();
  } else {
    await bearbeitungStarten();
  }
  bearbeitenKnopf.disabled = false;
});


// ------------------------------------------------------------------
// 7. FORMULAR
// Neu:    "Neuer Lauf" -> leeres Formular -> "Speichern"
// Ändern: nach rechts wischen -> ausgefülltes Formular -> "Speichern"
// Jeder Lauf wird sofort gespeichert, nicht erst beim Beenden der Bearbeitung.
// ------------------------------------------------------------------
const laufFormular = document.querySelector('#lauf-formular');

// Der Lauf, der gerade geändert wird. null = es wird ein neuer erfasst.
let geaenderterLauf = null;

// So weit war die Liste gescrollt, bevor das Formular aufging.
let scrollStand = 0;

// Zeigt entweder das Formular oder die Liste.
function formularZeigen(offen) {
  if (offen) scrollStand = window.scrollY;

  laufFormular.hidden = !offen;
  liste.hidden = offen;
  document.querySelector('#neu-bereich').hidden = offen;

  // Solange das Formular offen ist, lässt sich die Bearbeitung nicht beenden.
  // Sonst wären halb ausgefüllte Angaben mit einem Tipp verloren.
  bearbeitenKnopf.disabled = offen;

  // Formular: ganz nach oben. Liste: zurück an die Stelle von vorher.
  // 'instant' = sofort. Bootstrap würde sonst sichtbar dorthin fahren.
  window.scrollTo({ top: offen ? 0 : scrollStand, behavior: 'instant' });
}

// Das heutige Datum in der Form, die <input type="date"> braucht: '2026-12-28'
function heute() {
  const jetzt = new Date();
  // padStart füllt links mit Nullen auf: '3' -> '03'. Monate zählen ab 0, darum + 1.
  const monat = String(jetzt.getMonth() + 1).padStart(2, '0');
  const tag = String(jetzt.getDate()).padStart(2, '0');
  return `${jetzt.getFullYear()}-${monat}-${tag}`;
}

// --- Zeiten: 'hh:mm' (Startzeit) oder 'hh:mm:ss' (die anderen) ---
//
// Die Ziffern füllen das Feld von links nach rechts, der Rest bleibt 0.
// Der Strich | ist der Cursor. Beim Tippen von 0052:
//   0|0:00:00    00|:00:00    00:5|0:00    00:52|:00

// Bringt den Inhalt eines Zeitfelds nach jedem Tastendruck wieder in Form.
// anzahl = wie viele Ziffern das Feld zeigt (4 oder 6)
function zeitFeldOrdnen(feld, anzahl) {
  // 1. Den Text beim Cursor teilen und nur die Ziffern behalten.
  //    selectionStart ist die Position des Cursors, \D bedeutet "alles ausser Ziffern".
  const cursor = feld.selectionStart;
  const links = feld.value.slice(0, cursor).replace(/\D/g, '');
  let rechts = feld.value.slice(cursor).replace(/\D/g, '');

  // 2. Rechts vom Cursor hat es noch so viele Plätze:
  const plaetze = Math.max(anzahl - links.length, 0);

  // 3. Rechts auf genau diese Länge bringen.
  //    Ziffer getippt:  eine zu viel  -> die erste fällt weg, sie wird überschrieben
  //    Ziffer gelöscht: eine zu wenig -> vorne kommt eine 0 an ihre Stelle
  rechts = rechts.slice(Math.max(rechts.length - plaetze, 0)).padStart(plaetze, '0');

  // 4. Zusammensetzen und in Zweierstücke mit Doppelpunkten zerlegen:
  //    '005200' -> ['00', '52', '00'] -> '00:52:00'
  const ziffern = (links + rechts).slice(0, anzahl);
  feld.value = ziffern.match(/\d\d/g).join(':');

  // 5. Den Cursor wieder hinter die letzte getippte Ziffer setzen, denn beim Ändern
  //    von value springt er ans Ende. Vor der 3. und der 5. Ziffer steht je ein
  //    Doppelpunkt, den zählen wir dazu. Math.floor rundet ab.
  const getippt = Math.min(links.length, anzahl);
  const position = getippt === 0 ? 0 : getippt + Math.floor((getippt - 1) / 2);
  feld.setSelectionRange(position, position);
}

// Lauter Nullen bedeutet "nichts eingetragen", in der Datenbank also null.
function zeitOderNull(text) {
  return /[1-9]/.test(text) ? text : null;   // enthält der Text eine Ziffer von 1 bis 9?
}

// Prüft eine Zeit. Die Antwort ist eine Fehlermeldung oder '' (in Ordnung).
function zeitFehler(text) {
  // Aus '00:52:40' wird [0, 52, 40]. map wendet Number auf jedes Stück an
  // und macht damit aus Text eine Zahl.
  const teile = text.split(':').map(Number);

  // Gilt für alle drei Zeiten: Auch in Calc gehen sie nur bis 23:59:59.
  if (teile[0] > 23) {
    return 'Stunden gehen nur bis 23';
  }
  // slice(1) = alles ausser den Stunden. some fragt: Trifft es auf mindestens eines zu?
  if (teile.slice(1).some((teil) => teil > 59)) {
    return 'Minuten und Sekunden gehen nur bis 59';
  }
  return '';
}

// --- Vorschläge beim Tippen (Strecke und Wetter) ---

// Sammelt alle bisherigen Werte einer Spalte, jeden nur einmal, der häufigste zuerst.
function haeufigsteWerte(spalte, alleLaeufe) {
  // Eine Map ist eine Tabelle mit zwei Spalten, hier: Text -> Anzahl.
  const anzahl = new Map();

  for (const lauf of alleLaeufe) {
    // \s+ bedeutet "ein oder mehrere Leerzeichen". Wir machen daraus genau eines,
    // damit '5 km' und '5  km' als derselbe Eintrag zählen.
    // ?? '' : Fehlt der Wert (null), nehmen wir einen leeren Text.
    const text = (lauf[spalte] ?? '').replace(/\s+/g, ' ').trim();
    if (text === '') continue;   // continue = weiter mit dem nächsten Lauf

    anzahl.set(text, (anzahl.get(text) ?? 0) + 1);
  }

  // [...anzahl] macht aus der Map eine Liste von Paaren: ['Schön', 471], ...
  // sort ordnet nach der Anzahl (b vor a = grösste zuerst), map behält nur den Text.
  return [...anzahl]
    .sort((a, b) => b[1] - a[1])
    .map((paar) => paar[0]);
}

// Schreibt die Werte als <option> in die <datalist> im HTML.
function vorschlaegeFuellen(spalte, alleLaeufe) {
  const optionen = haeufigsteWerte(spalte, alleLaeufe).map((text) => {
    const option = document.createElement('option');
    option.value = text;
    return option;
  });
  // Die drei Punkte übergeben alle Einträge einzeln statt als eine Liste.
  document.querySelector(`#vorschlaege-${spalte}`).replaceChildren(...optionen);
}

// --- Fehlerhafte Eingaben melden ---

const speichernKnopf = document.querySelector('#speichern');

// Das Feld, das beim letzten Speichern falsch war. null = keines.
let fehlerFeld = null;

// Prüft ein einzelnes Feld. Die Antwort ist die Meldung oder '' (in Ordnung).
function feldFehler(feld) {
  // matches fragt: Passt das Feld zu dieser CSS-Auswahl? Hier: Ist es ein Zeitfeld?
  if (feld.matches('[data-ziffern]')) {
    const text = zeitFehler(feld.value);
    // labels[0] ist die Beschriftung des Feldes, zum Beispiel "Endzeit".
    return text === '' ? '' : `${feld.labels[0].textContent}: ${text}`;
  }

  // validity.valid: Was sagt der Browser zu den Regeln im HTML (required, step="1")?
  if (feld.validity.valid) return '';
  if (feld.id === 'datum') return 'Datum: Bitte ausfüllen';
  if (feld.id === 'temp_c') return 'Temperatur: Nur Ganzzahlen möglich';
  return 'Ungültige Eingabe';   // zur Sicherheit, falls später Felder dazukommen
}

// Prüft beim Speichern alle Felder. Die Antwort ist true (alles in Ordnung) oder
// false. Beim ersten Fehler erscheint die Meldung oben, und "Speichern" ist
// gesperrt, bis man das Feld ändert.
function eingabenPruefen() {
  // elements enthält alle Felder in der Reihenfolge, in der sie im HTML stehen.
  // So kommt der oberste Fehler immer zuerst.
  for (const feld of laufFormular.elements) {
    const text = feldFehler(feld);
    if (text !== '') {
      fehlerFeld = feld;
      speichernKnopf.disabled = true;
      melden(text);
      window.scrollTo(0, 0);   // zur Meldung scrollen
      return false;
    }
  }
  return true;
}

// Blendet die Meldung aus und gibt "Speichern" wieder frei.
function fehlerAufheben() {
  fehlerFeld = null;
  speichernKnopf.disabled = false;
  melden('');
}

// Ein Ereignis in einem Feld steigt zum Formular auf. Darum genügt hier EIN
// Aufpasser für alle Felder. target ist das Feld, in dem etwas geändert wurde.
laufFormular.addEventListener('input', (ereignis) => {
  if (ereignis.target === fehlerFeld) fehlerAufheben();
});

// --- Zeitfelder ---

for (const feld of document.querySelectorAll('[data-ziffern]')) {
  // dataset.ziffern liest das Attribut data-ziffern aus dem HTML
  const anzahl = Number(feld.dataset.ziffern);

  // input: nach jeder Änderung im Feld, also bei jedem Tippen und Löschen
  feld.addEventListener('input', () => {
    zeitFeldOrdnen(feld, anzahl);
  });

  // blur: wenn man das Feld verlässt. Stehen nur Nullen da, leeren wir es.
  // Dann erscheinen die grauen Nullen des Platzhalters.
  feld.addEventListener('blur', () => {
    if (zeitOderNull(feld.value) === null) feld.value = '';
  });
}

// --- Vorzeichen der Temperatur ---

const vorzeichenKnopf = document.querySelector('#vorzeichen');
const temperaturFeld = document.querySelector('#temp_c');

// true = Minusgrade. Der Knopf zeigt den Zustand, die Variable merkt ihn sich.
let istMinus = false;

function vorzeichenSetzen(minus) {
  istMinus = minus;
  vorzeichenKnopf.textContent = minus ? '−' : '+';
}

// Ein Tipp kehrt das Vorzeichen um: Das ! macht aus true false und umgekehrt.
vorzeichenKnopf.addEventListener('click', () => vorzeichenSetzen(!istMinus));

// Wer am PC "-5" tippt, soll das weiterhin können: Das Minus wandert in den Knopf,
// im Feld bleibt die 5.
temperaturFeld.addEventListener('input', () => {
  if (temperaturFeld.value.startsWith('-')) {
    temperaturFeld.value = temperaturFeld.value.slice(1);   // alles nach dem Minus
    vorzeichenSetzen(true);
  }
});

// Macht aus Zahl und Vorzeichen den Wert für die Datenbank, zum Beispiel -5.
function temperaturLesen() {
  if (temperaturFeld.value === '') return null;   // nichts eingetragen
  const zahl = Number(temperaturFeld.value);
  return istMinus ? -zahl : zahl;
}

// --- Werte auslesen ---

// Entfernt Leerzeichen am Rand und macht aus leerem Text null ("nichts eingetragen").
function textOderNull(text) {
  const sauber = text.trim();
  return sauber === '' ? null : sauber;
}

// Macht aus dem Formular ein Objekt mit denselben Namen wie in der Tabelle laufen.
function laufAusFormular() {
  // FormData sammelt alle Felder ein. get('datum') liefert das Feld name="datum".
  const werte = new FormData(laufFormular);

  return {
    datum: werte.get('datum'),
    strecke: textOderNull(werte.get('strecke')),
    startzeit: zeitOderNull(werte.get('startzeit')),
    wetter: textOderNull(werte.get('wetter')),
    temp_c: temperaturLesen(),
    zwischenzeit: zeitOderNull(werte.get('zwischenzeit')),
    dauer: zeitOderNull(werte.get('dauer')),
    sonstiges: textOderNull(werte.get('sonstiges')),
  };
}

// --- Knöpfe ---

// Öffnet das Formular: leer für einen neuen Lauf (lauf = null), sonst ausgefüllt.
function formularOeffnen(lauf) {
  geaenderterLauf = lauf;
  laufFormular.reset();                                   // alle Felder leeren
  fehlerAufheben();                                       // alten Fehler vergessen

  if (lauf === null) {
    vorzeichenSetzen(false);                              // Temperatur beginnt mit +
    document.querySelector('#datum').value = heute();     // Vorschlag: heute
  } else {
    formularFuellen(lauf);
  }
  formularZeigen(true);
}

// Schreibt die Werte eines Laufs in die Felder. ?? '' : null wird zu leerem Text.
function formularFuellen(lauf) {
  // elements.datum ist das Feld mit name="datum"
  const felder = laufFormular.elements;
  felder.datum.value = lauf.datum;
  felder.strecke.value = lauf.strecke ?? '';
  felder.startzeit.value = (lauf.startzeit ?? '').slice(0, 5);   // '12:30:00' -> '12:30'
  felder.wetter.value = lauf.wetter ?? '';
  felder.zwischenzeit.value = lauf.zwischenzeit ?? '';
  felder.dauer.value = lauf.dauer ?? '';
  felder.sonstiges.value = lauf.sonstiges ?? '';

  // Temperatur: Vorzeichen in den Knopf, Zahl ohne Vorzeichen ins Feld.
  // Math.abs macht aus -5 eine 5.
  felder.temp_c.value = lauf.temp_c === null ? '' : Math.abs(lauf.temp_c);
  vorzeichenSetzen(lauf.temp_c < 0);
}

document.querySelector('#neu').addEventListener('click', () => formularOeffnen(null));

document.querySelector('#abbrechen').addEventListener('click', () => {
  melden('');
  formularZeigen(false);
});

// Speichert den Lauf. Die Antwort ist true (gespeichert) oder false.
async function laufSpeichern() {
  if (geaenderterLauf !== null) {
    // Ändern: Hier holen wir die Sperre NICHT neu. Ist sie verloren gegangen, hat
    // Calc den Lauf vielleicht inzwischen geändert, und wir würden das überschreiben.
    // Die Datenbank lehnt dann ab (JX001).
    const { error } = await db.rpc('app_lauf_aendern', {
      p_id: geaenderterLauf.id,
      p_lauf: laufAusFormular(),
    });
    if (error) melden(fehlerText(error));
    return !error;
  }

  // Neuer Lauf:
  // Sperre bestätigen. Lag das Handy lange herum, könnte sie abgelaufen sein.
  const bekommen = await sperreHolen();
  if (!bekommen) return false;

  const { error } = await db.rpc('app_lauf_erfassen', { p_lauf: laufAusFormular() });
  if (!error) return true;

  let text = fehlerText(error);
  if (error.message.includes('fetch')) {
    // Die Verbindung kann auch NACH dem Speichern abgebrochen sein.
    text += ' Der Lauf könnte trotzdem gespeichert sein: Bitte zuerst in der Liste nachsehen.';
  }
  melden(text);
  return false;
}

laufFormular.addEventListener('submit', async (ereignis) => {
  ereignis.preventDefault();

  if (!eingabenPruefen()) return;

  speichernKnopf.disabled = true;   // sonst gäbe ein doppelter Tipp zwei gleiche Läufe
  const gespeichert = await laufSpeichern();
  speichernKnopf.disabled = false;

  if (!gespeichert) {
    // Das Formular bleibt offen und ausgefüllt. Wir scrollen zur Meldung.
    window.scrollTo(0, 0);
    return;
  }

  formularZeigen(false);
  const geladen = await laden();   // neu laden, damit der Lauf am richtigen Ort steht
  if (geladen) {
    //melden('Lauf gespeichert.');
    // setTimeout führt etwas später aus, hier nach 3000 Millisekunden. Steht dann
    // schon eine andere Meldung da, lassen wir sie stehen.
    //setTimeout(() => {
    //  if (document.querySelector('#meldung').textContent === 'Lauf gespeichert.') melden('');
    //}, 3000);
  }
});


// ------------------------------------------------------------------
// 8. WISCHEN
// Nach rechts = ändern (Stift), nach links = löschen (Mülleimer).
//
// Ein Wisch besteht aus drei Ereignissen:
//   pointerdown   Finger (oder Maustaste) geht runter
//   pointermove   er bewegt sich, das kommt viele Male
//   pointerup     er wird losgelassen
// "pointer" steht für Finger, Maus oder Stift. Darum geht es auch am PC mit der Maus.
// ------------------------------------------------------------------

const SCHWELLE = 90;   // so viele Pixel muss man wischen, damit etwas passiert

// Der graue Balken, einmal aus der Vorlage erzeugt.
const balken = document.querySelector('#wisch-balken').content.firstElementChild.cloneNode(true);

// Die zwei Symbole darin: zuerst der Stift, zuletzt der Mülleimer.
const stift = balken.firstElementChild;
const muelleimer = balken.lastElementChild;

// Alles über den laufenden Wisch. null = es wird gerade nicht gewischt.
let wisch = null;

liste.addEventListener('pointerdown', (ereignis) => {
  // Nur während der Bearbeitung, nur der erste Finger, nur die linke Maustaste
  if (!inBearbeitung || !ereignis.isPrimary || ereignis.button !== 0) return;

  // target ist das Element unter dem Finger, closest sucht von dort aus das <li>.
  const li = ereignis.target.closest('li');
  if (li === null) return;

  wisch = {
    li: li,
    inhalt: li.querySelector('[data-feld="inhalt"]'),
    startX: ereignis.clientX,
    startY: ereignis.clientY,
    weg: 0,          // Pixel nach rechts (positiv) oder links (negativ)
    aktiv: false,    // steht schon fest, dass es ein Wisch ist?
  };
});

liste.addEventListener('pointermove', (ereignis) => {
  if (wisch === null) return;

  const x = ereignis.clientX - wisch.startX;
  const y = ereignis.clientY - wisch.startY;

  if (!wisch.aktiv) {
    // Die ersten 10 Pixel entscheiden: eher waagrecht (Wisch) oder senkrecht (Scrollen)?
    // Math.abs = Betrag, also ohne Vorzeichen.
    if (Math.abs(x) < 10 && Math.abs(y) < 10) return;
    if (Math.abs(y) >= Math.abs(x)) {
      wisch = null;
      return;
    }
    wisch.aktiv = true;
    wisch.inhalt.classList.remove('gleiten');       // folgt dem Finger ohne Verzögerung
    wisch.li.prepend(balken);                       // Balken hinter diesen Lauf legen
    liste.setPointerCapture(ereignis.pointerId);    // auch ausserhalb der Liste weiter melden
  }

  // Nur das passende Symbol zeigen. toggle setzt die Klasse, wenn die Bedingung
  // stimmt, und entfernt sie sonst. "invisible" (Bootstrap) macht unsichtbar, lässt
  // aber den Platz frei, damit das andere Symbol auf seiner Seite bleibt.
  stift.classList.toggle('invisible', x < 0);        // nach links: kein Stift
  muelleimer.classList.toggle('invisible', x > 0);   // nach rechts: kein Mülleimer

  wisch.weg = x;
  wisch.inhalt.style.transform = `translateX(${x}px)`;   // Vorderseite verschieben
});

liste.addEventListener('pointerup', async () => {
  const fertig = wisch;
  wisch = null;
  if (fertig === null || !fertig.aktiv) return;   // nur ein Tipp, kein Wisch

  // dataset.id ist Text, lauf.id eine Zahl. Number macht sie vergleichbar.
  const lauf = geladeneLaeufe.find((einer) => einer.id === Number(fertig.li.dataset.id));

  if (fertig.weg > SCHWELLE) {
    zurueckgleiten(fertig.inhalt);
    formularOeffnen(lauf);
  } else if (fertig.weg < -SCHWELLE) {
    // Der Lauf bleibt verschoben, bis das Fenster beantwortet ist.
    const ja = await loeschenBestaetigen(lauf);
    if (ja) await laufLoeschen(lauf);
    zurueckgleiten(fertig.inhalt);
  } else {
    zurueckgleiten(fertig.inhalt);                 // zu wenig weit: nichts tun
  }
});

// pointercancel: Der Browser bricht ab, zum Beispiel weil er selbst scrollt.
liste.addEventListener('pointercancel', () => {
  if (wisch !== null) zurueckgleiten(wisch.inhalt);
  wisch = null;
});

function zurueckgleiten(inhalt) {
  inhalt.classList.add('gleiten');   // siehe css/stil.css
  inhalt.style.transform = '';       // Verschiebung aufheben
}

// Öffnet das Fenster und wartet auf die Antwort: true = löschen.
function loeschenBestaetigen(lauf) {
  const fenster = document.querySelector('#loeschen-fenster');
  document.querySelector('#loeschen-text').textContent =
    `${datumText(lauf.datum)} · ${lauf.strecke ?? '-'} · ${dauerText(lauf.dauer)}`;
  fenster.returnValue = '';   // Antwort vom letzten Mal vergessen
  fenster.showModal();

  // Ein Promise ist ein Versprechen auf einen späteren Wert. await wartet darauf.
  // Eingelöst wird es, wenn das Fenster schliesst. returnValue ist der value des
  // gedrückten Knopfs. Die Zurück-Taste zählt wie Abbrechen.
  return new Promise((einloesen) => {
    fenster.addEventListener('close', () => einloesen(fenster.returnValue === 'ja'), { once: true });
  });
}

async function laufLoeschen(lauf) {
  const { error } = await db.rpc('app_lauf_loeschen', { p_id: lauf.id });
  if (error) {
    melden(fehlerText(error));
    window.scrollTo(0, 0);   // zur Meldung scrollen
    return;
  }
  await laden();
}


// ------------------------------------------------------------------
// 9. LIVE
// Speichert Calc etwas, meldet Supabase das der App, und sie lädt die Liste neu.
// Dafür bleibt eine Verbindung offen (WebSocket). Das ist wie ein Telefongespräch,
// in dem auch Supabase von sich aus etwas sagen kann. Eine normale Anfrage ist
// dagegen wie ein Brief: Antwort gibt es nur, wenn die App zuerst schreibt.
// Die Tabelle ist in sql/05_live.sql dafür freigegeben.
// ------------------------------------------------------------------

// Lädt die Liste im Hintergrund neu. Anders als laden() zeigt diese Funktion keine
// Fehler an: Klappt es gerade nicht, bleibt einfach die bisherige Liste stehen.
async function stillAktualisieren() {
  // Nicht während der Bearbeitung (dann kann Calc ohnehin nichts ändern) und nur,
  // wenn die Liste überhaupt zu sehen ist.
  if (inBearbeitung || liste.hidden) return;

  try {
    const laeufe = await laeufeHolen();
    // Nochmals prüfen: Während des Wartens könnte die Bearbeitung begonnen haben.
    if (inBearbeitung) return;
    laeufeUebernehmen(laeufe);
    if (laeufe.length > 0) melden('');   // eine alte Meldung ist jetzt überholt
  } catch (fehler) {
    console.warn('Aktualisieren hat nicht geklappt:', fehler);
  }
}

// Ändert Calc zehn Läufe auf einmal, kommen zehn Meldungen kurz nacheinander. Wir
// wollen aber nur einmal laden. Darum warten wir nach jeder Meldung eine halbe
// Sekunde, und jede neue Meldung beginnt die Wartezeit von vorne.
let wartezeit = null;

function aktualisierungPlanen() {
  clearTimeout(wartezeit);                                 // bisherige Wartezeit abbrechen
  wartezeit = setTimeout(stillAktualisieren, 500);         // neue starten (Millisekunden)
}

// Öffnet die Verbindung. Danach läuft alles von selbst.
function liveStarten() {
  db.channel('laufen-live')                                // Name frei gewählt
    .on(
      'postgres_changes',
      { event: '*', schema: 'public', table: 'laufen' },   // * = neu, geändert, gelöscht
      aktualisierungPlanen,
    )
    .subscribe((zustand) => {
      // SUBSCRIBED heisst "Verbindung steht". Das kommt auch nach einem Unterbruch.
      // Was wir dazwischen verpasst haben, holen wir hier nach.
      if (zustand === 'SUBSCRIBED') aktualisierungPlanen();
    });
}

// Android trennt die Verbindung, wenn die App eine Weile im Hintergrund ist. Darum
// laden wir auch neu, sobald man sie wieder nach vorne holt.
document.addEventListener('visibilitychange', () => {
  if (document.visibilityState === 'visible') aktualisierungPlanen();
});


// ------------------------------------------------------------------
// 10. START
// Bis hierher wurde nur beschrieben, WIE etwas geht. Erst der Aufruf ganz unten tut es.
// ------------------------------------------------------------------
async function start() {
  if (SUPABASE_URL.includes('DEIN-PROJEKT') || SUPABASE_KEY.includes('DEIN-KEY')) {
    melden('Bitte zuerst Adresse und Schlüssel in js/konfig.js eintragen.', 'secondary');
    return;
  }

  // Die Bibliothek merkt sich die Anmeldung im Browser. session ist null,
  // wenn niemand angemeldet ist.
  const { data } = await db.auth.getSession();
  const angemeldet = data.session !== null;

  ansichtZeigen(angemeldet);
  if (angemeldet) {
    // Aufräumen: Wurde die App mitten in einer Bearbeitung geschlossen, ist unsere
    // Sperre noch da und Calc wäre bis zu 2 Stunden blockiert. Darum geben wir sie
    // beim Start frei. Eine Sperre von Calc rührt die Funktion nicht an.
    // Klappt es nicht, ist das hier kein Problem, deshalb prüfen wir keinen Fehler.
    await db.rpc('app_sperre_freigeben');
    await laden();
    liveStarten();
  }
}

start();
