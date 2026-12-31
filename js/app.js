// ==================================================================
// app.js: Anmeldung, Blätter (Laufen, Schwimmen, Kraftübungen) und ihre Listen
//
// Aufbau dieser Datei:
//   1. Verbindung   Zugang zu Supabase vorbereiten
//   2. Blätter      was die Blätter voneinander unterscheidet
//   3. Umwandeln    Werte der Datenbank -> lesbarer Text
//   4. Anzeigen     Vorlage kopieren, ausfüllen, in die Liste hängen
//   5. Laden        Einträge aus Supabase holen, Blatt wechseln
//   6. Startseite   Boxen für die Blätter, Zurück-Taste
//   7. Anmelden     Anmeldeformular und Abmelden
//   8. Bearbeiten   Sperre holen und freigeben
//   9. Formular     einen Eintrag erfassen oder ändern
//  10. Wischen      nach rechts = ändern, nach links = löschen
//  11. Live         automatisch aktualisieren, wenn sich in Calc etwas ändert
//  12. Start        hier geht es los
//
// "Eintrag" ist der Oberbegriff für eine Zeile der Liste: ein Lauf, ein Schwumm oder eine Kraftübung.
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
// 2. BLÄTTER
// Der ganze übrige Code funktioniert für alle Blätter gleich. Was verschieden ist,
// steht nur hier. Ein neues Blatt braucht also vor allem einen neuen Eintrag.
//
//   name         steht oben als Titel
//   tabelle      Name der Tabelle in der Datenbank
//   spalten      diese Spalten holen wir
//   einzahl      So heisst ein einzelner Eintrag
//   dbName       dasselbe für die Namen der Funktionen in der Datenbank, also klein und
//                ohne Umlaute. Aus 'schwumm' wird zum Beispiel app_schwumm_erfassen
//   neu          Beschriftung des Knopfs unten
//   wechselFrage Titel des Fensters, wenn man mit offenem Formular hierher wechselt
//   vorschlaege  Felder im Formular, die beim Tippen Vorschläge zeigen
//   ansicht      Funktion: Welche Werte stehen wo in der Liste?
//                  titel      fett, links      endzeit    fett, rechts
//                  zusatz     graue Zeile, nach Datum und Startzeit
//                  bemerkung  letzte Zeile
//                Ein Blatt ohne Endzeit lässt endzeit einfach weg
//   eintraege    die zuletzt geladenen Einträge. null = noch nie geladen
// ------------------------------------------------------------------
const BLAETTER = {
  laufen: {
    name: 'Laufen',
    tabelle: 'laufen',
    spalten: 'id, datum, strecke, startzeit, wetter, temp_c, zwischenzeit, dauer, sonstiges',
    einzahl: 'Lauf',
    dbName: 'lauf',
    neu: 'Neuer Lauf',
    wechselFrage: 'Zu den Läufen wechseln?',
    vorschlaege: ['strecke', 'wetter'],
    ansicht: (lauf) => ({
      titel: lauf.strecke,
      endzeit: lauf.dauer,
      zusatz: [lauf.wetter, mitEinheit(lauf.temp_c, '°C')],
      bemerkung: lauf.sonstiges,
    }),
    eintraege: null,
  },

  schwimmen: {
    name: 'Schwimmen',
    tabelle: 'schwimmen',
    spalten: 'id, datum, startzeit, ort, distanz_m, zwischenzeit, endzeit, technik, kommentar',
    einzahl: 'Schwumm',
    dbName: 'schwumm',
    neu: 'Neuer Schwumm',
    wechselFrage: 'Zu den Schwümmen wechseln?',
    vorschlaege: ['ort', 'technik'],
    ansicht: (schwumm) => ({
      titel: mitEinheit(schwumm.distanz_m, 'm'),
      endzeit: schwumm.endzeit,
      zusatz: [schwumm.ort, schwumm.technik],
      bemerkung: schwumm.kommentar,
    }),
    eintraege: null,
  },

  kraftuebungen: {
    name: 'Kraftübungen',
    tabelle: 'kraftuebungen',
    spalten: 'id, datum, startzeit, uebungsroutine, kommentar',
    einzahl: 'Kraftübung',
    dbName: 'kraftuebung',
    neu: 'Neue Kraftübung',
    wechselFrage: 'Zu den Kraftübungen wechseln?',
    vorschlaege: ['uebungsroutine'],
    ansicht: (kraftuebung) => ({
      titel: kraftuebung.uebungsroutine,
      zusatz: [],
      bemerkung: kraftuebung.kommentar,
    }),
    eintraege: null,
  },
};

// Das Blatt, das gerade angezeigt wird.
let blatt = BLAETTER.laufen;


// ------------------------------------------------------------------
// 3. UMWANDELN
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

// (6, '°C') -> '6 °C'. Fehlt der Wert (null), bleibt es null.
function mitEinheit(wert, einheit) {
  return wert === null ? null : `${wert} ${einheit}`;
}

// Verhindert Zeilenumbrüche zwischen Zahl und Einheit, zum Beispiel bei '6 °C'.
// Dafür ersetzen wir das Leerzeichen durch ein "geschütztes": Es sieht gleich aus, aber
// der Browser bricht dort nie um. In JavaScript schreibt man es \u00a0.
//
// Das gilt nur für die Anzeige, in der Datenbank bleibt alles unverändert. Weil auch
// deine eigenen Texte hier durchlaufen, klappt es ebenso bei '5 km' in einer Bemerkung.
//
// Das Suchmuster, Stück für Stück:
//   (?<=\d)         davor steht eine Ziffer
//    +              ein oder mehrere Leerzeichen, nur sie werden ersetzt
//   (?=(...))       danach folgt eine dieser Einheiten
//   (?!\p{L})       ... und dann kein weiterer Buchstabe: '2 m' ja, '2 mit' nein
//   gu              g = alle Treffer, nicht nur den ersten; u braucht es für \p{L}
// Fehlt dir eine Einheit, ergänze sie in der Liste, getrennt durch |.
const VOR_EINHEIT = /(?<=\d) +(?=(°C|Uhr|km|hm|cm|m|kg|h|min|Min|Minuten?|s|sek|Sek|Sekunden?|Stunden?|mal|%)(?!\p{L}))/gu;

function ohneUmbruch(text) {
  return text.replace(VOR_EINHEIT, '\u00a0');
}

// Baut die graue Zeile: 'Do 24.12.2026 · 12:30 Uhr · Bedeckt · 6 °C · ...'
// Datum und Startzeit gibt es auf jedem Blatt. Was danach steht, kommt als Liste zusatz
// aus BLAETTER. Am Schluss folgt die Zwischenzeit.
function detailsText(eintrag, zusatz) {
  // ? a : b bedeutet: a, wenn die Bedingung stimmt, sonst b.
  // Die drei Punkte fügen die Werte aus zusatz einzeln ein.
  const teile = [
    datumText(eintrag.datum),
    eintrag.startzeit === null ? null : `${eintrag.startzeit.slice(0, 5)} Uhr`,   // '12:30:00' -> '12:30'
    ...zusatz,
    // == null (mit zwei =) trifft auf null zu und auch auf undefined. undefined heisst:
    // Dieses Blatt hat gar keine Zwischenzeit (Kraftübungen).
    eintrag.zwischenzeit == null ? null : `Zwischenzeit\u00a0${dauerText(eintrag.zwischenzeit)}`,   // auch hier kein Umbruch
  ];

  // filter behält nur, was nicht null ist. So gibt es bei Lücken keine leeren Stellen.
  // join klebt den Rest zu einem Text zusammen, mit ' · ' dazwischen.
  return teile.filter((teil) => teil !== null).join(' · ');
}


// ------------------------------------------------------------------
// 4. ANZEIGEN
// ------------------------------------------------------------------

// document ist die ganze Seite. querySelector sucht darin ein Element,
// mit denselben Auswahlregeln wie CSS: # steht für eine id.
const liste = document.querySelector('#liste');
const vorlage = document.querySelector('#vorlage-eintrag');

// Erzeugt aus einem Eintrag das fertige <li>.
function eintragElement(eintrag) {
  // Welche Werte stehen wo? Das weiss das Blatt selbst (siehe BLAETTER).
  const ansicht = blatt.ansicht(eintrag);

  // Kopie der Vorlage. true = mit allem, was darin steckt.
  const kopie = vorlage.content.cloneNode(true);

  // Die id am <li> merken, damit wir beim Wischen wissen, welcher Eintrag es ist.
  // Im HTML wird daraus data-id="...".
  kopie.querySelector('li').dataset.id = eintrag.id;

  // [data-feld="..."] sucht das Element mit diesem Attribut, nur in der Kopie.
  // textContent setzt reinen Text. Zeichen wie < werden dabei nie als HTML gelesen.
  // a ?? b bedeutet: nimm a, ausser a ist null, dann nimm b.
  kopie.querySelector('[data-feld="titel"]').textContent = ohneUmbruch(ansicht.titel ?? '-');
  kopie.querySelector('[data-feld="details"]').textContent = ohneUmbruch(detailsText(eintrag, ansicht.zusatz));

  // Endzeit: Ist sie leer (null), steht ein Bindestrich da. Hat das Blatt gar keine
  // Endzeit (undefined), entfernen wir die Stelle.
  const endzeit = kopie.querySelector('[data-feld="endzeit"]');
  if (ansicht.endzeit !== undefined) {
    endzeit.textContent = dauerText(ansicht.endzeit);
  } else {
    endzeit.remove();
  }

  // Bemerkung: fehlt sie, entfernen wir die ganze Zeile.
  const bemerkung = kopie.querySelector('[data-feld="bemerkung"]');
  if (ansicht.bemerkung !== null) {
    bemerkung.textContent = ohneUmbruch(ansicht.bemerkung);
  } else {
    bemerkung.remove();
  }

  return kopie;
}

// Zeigt alle Einträge an, in der Reihenfolge des Arrays.
function listeZeigen(eintraege) {
  liste.replaceChildren();   // zuerst leeren, sonst stünde beim zweiten Mal alles doppelt da

  // Die Schleife läuft einmal pro Eintrag durch.
  for (const eintrag of eintraege) {
    liste.append(eintragElement(eintrag));
  }
}


// Zeigt eine Meldung an. art ist eine Farbe von Bootstrap:
// 'secondary' = grau, 'danger' = rot. Ein leerer Text blendet die Meldung aus.
function melden(text, art = 'secondary') {
  const meldung = document.querySelector('#meldung');
  meldung.textContent = ohneUmbruch(text);
  meldung.className = `alert alert-${art} m-3`;
  meldung.hidden = text === '';
}

// --- Blattauswahl oben links ---

const titel = document.querySelector('#titel');
const blattMenue = document.querySelector('#blatt-menue');

// Stellt Titel, Farben und Knöpfe auf das gewählte Blatt ein.
function blattAnzeigen() {
  titel.textContent = blatt.name;
  titel.classList.add('dropdown-toggle');   // der kleine Pfeil
  document.querySelector('#neu').textContent = blatt.neu;

  // Farben: css/stil.css wählt sie anhand von <body data-blatt="...">.
  // Die Klasse "sofort" schaltet die verzögerten Farbwechsel der Knöpfe kurz aus.
  document.body.classList.add('sofort');
  document.body.dataset.blatt = blatt.tabelle;
  const hell = getComputedStyle(document.body).getPropertyValue('--blatt-hell');
  getComputedStyle(bearbeitenKnopf).color;   // zwingt den Browser, die Farben jetzt zu setzen
  document.body.classList.remove('sofort');

  statusleisteFaerben(hell.trim());

  // In der Liste das aktuelle Blatt hervorheben. active ist eine Klasse von Bootstrap.
  for (const knopf of blattMenue.children) {
    knopf.classList.toggle('active', knopf.dataset.blatt === blatt.tabelle);
  }
}

// Gibt der Statusleiste des Handys (ganz oben, mit Uhr und Akku) eine Farbe.
function statusleisteFaerben(farbe) {
  document.querySelector('meta[name="theme-color"]').content = farbe;
}

// Klappt die Auswahl auf (true) oder zu (false).
function menueZeigen(offen) {
  blattMenue.classList.toggle('show', offen);
  titel.setAttribute('aria-expanded', offen);   // für Vorleseprogramme
}

// Tippen auf den Titel: aufklappen, oder zuklappen, wenn die Liste schon offen ist.
titel.addEventListener('click', () => menueZeigen(!blattMenue.classList.contains('show')));

// Tippen auf einen Eintrag der Liste: Blatt wechseln.
blattMenue.addEventListener('click', async (ereignis) => {
  menueZeigen(false);

  // "Startseite" macht dasselbe wie die Zurück-Taste, siehe Abschnitt 6.
  if (ereignis.target.id === 'zur-startseite') {
    history.back();
    return;
  }

  const name = ereignis.target.dataset.blatt;
  if (name === undefined) return;   // zwischen die Einträge getippt

  const neuesBlatt = BLAETTER[name];
  if (neuesBlatt === blatt) return;   // dieses Blatt ist schon offen

  const verlassen = await formularVerlassen(neuesBlatt.wechselFrage);
  if (verlassen) blattOeffnen(neuesBlatt);
});

// Fragt nach, falls das Formular offen ist, und schliesst es dann. Die Antwort ist
// true (es darf gewechselt werden) oder false (abgebrochen, alles bleibt, wie es ist).
async function formularVerlassen(frage) {
  if (formular.hidden) return true;   // kein Formular offen, nichts geht verloren

  const ja = await nachfragen({
    titel: frage,
    text: geaenderterEintrag === null
      ? 'Die bereits erfassten Felder gehen damit verloren.'
      : 'Sämtliche Änderungen gehen damit verloren.',
    knopf: 'Wechseln',
  });
  if (ja) formularZeigen(false);
  return ja;
}

// Tippen irgendwo sonst oder die Escape-Taste: zuklappen.
document.addEventListener('pointerdown', (ereignis) => {
  // closest sucht vom angetippten Element aus nach oben.
  if (ereignis.target.closest('.dropdown') === null) menueZeigen(false);
});
document.addEventListener('keydown', (ereignis) => {
  if (ereignis.key === 'Escape') menueZeigen(false);
});


// ------------------------------------------------------------------
// 5. LADEN
// Eine Antwort aus dem Internet braucht Zeit. await bedeutet: Hier warten, bis
// sie da ist. Die Seite bleibt dabei bedienbar. await ist nur in Funktionen
// erlaubt, vor denen async steht.
// ------------------------------------------------------------------

// Supabase liefert pro Anfrage standardmässig höchstens 1000 Zeilen und lässt
// den Rest OHNE Fehlermeldung weg. Darum holen wir die Einträge in Portionen.
const PORTION = 500;

// Holt alle Einträge eines Blatts, der neuste zuerst.
async function eintraegeHolen(vonBlatt) {
  const alle = [];

  // while (true) wiederholt, bis return die Funktion beendet.
  while (true) {
    // Entspricht in SQL:
    //   SELECT id, datum, ... FROM laufen
    //   ORDER BY datum DESC, startzeit DESC NULLS LAST, id DESC
    const { data, error } = await db
      .from(vonBlatt.tabelle)
      .select(vonBlatt.spalten)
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

// Übernimmt frisch geholte Einträge: merken und, falls das Blatt noch offen ist, anzeigen.
function eintraegeUebernehmen(vonBlatt, eintraege) {
  vonBlatt.eintraege = eintraege;

  // Während des Ladens kann man das Blatt gewechselt haben. Dann nur merken, sonst
  // stünden plötzlich Läufe auf dem Blatt Schwimmen.
  if (vonBlatt !== blatt) return;

  listeZeigen(eintraege);
  for (const spalte of vonBlatt.vorschlaege) {
    vorschlaegeFuellen(spalte, eintraege);
  }
}

// Holt die Einträge des aktuellen Blatts und zeigt sie an. Geht etwas schief,
// erscheint eine Meldung. Die Antwort ist true (hat geklappt) oder false (Fehler).
async function laden() {
  const vonBlatt = blatt;   // merken, für welches Blatt wir laden
  try {
    const eintraege = await eintraegeHolen(vonBlatt);
    eintraegeUebernehmen(vonBlatt, eintraege);
    if (vonBlatt !== blatt || !startseite.hidden) return true;   // inzwischen woanders

    if (eintraege.length === 0) {
      // Der Zeilenschutz meldet keinen Fehler, er liefert einfach nichts.
      melden('Keine Einträge erhalten. Wurden die Dateien im Ordner sql ausgeführt?');
    } else {
      melden('');
    }
    return true;
  } catch (fehler) {
    if (vonBlatt === blatt && startseite.hidden) melden(fehlerText(fehler));
    return false;
  }
}

// Öffnet ein Blatt: von der Startseite aus, von einem anderen Blatt oder beim Start.
async function blattOeffnen(neuesBlatt) {
  // Im Verlauf des Browsers einen Schritt weitergehen (siehe Abschnitt 6). Von Blatt
  // zu Blatt ist das nicht nötig: Die Zurück-Taste führt immer direkt zur Startseite.
  if (history.state !== 'blatt') history.pushState('blatt', '');

  blatt = neuesBlatt;
  seiteMerken(blatt.tabelle);
  melden('');
  blattAnzeigen();

  startseite.hidden = true;
  kopf.hidden = false;
  liste.hidden = false;
  document.querySelector('#neu-bereich').hidden = !inBearbeitung;

  // War das Blatt schon einmal offen, zeigen wir sofort die bekannten Einträge.
  // ?? [] : sonst eine leere Liste. Danach laden wir in jedem Fall neu.
  listeZeigen(blatt.eintraege ?? []);
  window.scrollTo({ top: 0, behavior: 'instant' });
  await laden();
}

// Merkt sich im Browser, wo man zuletzt war, damit die App beim nächsten Start dort
// weitermacht. name ist die Tabelle eines Blatts oder 'start' für die Startseite.
// try/catch: Manche Browser verbieten das Speichern. Dann geht es eben ohne.
function seiteMerken(name) {
  try {
    localStorage.setItem('joxcel-seite', name);
  } catch (fehler) {
    console.warn('Seite nicht gemerkt:', fehler);
  }
}

// Holt das gemerkte Blatt. War man zuletzt auf der Startseite oder ist noch nichts
// gemerkt, gibt es in BLAETTER keinen passenden Eintrag, und die Antwort ist null.
function gemerktesBlattHolen() {
  try {
    return BLAETTER[localStorage.getItem('joxcel-seite')] ?? null;
  } catch (fehler) {
    console.warn('Gemerkte Seite nicht lesbar:', fehler);
    return null;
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
  if (fehler.code === 'JX002') {   // ebenso, aus 04_aendern_loeschen.sql
    return 'Diesen Eintrag gibt es in der Datenbank nicht mehr. Es wurde nichts gespeichert.';
  }
  if (fehler.message.includes('fetch')) {   // fetch = Anfrage ins Internet
    return 'Keine Verbindung zu Supabase. Bitte Internet und die Adresse in konfig.js prüfen.';
  }
  return `Fehler: ${fehler.message}`;
}


// ------------------------------------------------------------------
// 6. STARTSEITE
// Der Browser führt einen Verlauf der besuchten Seiten, und die Zurück-Taste geht darin
// einen Schritt zurück. Unsere App besteht aber nur aus EINER Seite. Damit die
// Zurück-Taste trotzdem funktioniert, tragen wir die Schritte selbst ein:
//
//   'start'  ->  'blatt'
//
//   history.replaceState   den aktuellen Schritt beschriften
//   history.pushState      einen neuen Schritt anhängen
//   history.back           einen Schritt zurück, gleich wie die Zurück-Taste
//   popstate               dieses Ereignis meldet: Es wurde zurückgegangen
// ------------------------------------------------------------------
const startseite = document.querySelector('#startseite');
const kopf = document.querySelector('#kopf');

function startseiteZeigen() {
  kopf.hidden = true;
  liste.hidden = true;
  document.querySelector('#neu-bereich').hidden = true;
  startseite.hidden = false;
  seiteMerken('start');
  melden('');

  // Ohne Blatt am <body> gelten die grauen Farben aus css/stil.css.
  delete document.body.dataset.blatt;
  statusleisteFaerben('#ffffff');   // Weiss, wie der Hintergrund
  window.scrollTo({ top: 0, behavior: 'instant' });
}

// Tippen auf eine Box. closest, weil man auch das Symbol darin treffen kann.
document.querySelector('#start-boxen').addEventListener('click', (ereignis) => {
  const box = ereignis.target.closest('.start-box');
  if (box !== null) blattOeffnen(BLAETTER[box.dataset.blatt]);
});

// Zurück-Taste oder "Startseite" in der Auswahl.
window.addEventListener('popstate', async () => {
  // Nicht angemeldet: Es gibt nichts zu wechseln.
  if (!document.querySelector('#anmeldung').hidden) return;

  // Am PC gibt es auch eine Vorwärts-Taste. Sie führt wieder zum Blatt.
  if (history.state === 'blatt') {
    if (!startseite.hidden) blattOeffnen(blatt);
    return;
  }

  // Der Browser ist jetzt schon einen Schritt zurück. In zwei Fällen bleiben wir aber
  // vorerst auf dem Blatt und hängen den Schritt darum wieder an:
  const fenster = document.querySelector('#fenster');
  if (fenster.open || titel.disabled) {
    // Eine Frage ist offen (dann schliessen wir sie) oder es wird gerade gespeichert.
    history.pushState('blatt', '');
    if (fenster.open) fenster.close();
    return;
  }
  if (!formular.hidden) {
    // Das Formular ist offen: nachfragen, und bei Ja nochmals zurückgehen.
    history.pushState('blatt', '');
    const verlassen = await formularVerlassen('Zur Startseite wechseln?');
    if (verlassen) history.back();
    return;
  }

  startseiteZeigen();
});


// ------------------------------------------------------------------
// 7. ANMELDEN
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
  melden('');
  await nachAnmeldung();
});

// Zeigt das Anmeldeformular, mit grauer Kopfzeile und ohne Auswahl.
function anmeldungZeigen() {
  document.querySelector('#anmeldung').hidden = false;
  startseite.hidden = true;
  statusleisteFaerben('#f8f9fa');

  kopf.hidden = false;
  titel.textContent = 'Joxcel';
  titel.classList.remove('dropdown-toggle');
  titel.disabled = true;
  bearbeitenKnopf.hidden = true;
}

// Ab hier ist man angemeldet: dort weitermachen, wo man zuletzt war. Das ist ein Blatt
// oder die Startseite. Sie erscheint auch, wenn noch nichts gemerkt ist.
async function nachAnmeldung() {
  document.querySelector('#anmeldung').hidden = true;
  titel.disabled = false;
  bearbeitenKnopf.hidden = false;

  // Erster Schritt im Verlauf, damit die Zurück-Taste zur Startseite führt.
  if (history.state === null) history.replaceState('start', '');

  liveStarten();
  const letztesBlatt = gemerktesBlattHolen();
  if (letztesBlatt === null) {
    startseiteZeigen();
  } else {
    await blattOeffnen(letztesBlatt);
  }
}

const abmeldenKnopf = document.querySelector('#abmelden');

abmeldenKnopf.addEventListener('click', async () => {
  abmeldenKnopf.disabled = true;   // verhindert doppeltes Tippen
  await abmelden();
  abmeldenKnopf.disabled = false;
});

async function abmelden() {
  // Läuft noch eine Bearbeitung, zuerst beenden. Sonst bliebe Calc gesperrt.
  // Klappt das nicht, steht der Grund in der Meldung, und wir bleiben angemeldet.
  if (inBearbeitung) {
    await bearbeitungBeenden();
    if (inBearbeitung) return;
  }

  // scope: 'local' meldet nur dieses Gerät ab, nicht auch deine anderen.
  const { error } = await db.auth.signOut({ scope: 'local' });
  if (error) {
    melden(fehlerText(error));
    return;
  }

  // Aufräumen: Verbindungen schliessen und die geladenen Einträge vergessen.
  await db.removeAllChannels();
  for (const einBlatt of Object.values(BLAETTER)) {
    einBlatt.eintraege = null;
  }
  liste.replaceChildren();
  melden('');
  anmeldungZeigen();
}


// ------------------------------------------------------------------
// 8. BEARBEITEN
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

// Setzt den Zustand und passt an, was davon abhängt. Die Bearbeitung gilt für alle
// Blätter gemeinsam, wie in Calc.
// bedingung ? a : b bedeutet: a, wenn die Bedingung stimmt, sonst b.
function bearbeitungSetzen(aktiv) {
  inBearbeitung = aktiv;
  bearbeitenKnopf.textContent = aktiv ? 'Bearbeitung beenden' : 'Bearbeitung starten';
  document.querySelector('#neu-bereich').hidden = !aktiv || !startseite.hidden;   // || bedeutet "oder"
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
    melden(`Gesperrt: ${wer} bearbeitet die Einträge seit ${seit} Uhr.`);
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

  // Auch auf den anderen Blättern könnte Calc etwas geändert haben. Darum vergessen
  // wir deren alte Einträge: Beim Wechseln erscheinen dann nur frisch geladene.
  for (const anderes of Object.values(BLAETTER)) {
    if (anderes !== blatt) anderes.eintraege = null;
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
// 9. FORMULAR
// Neu:    "Neuer Lauf" (oder Schwumm, Kraftübung) -> leeres Formular -> "Speichern"
// Ändern: nach rechts wischen -> ausgefülltes Formular -> "Speichern"
// Jeder Eintrag wird sofort gespeichert, nicht erst beim Beenden der Bearbeitung.
//
// Alle Blätter benutzen dasselbe Formular. Im HTML steht mit data-nur, welche Felder
// nur zu bestimmten Blättern gehören.
// ------------------------------------------------------------------
const formular = document.querySelector('#formular');

// Der Eintrag, der gerade geändert wird. null = es wird ein neuer erfasst.
let geaenderterEintrag = null;

// So weit war die Liste gescrollt, bevor das Formular aufging.
let scrollStand = 0;

// Zeigt entweder das Formular oder die Liste.
function formularZeigen(offen) {
  if (offen) scrollStand = window.scrollY;

  formular.hidden = !offen;
  liste.hidden = offen;
  document.querySelector('#neu-bereich').hidden = offen;

  // Solange das Formular offen ist, lässt sich die Bearbeitung nicht beenden.
  // Sonst wären halb ausgefüllte Angaben mit einem Tipp verloren.
  // Das Blatt kann man wechseln, dann fragt die App aber zuerst nach (Abschnitt 4).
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

// --- Vorschläge beim Tippen (zum Beispiel Strecke, Ort oder Übungsroutine) ---

// Sammelt alle bisherigen Werte einer Spalte, jeden nur einmal, der häufigste zuerst.
function haeufigsteWerte(spalte, alleEintraege) {
  // Eine Map ist eine Tabelle mit zwei Spalten, hier: Text -> Anzahl.
  const anzahl = new Map();

  for (const eintrag of alleEintraege) {
    // \s+ bedeutet "ein oder mehrere Leerzeichen". Wir machen daraus genau eines,
    // damit '5 km' und '5  km' als derselbe Eintrag zählen.
    // ?? '' : Fehlt der Wert (null), nehmen wir einen leeren Text.
    const text = (eintrag[spalte] ?? '').replace(/\s+/g, ' ').trim();
    if (text === '') continue;   // continue = weiter mit dem nächsten Eintrag

    anzahl.set(text, (anzahl.get(text) ?? 0) + 1);
  }

  // [...anzahl] macht aus der Map eine Liste von Paaren: ['Schön', 471], ...
  // sort ordnet nach der Anzahl (b vor a = grösste zuerst), map behält nur den Text.
  return [...anzahl]
    .sort((a, b) => b[1] - a[1])
    .map((paar) => paar[0]);
}

// Schreibt die Werte als <option> in die <datalist> im HTML.
function vorschlaegeFuellen(spalte, alleEintraege) {
  const optionen = haeufigsteWerte(spalte, alleEintraege).map((text) => {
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
  if (feld.id === 'distanz_m') return 'Distanz: Nur Ganzzahlen möglich';
  return 'Ungültige Eingabe';   // zur Sicherheit, falls später Felder dazukommen
}

// Prüft beim Speichern alle Felder. Die Antwort ist true (alles in Ordnung) oder
// false. Beim ersten Fehler erscheint die Meldung oben, und "Speichern" ist
// gesperrt, bis man das Feld ändert.
function eingabenPruefen() {
  // elements enthält alle Felder in der Reihenfolge, in der sie im HTML stehen.
  // So kommt der oberste Fehler immer zuerst.
  for (const feld of formular.elements) {
    if (feld.disabled) continue;   // gehört zu einem anderen Blatt: überspringen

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
formular.addEventListener('input', (ereignis) => {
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

// Liest den Wert eines Felds so aus, wie ihn die Datenbank braucht.
// Die Art des Felds im HTML entscheidet, wie das geht.
function feldLesen(feld) {
  if (feld.id === 'temp_c') return temperaturLesen();               // Sonderfall mit Vorzeichen
  if (feld.matches('[data-ziffern]')) return zeitOderNull(feld.value);
  if (feld.type === 'number') return feld.value === '' ? null : Number(feld.value);
  return textOderNull(feld.value);                                  // Text und Datum
}

// Das Gegenstück: Schreibt einen Wert aus der Datenbank ins Feld.
function feldFuellen(feld, wert) {
  if (feld.id === 'temp_c') {
    // Vorzeichen in den Knopf, Zahl ohne Vorzeichen ins Feld. Math.abs macht aus -5 eine 5.
    feld.value = wert === null ? '' : Math.abs(wert);
    vorzeichenSetzen(wert < 0);
  } else if (feld.id === 'startzeit') {
    feld.value = (wert ?? '').slice(0, 5);   // '12:30:00' -> '12:30'
  } else {
    feld.value = wert ?? '';                 // ?? '' : null wird zu leerem Text
  }
}

// Gibt die Eingabefelder des aktuellen Blatts zurück. Knöpfe haben keinen name,
// Felder der anderen Blätter sind disabled: Beides fällt weg.
// [...x] macht aus x eine Liste, damit es filter gibt.
function aktiveFelder() {
  return [...formular.elements].filter((feld) => feld.name !== '' && !feld.disabled);
}

// Macht aus dem Formular ein Objekt mit denselben Namen wie in der Tabelle:
// { datum: '2026-12-31', ort: 'Kanti Olten', distanz_m: 1000, ... }
function eintragAusFormular() {
  const eintrag = {};
  for (const feld of aktiveFelder()) {
    eintrag[feld.name] = feldLesen(feld);   // [feld.name] = der Name steht in der Variable
  }
  return eintrag;
}

// Zeigt nur die Felder des aktuellen Blatts.
function felderAuswaehlen() {
  for (const bereich of formular.querySelectorAll('[data-nur]')) {
    // 'laufen schwimmen' -> ['laufen', 'schwimmen']. includes fragt: Ist es dabei?
    const passt = bereich.dataset.nur.split(' ').includes(blatt.tabelle);
    bereich.hidden = !passt;

    // disabled: Das Feld zählt nicht mehr mit, weder beim Prüfen noch beim Speichern.
    for (const feld of bereich.querySelectorAll('input, textarea')) {
      feld.disabled = !passt;
    }
  }
}

// --- Öffnen, abbrechen, speichern ---

// Öffnet das Formular: leer für einen neuen Eintrag (null), sonst ausgefüllt.
function formularOeffnen(eintrag) {
  geaenderterEintrag = eintrag;
  felderAuswaehlen();
  formular.reset();                                       // alle Felder leeren
  vorzeichenSetzen(false);                                // Temperatur beginnt mit +
  fehlerAufheben();                                       // alten Fehler vergessen

  if (eintrag === null) {
    document.querySelector('#datum').value = heute();     // Vorschlag: heute
  } else {
    for (const feld of aktiveFelder()) {
      feldFuellen(feld, eintrag[feld.name]);
    }
  }
  formularZeigen(true);
}

document.querySelector('#neu').addEventListener('click', () => formularOeffnen(null));

document.querySelector('#abbrechen').addEventListener('click', () => {
  melden('');
  formularZeigen(false);
});

// Ruft die passende Funktion in der Datenbank auf.
//   aktion   'erfassen', 'aendern' oder 'loeschen'
//   id       welcher Eintrag (beim Erfassen gibt es noch keine)
//   werte    das Objekt aus dem Formular (beim Löschen braucht es keines)
// Auf dem Blatt Schwimmen wird aus 'erfassen' also app_schwumm_erfassen.
function dbAktion(aktion, { id, werte }) {
  // Die Funktionen erwarten p_id und p_lauf, p_schwumm oder p_kraftuebung.
  // Was undefined ist, wird gar nicht erst mitgeschickt.
  return db.rpc(`app_${blatt.dbName}_${aktion}`, { p_id: id, [`p_${blatt.dbName}`]: werte });
}

// Speichert das Formular. Die Antwort ist true (gespeichert) oder false.
async function eintragSpeichern() {
  const werte = eintragAusFormular();

  if (geaenderterEintrag !== null) {
    // Ändern: Hier holen wir die Sperre NICHT neu. Ist sie verloren gegangen, hat
    // Calc den Eintrag vielleicht inzwischen geändert, und wir würden das überschreiben.
    // Die Datenbank lehnt dann ab (JX001).
    const { error } = await dbAktion('aendern', { id: geaenderterEintrag.id, werte: werte });
    if (error) melden(fehlerText(error));
    return !error;
  }

  // Neuer Eintrag:
  // Sperre bestätigen. Lag das Handy lange herum, könnte sie abgelaufen sein.
  const bekommen = await sperreHolen();
  if (!bekommen) return false;

  const { error } = await dbAktion('erfassen', { werte: werte });
  if (!error) return true;

  let text = fehlerText(error);
  if (error.message.includes('fetch')) {
    // Die Verbindung kann auch NACH dem Speichern abgebrochen sein.
    text += ' Der Eintrag könnte trotzdem gespeichert sein: Bitte zuerst in der Liste nachsehen.';
  }
  melden(text);
  return false;
}

formular.addEventListener('submit', async (ereignis) => {
  ereignis.preventDefault();

  if (!eingabenPruefen()) return;

  speichernKnopf.disabled = true;   // sonst gäbe ein doppelter Tipp zwei gleiche Einträge
  titel.disabled = true;            // während des Speicherns das Blatt nicht wechseln
  menueZeigen(false);
  const gespeichert = await eintragSpeichern();
  speichernKnopf.disabled = false;
  titel.disabled = false;

  if (!gespeichert) {
    // Das Formular bleibt offen und ausgefüllt. Wir scrollen zur Meldung.
    window.scrollTo(0, 0);
    return;
  }

  formularZeigen(false);
  const geladen = await laden();   // neu laden, damit der Eintrag am richtigen Ort steht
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
// 10. WISCHEN
// Nach rechts = ändern (Stift), nach links = löschen (Mülleimer).
//
// Ein Wisch besteht aus drei Ereignissen:
//   pointerdown   Finger (oder Maustaste) geht runter
//   pointermove   er bewegt sich, das kommt viele Male
//   pointerup     er wird losgelassen
// "pointer" steht für Finger, Maus oder Stift. Darum geht es auch am PC mit der Maus.
// ------------------------------------------------------------------

const SCHWELLE = 90;   // so viele Pixel muss man wischen, damit etwas passiert

// Der farbige Balken, einmal aus der Vorlage erzeugt.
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
    wisch.li.prepend(balken);                       // Balken hinter diesen Eintrag legen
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

  // dataset.id ist Text, einer.id eine Zahl. Number macht sie vergleichbar.
  const eintrag = blatt.eintraege.find((einer) => einer.id === Number(fertig.li.dataset.id));

  if (fertig.weg > SCHWELLE) {
    zurueckgleiten(fertig.inhalt);
    formularOeffnen(eintrag);
  } else if (fertig.weg < -SCHWELLE) {
    // Der Eintrag bleibt verschoben, bis das Fenster beantwortet ist.
    const ansicht = blatt.ansicht(eintrag);
    const angaben = [datumText(eintrag.datum), ansicht.titel ?? '-'];
    if (ansicht.endzeit !== undefined) angaben.push(dauerText(ansicht.endzeit));   // push = anhängen

    const ja = await nachfragen({
      titel: `${blatt.einzahl} löschen?`,
      text: angaben.join(' · '),
      knopf: 'Löschen',
    });
    if (ja) await eintragLoeschen(eintrag);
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

// Öffnet das Fenster mit einer Frage und wartet auf die Antwort.
// true = der rechte Knopf wurde gedrückt, false = abgebrochen.
//   titel   fette Zeile
//   text    graue Zeile darunter
//   knopf   Beschriftung des rechten Knopfs, zum Beispiel "Löschen"
// Im Innern heisst titel hier titelText, weil titel schon der Knopf oben links ist.
function nachfragen({ titel: titelText, text, knopf }) {
  const fenster = document.querySelector('#fenster');
  document.querySelector('#fenster-titel').textContent = titelText;
  document.querySelector('#fenster-text').textContent = ohneUmbruch(text);
  document.querySelector('#fenster-ja').textContent = knopf;
  fenster.returnValue = '';   // Antwort vom letzten Mal vergessen
  fenster.showModal();

  // Ein Promise ist ein Versprechen auf einen späteren Wert. await wartet darauf.
  // Eingelöst wird es, wenn das Fenster schliesst. returnValue ist der value des
  // gedrückten Knopfs. Die Zurück-Taste zählt wie Abbrechen.
  return new Promise((einloesen) => {
    fenster.addEventListener('close', () => einloesen(fenster.returnValue === 'ja'), { once: true });
  });
}

async function eintragLoeschen(eintrag) {
  const { error } = await dbAktion('loeschen', { id: eintrag.id });
  if (error) {
    melden(fehlerText(error));
    window.scrollTo(0, 0);   // zur Meldung scrollen
    return;
  }
  await laden();
}


// ------------------------------------------------------------------
// 11. LIVE
// Speichert Calc etwas, meldet Supabase das der App, und sie lädt die Liste neu.
// Dafür bleibt eine Verbindung offen (WebSocket). Das ist wie ein Telefongespräch,
// in dem auch Supabase von sich aus etwas sagen kann. Eine normale Anfrage ist
// dagegen wie ein Brief: Antwort gibt es nur, wenn die App zuerst schreibt.
// Die Tabellen sind dafür freigegeben in 05_live.sql, 07_schwimmen_lesen.sql und
// 09_kraftuebungen.sql (Ordner sql).
// ------------------------------------------------------------------

// Lädt die Liste im Hintergrund neu. Anders als laden() zeigt diese Funktion keine
// Fehler an: Klappt es gerade nicht, bleibt einfach die bisherige Liste stehen.
async function stillAktualisieren() {
  // Nicht während der Bearbeitung (dann kann Calc ohnehin nichts ändern) und nur,
  // wenn die Liste überhaupt zu sehen ist.
  if (inBearbeitung || liste.hidden) return;

  const vonBlatt = blatt;
  try {
    const eintraege = await eintraegeHolen(vonBlatt);
    // Nochmals prüfen: Während des Wartens könnte die Bearbeitung begonnen haben.
    if (inBearbeitung) return;
    eintraegeUebernehmen(vonBlatt, eintraege);
    if (vonBlatt === blatt && eintraege.length > 0) melden('');   // alte Meldung ist überholt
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

// Öffnet pro Blatt eine Leitung (channel). Danach läuft alles von selbst.
function liveStarten() {
  // Object.values macht aus BLAETTER eine Liste, damit die Schleife sie durchgehen kann.
  for (const { tabelle } of Object.values(BLAETTER)) {
    db.channel(`${tabelle}-live`)                    // Name frei gewählt
      .on(
        'postgres_changes',
        { event: '*', schema: 'public', table: tabelle },   // * = neu, geändert, gelöscht
        aktualisierungPlanen,
      )
      .subscribe((zustand) => {
        // SUBSCRIBED heisst "Verbindung steht". Das kommt auch nach einem Unterbruch.
        // Was wir dazwischen verpasst haben, holen wir hier nach.
        if (zustand === 'SUBSCRIBED') aktualisierungPlanen();
      });
  }
}

// Android trennt die Verbindung, wenn die App eine Weile im Hintergrund ist. Darum
// laden wir auch neu, sobald man sie wieder nach vorne holt.
document.addEventListener('visibilitychange', () => {
  if (document.visibilityState === 'visible') aktualisierungPlanen();
});


// ------------------------------------------------------------------
// 12. START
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
  if (data.session === null) {
    anmeldungZeigen();
    return;
  }

  // Aufräumen: Wurde die App mitten in einer Bearbeitung geschlossen, ist unsere
  // Sperre noch da und Calc wäre bis zu 2 Stunden blockiert. Darum geben wir sie
  // beim Start frei. Eine Sperre von Calc rührt die Funktion nicht an.
  // Klappt es nicht, ist das hier kein Problem, deshalb prüfen wir keinen Fehler.
  // Solange das läuft, ist der Knopf gesperrt. Sonst könnte man eine Bearbeitung
  // starten, deren Sperre gleich wieder freigegeben wird.
  bearbeitenKnopf.disabled = true;
  const geoeffnet = nachAnmeldung();   // ohne await: Das Blatt lädt schon nebenher
  await db.rpc('app_sperre_freigeben');
  bearbeitenKnopf.disabled = false;
  await geoeffnet;
}

start();
