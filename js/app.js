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
//   7. Start        hier geht es los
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
    //   SELECT id, datum, ... FROM laeufe
    //   ORDER BY datum DESC, startzeit DESC NULLS LAST, id DESC
    const { data, error } = await db
      .from('laeufe')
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
async function laden() {
  melden('Läufe werden geladen ...');
  try {
    const laeufe = await laeufeHolen();
    listeZeigen(laeufe);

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
    return 'Die Sperre ist in Supabase noch nicht eingerichtet. Wurde 02_sperre.sql ausgeführt?';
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
});


// ------------------------------------------------------------------
// 6. BEARBEITEN
// Calc und App teilen sich eine Sperre: die Tabelle sperre mit einer einzigen
// Zeile. Nur wer dort eingetragen ist, darf ändern. Calc trägt sich als 'pc' ein,
// die App als 'android'. Nach 2 Stunden gilt eine Sperre als abgelaufen.
//
// db.rpc('name') ruft eine Funktion auf, die IN der Datenbank liegt.
// Unsere zwei Funktionen stehen in sql/02_sperre.sql.
// ------------------------------------------------------------------

// Merkt sich, ob gerade bearbeitet wird. let statt const, weil der Wert wechselt.
let inBearbeitung = false;

const bearbeitenKnopf = document.querySelector('#bearbeiten');

// Setzt den Zustand und passt die Beschriftung an.
// bedingung ? a : b bedeutet: a, wenn die Bedingung stimmt, sonst b.
function bearbeitungSetzen(aktiv) {
  inBearbeitung = aktiv;
  bearbeitenKnopf.textContent = aktiv ? 'Bearbeitung beenden' : 'Bearbeitung starten';
}

async function bearbeitungStarten() {
  const { data, error } = await db.rpc('app_sperre_holen');

  if (error) {
    melden(fehlerText(error));
    return;
  }

  // data ist die Antwort der Datenbank: { ok: true } oder
  // { ok: false, von: 'pc', seit: '2026-12-28T11:30:00+00:00' }
  if (!data.ok) {
    // new Date rechnet die Zeit des Servers in unsere Ortszeit um.
    const seit = new Date(data.seit).toLocaleTimeString('de-CH', { hour: '2-digit', minute: '2-digit' });
    const wer = data.von === 'pc' ? 'Calc am PC' : data.von;
    melden(`Gesperrt: ${wer} bearbeitet die Läufe seit ${seit} Uhr.`);
    return;
  }

  bearbeitungSetzen(true);

  // Neu laden, damit wir sicher den neusten Stand bearbeiten.
  // Calc könnte seit dem letzten Laden etwas geändert haben.
  /*
  const geladen = await laden();
  if (geladen) {
    melden('Bearbeitung läuft. Calc ist solange gesperrt.');
  }
    */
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
// 7. START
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
  }
}

start();
