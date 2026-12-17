# RoomFlow Family

Schwangerschafts- und Baby-Tracking für Home Assistant: Fortschritt der Schwangerschaft, Wachstum mit WHO-Perzentilen
und ein Grössenvergleich der ganzen Familie.

## Installation

### Über HACS (empfohlen)

[![In HACS öffnen](https://my.home-assistant.io/badges/hacs_repository.svg)](https://my.home-assistant.io/redirect/hacs_repository/?owner=Nero8Eye&repository=roomflow-family&category=integration)

Der Knopf öffnet das Repository direkt in HACS. Von Hand:

1. HACS → oben rechts Menü → **Benutzerdefinierte Repositories**.
2. Repository-URL `https://github.com/Nero8Eye/roomflow-family` eintragen, Kategorie **Integration**.
3. **RoomFlow Family** installieren und Home Assistant neu starten.
4. Einstellungen → Geräte & Dienste → Integration hinzufügen → **RoomFlow Family**.
5. Im Seitenmenü **RoomFlow Family** öffnen.

### Manuell

Ordner `custom_components/roomflow_family` nach `/config/custom_components/roomflow_family` kopieren, Home Assistant
neu starten und weiter wie oben ab Schritt 4.

## Erste Schritte

1. Im Reiter **Personen** (nur Administratoren) alle Familienmitglieder anlegen:
   - **Erwachsene und Kinder**: Name, Geburtsdatum, bei Kindern auch das Geschlecht (für die Perzentilen).
   - **Ungeborenes Baby**: nur Name und **Geburtstermin**. Mit der Mutter verknüpft zeigt die Schwangerschaft auch
     ihr Gewicht und ihren Bauchumfang.
   - Optional: Farbe, Home-Assistant-Benutzer (dann öffnet das Panel zuerst die eigene Person) und ob Sensoren
     erstellt werden.
2. Im Reiter **Messungen** mit «Messung erfassen» Werte eintragen: zuerst die Kategorie (z. B. Gesundheit) und was
   gemessen wird (z. B. Körpertemperatur) wählen, dann erscheinen nur diese Felder. Jede Messung hat Datum und Uhrzeit.
3. Nach der Geburt im Reiter **Schwangerschaft** auf **Baby ist geboren** klicken und Geburtsdatum und Geschlecht
   eintragen. Die Person bleibt dieselbe, Sensoren und Farbe bleiben erhalten.

Alle Benutzer, die das Panel öffnen können, dürfen Messungen erfassen und ansehen. Personen anlegen, ändern und löschen
dürfen nur Administratoren.

## Funktionen

- **Familie im Grössenvergleich**: Jede Person wird als Strichfigur im gleichen Massstab neben einer Messlatte gezeigt.
  Es gibt eigene Figuren für **Mann, Frau, Junge, Mädchen und Baby** (Frisur, Gesicht, Windel bzw. Unterwäsche, Büste).
  Die Proportionen wandeln sich mit dem Alter vom Neugeborenen (grosser Kopf, kurze Beine) zum Erwachsenen, die
  Unterschiede zwischen den Geschlechtern entstehen mit der Pubertät.
- **Detailfigur mit Messlinien**: Wer ausgewählt ist, erscheint gross mit einer beschrifteten Linie für jeden
  erfassten Wert. Die Figur **verändert sich mit den Massen**: Umfänge bestimmen die Breite von Kopf, Hals, Brust,
  Taille, Bauch, Hüfte, Oberarm, Handgelenk, Oberschenkel, Knie, Wade und Knöchel; Schulterbreite, Armlänge und
  Schrittlänge bestimmen die Längen. Fehlende Werte werden aus Grösse, Alter und Geschlecht geschätzt.
  Ein Klick auf ein Label führt genau diesen Wert nach, fehlende Werte stehen als Knöpfe darunter.
- **Messwerte**: Körpergrösse bzw. Länge, Gewicht, Kopf-, Hals-, Brust-, Unterbrust-, Taillen-, Bauch-, Hüft-, Oberarm-,
  Handgelenk-, Oberschenkel-, Knie-, Waden- und Knöchelumfang, Schulterbreite, Armlänge und Schrittlänge. Jeder Wert
  lässt sich **einzeln nachführen** (Reiter «Messungen», aufklappbare Kacheln); jede Messung wird mit Datum und Uhrzeit
  gespeichert, mehrere Messungen pro Tag (z. B. Fieber morgens, mittags, abends) bleiben getrennt.
- **Messungen erfassen**: Der Dialog fragt zuerst nach der Kategorie (Gesundheit, Körpermasse, Arme und Beine, Schuhe und
  Ringe, Kleidergrössen, Ultraschall) und danach, was gemessen wird; Blutdruck oben/unten gehören zusammen. Oben im Reiter
  stehen Schnellknöpfe mit dem, was bei der Person am häufigsten gemessen wird (sonst typische Werte fürs Alter). Wer
  weit nach unten scrollt, findet unten rechts einen schwebenden «Messung erfassen»-Knopf.
- **Verlauf**: Messungen und Tagebucheinträge (z. B. Medikamente mit Dosis) einer Person mit Uhrzeit in einer Zeitleiste,
  filterbar nach Messwert, Tagebuch-Art und Zeitraum, mit Schnellfilter «Fieber und Medikamente» und «Als Text kopieren»
  (älteste zuerst, z. B. für den Arzt). Sobald mindestens zwei Temperaturen im gefilterten Zeitraum liegen, zeigt ein
  Diagramm den Temperaturverlauf mit den Medikamentengaben (ohne Vitamine) als gestrichelte Linien. Für Zeiträume über
  60 Tage lädt das Panel die älteren Tagebucheinträge nach. «Arztbericht» öffnet den Druckdialog mit Person, Alter,
  letztem Gewicht und letzter Grösse, Diagramm und Zeitleiste (über «Als PDF speichern» auch als PDF).
- **Medikamente für alle Personen**: Medikamente, Vitamine und Impfungen lassen sich bei jeder geborenen Person erfassen
  (Reiter «Messungen»), nicht nur im Babytagebuch. Erwachsene mit nur Medikamenten bekommen keine Babytagebuch-Sensoren.
- **Hausapotheke**: Medikamente mit üblicher Dosis, Mindestabstand und Höchstzahl pro 24 Stunden speichern und beim Erfassen
  mit einem Tipp auswählen. Beim Erfassen einer Gabe lässt sich ein von Hand eingegebenes Medikament direkt speichern.
- **Dosisabstand**: Die Karte «Medikamente der letzten 24 Stunden» zeigt pro Medikament die letzte Gabe, die Anzahl in
  24 Stunden und ab wann die nächste Gabe laut eingetragenem Abstand bzw. Höchstmenge vorgesehen ist, mit «+ Gabe» für eine
  weitere Gabe. Der Dialog warnt bei zu frühen Gaben, blockiert sie aber nicht. Die Regeln trägst du selbst ein (Verordnung
  oder Packungsbeilage); die Integration gibt keine Dosierempfehlung.
- **Wie letztes Mal**: Neue Mahlzeiten, Abpump- und Aktivitätseinträge starten mit den Werten des letzten Eintrags; beim
  Stillen ist die andere Brust vorausgewählt.
- **App-Ansicht für das Handy** (`view: app`, ähnlich einer Baby-Tagebuch-App): Kopf mit Foto, Name und Alter, Glocke für
  Erinnerungen und Leiste unten mit fünf Bereichen:
  - *Start*: laufende Timer mit Uhr und Stopp, Schlafprognose mit Tagesstreifen, ein horizontal scrollbarer
    **Startbereich** mit runden Knöpfen für Links, Rechts, Fläschchen, Schlaf, Urin, Stuhl, Windel, Abpumpen, Beikost,
    Erinnerungen, Gewicht, Grösse, Kopfumfang, Spaziergang, Baden, Massage, Bauchlage, Spielen, Temperatur, Medikament,
    Impfung, Symptom, Arztbesuch und Zähne – jeweils mit «vor 2 h» seit dem letzten Eintrag. Links/Rechts, Schlaf und
    Abpumpen starten bzw. stoppen mit einem Tipp; ein Tipp auf die andere Brust wechselt die Seite. Darunter «Heute» und
    «Letzte Ereignisse» (Kacheln mit «+» und Sprung in die gefilterten Einträge) sowie «+ Eintrag» mit allen Aktionen.
  - *Einträge*: Verlauf mit Suche, Filtern, Temperaturdiagramm, Bearbeiten/Löschen und CSV-Export (Excel, Semikolon).
  - *Statistik*: Füttern (nach Art oder als Sitzungen gebündelt, Fläschchen-Milch, Stillminuten), Schlaf (Nacht und
    Nickerchen), Windeln (Urin, Stuhl, trocken) und Abpumpen über 7, 14 oder 30 Tage, als Diagramm oder Tabelle.
  - *Übersicht*: Tagesraster mit einer Zeile pro Tag über 24 Stunden, farbig nach Schlaf, links, rechts, Fläschchen,
    Beikost, Abpumpen, Windel usw., mit Nachtschattierung, Jetzt-Linie und Filtern.
  - *Profil*: Foto (wird im Browser verkleinert, auch ohne Admin-Rechte änderbar), Werte und Wachstumsrückblick,
    Zahnschema der 20 Milchzähne und Erinnerungen.
- **Weitere Eintragsarten**: Symptom (Husten, Schnupfen, Erbrechen, Durchfall, Ausschlag, Zahnen, Schmerzen, Anderes mit
  Stärke), Arztbesuch (Vorsorge, Krankheit, Impfung, Notfall), Zahn (Milchzahn nach FDI), Beikost mit Lebensmittel und
  Reaktion, Windel auch trocken, Abpumpen als Timer.
- **Erinnerungen**: pro Kind entweder «x Stunden nach dem letzten Eintrag einer Art» (z. B. Füttern alle 3 h) oder
  «täglich um hh:mm, falls noch kein Eintrag dieser Art» (z. B. Vitamin D um 09:00). Fällige Erinnerungen zeigt die
  Glocke; mit Handys in den Optionen kommt zusätzlich eine Benachrichtigung.
- **Timer für Schlaf und Stillen**: Im Tagebuch und auf der Dashboard-Karte (`view: timers` oder `diary`) gibt es grosse
  Knöpfe «Eingeschlafen»/«Aufgewacht» und «Stillen links/rechts»/«Stillen beenden» mit sekundengenau laufender Uhr. Die
  vorgeschlagene Brust (die andere als beim letzten Mal) ist hervorgehoben; beim Beenden ergibt sich die Stilldauer aus
  Start und Ende (ein vergessener Timer wird bei 4 Stunden abgeschnitten).
- **Benachrichtigung mit Timer**: Unter *Einstellungen → Geräte & Dienste → RoomFlow Family → Konfigurieren* lassen sich
  pro Timer (Schlaf, Stillen) die Handys wählen (Companion-App, `notify.mobile_app_…`), zum Beispiel beim Stillen nur das
  Handy der Mutter. Beim Start kommt eine dauerhafte Benachrichtigung mit laufender Uhr (Android) und dem Knopf
  «Stoppen»; egal wo der Timer gestoppt wird, verschwindet die Benachrichtigung wieder. Auf iPhones erscheinen Text und
  Knopf, aber keine laufende Uhr. Abpumpen nutzt dieselben Handys wie das Stillen; für Erinnerungen gibt es eine eigene
  Auswahl.
- **Wachstumsrückblick**: In Übersicht und Wachstum steht für Gewicht, Grösse und Kopfumfang die Veränderung seit der
  letzten Messung (bei Kindern unter 2 Jahren mit Gramm pro Tag) und der Trend der Perzentile (stabil, steigend,
  deutlich steigend usw.).
  Dazu kommen Verlauf und Veränderung zur letzten Messung.
- **Messanleitung mit Illustration**: Beim Nachführen eines Werts erscheint oben eine Anleitung, wie gemessen wird,
  mit einer kleinen Darstellung, wo am Körper (rote Linie bzw. markierte Zone), am Schuh oder an der Hand. Im Dialog
  «Neue Messung» öffnet das **ⓘ** neben jedem Feld die Anleitung dieses Werts.
- **Grössen**: Schuhgrösse (normal und **Stöckelschuhe** getrennt), **Ringgrösse für den Ringfinger links und rechts**
  (Umfang in mm, Schweizer Ringgrösse = Umfang − 40), BH-Grösse (dazu der Unterbrustumfang) sowie Oberteil-, Jacken-, Kleider-, Hosen-, Unterwäsche-, Socken-, Handschuh- und Mützengrösse
  und die Hosenlänge. Der Reiter **«Grössen»** zeigt in einer Tabelle, **wer welche Grösse trägt**; ein Klick auf einen
  Wert führt ihn nach. Alle Werte können für alle Personen erfasst werden, unabhängig von Geschlecht und Alter.
- **Vitalwerte**: Körpertemperatur mit **Einschätzung nach Alter und Messort** (zu tief, normal, leicht erhöht, Fieber, hohes
  Fieber). Messort: rektal, Ohr, Mund, Stirn oder unter dem Arm (dort gelten etwa 0,5 °C tiefere Grenzen); ohne Angabe gilt bei
  Kindern unter 3 Jahren rektal, sonst im Ohr. Bei Fieber eines Babys unter 3 Monaten erscheint der Hinweis, sofort ärztlichen
  Rat zu holen. Die Grenzen stehen als Tabelle in `assessment.py`. Dazu Blutdruck (oberer und unterer Wert), Herzfrequenz und
  Ruhepuls. Alle Grenzwerte sind allgemeine Richtwerte und keine Diagnose; Aktion und Sensor kennen `temperature_site`.
- **Windelgrösse** für Babys und Kleinkinder (bei den Kleidergrössen).
- **Babytagebuch** (Reiter «Tagebuch», für Kinder unter 4 Jahren): Mahlzeiten (Brust mit Seite, Flasche, Beikost mit Menge und
  Dauer), Abpumpen (Menge, Seite, Dauer), Windeln (Urin, Stuhl mit Farbe), Schlaf, Bilirubin (µmol/l oder mg/dl, ohne
  Bewertung, da der Grenzwert vom Alter in Stunden abhängt), Medikamente, Vitamine und Impfungen (mit Dosis), Aktivitäten
  (Baden, Spaziergang, Bauchlage, Spielen, Massage) und Sonstiges. Oben stehen Tagessummen, der Zeitpunkt der letzten
  Mahlzeit (mit der zuletzt benutzten Brust) und des letzten Windelwechsels, dazu eine Tabelle der letzten Tage und alle
  Einträge nach Tag. Die Dashboard-Karte kennt die Ansichten `diary` und `sleep`.
- **Schlaftracking mit Prognose** (oben im Tagebuch): Mit «Jetzt eingeschlafen» und «Jetzt aufgewacht» läuft ein Timer;
  Einträge lassen sich auch von Hand mit Start und Ende erfassen. Die Karte zeigt, ob das Kind schläft oder seit wann es
  wach ist, und prognostiziert die **nächste Schlafphase** (Nickerchen oder Nachtschlaf) mit Zeitfenster. Grundlage sind
  Richtwerte nach Alter (Wachphase, Anzahl Nickerchen, Schlaf pro Tag, `sleep.py`). Mit jeder aufgezeichneten Wachphase
  wandert die Prognose Richtung der eigenen Wachphasen des Kindes (bis zu 70 % Gewicht ab 10 Wachphasen aus den letzten
  14 Tagen, begrenzt auf den Richtwert ±25 %). Die Schlafenszeit ergibt sich aus dem üblichen Einschlafen am Abend; sind die
  Nickerchen des Tages ausgeschöpft oder rückt die Schlafenszeit nahe, ist der nächste Schlaf der Nachtschlaf. Dazu kommen
  eine Statistik der letzten 7 Tage (Nacht und Nickerchen) mit Einordnung gegen den Richtwert.
- **Perzentilen mit Verlauf** für Gewicht, Länge und Kopfumfang von Babys und Kleinkindern: WHO-Kurven (P3, P15, P50,
  P85, P97) mit den eigenen Messpunkten, bei jeder Messung die Perzentile.
- **Schwangerschaft**: Schwangerschaftswoche und Tag («23+4»), Trimester, Fortschritt in Prozent, Tage bis zum Termin
  bzw. darüber, Grössenvergleich mit einer Frucht, Gewicht und Bauchumfang der Mutter über die Wochen samt
  Gewichtszunahme.
- **Ultraschallwerte des ungeborenen Babys**: geschätztes Gewicht (g), Länge, Kopf- und Bauchumfang, biparietaler
  Durchmesser (BPD) und Oberschenkellänge (mm), Herzfrequenz und Fruchtwasser-Index, mit
  Diagramm über die Wochen und der typischen Gewichtskurve (Hadlock, 50. Perzentile, ab Woche 20) als Orientierung.
- **Sensoren** pro Person als eigenes Gerät, siehe unten.
- **Dashboard-Karte** `roomflow-family-card`.

## Entitäten

Pro Person (wenn Sensoren aktiviert sind) ein Gerät «RoomFlow Family <Name>»:

| Sensor | Inhalt |
| --- | --- |
| Alter | Alter als Text («1 Jahr, 0 Monate»), dazu Geburtsdatum sowie Alter in Tagen, Monaten und Jahren als Attribute |
| Körpergrösse, Gewicht und alle weiteren Masse (Hals, Schulter, Brust, Taille, Bauch, Hüfte, Oberarm, Handgelenk, Armlänge, Oberschenkel, Knie, Wade, Knöchel, Schrittlänge, Unterbrust, Schuh-, Stöckelschuh-, Ring-, BH-, Oberteil-, Jacken-, Kleider-, Hosen-, Unterwäsche-, Socken-, Handschuh-, Mützengrösse, Hosenlänge, Windelgrösse, Temperatur, Blutdruck, Herzfrequenz, Ruhepuls) | letzter Messwert, nur wenn vorhanden; die Temperatur mit dem Attribut `assessment` |
| Mahlzeiten, Milchmenge, nasse Windeln, Stuhlgänge und Schlaf heute, letzte Mahlzeit, letzter Windelwechsel | nur für Personen mit Tagebucheinträgen |
| Nächste Medikamentengabe möglich (Zeitstempel, Attribute `medicine`, `dose`, `last_dose`, `allowed_now`, `limit_reached`, `medicines_24h`) | für Personen mit erfassten Medikamenten mit Mindestabstand bzw. Höchstmenge |
| Stillstatus (`feeding`, `idle`, Attribute `since`, `side` bzw. `suggested_side`) | nur für Personen mit Tagebucheinträgen |
| Nächster Schlaf (Zeitstempel, Attribute `earliest`, `latest`, `type`, `basis`, `overdue`) und Schlafstatus (`sleeping`, `awake`, `unknown`, Attribute u. a. `since`, `naps_today`, `usual_bedtime`, `average_sleep_hours`, `sleep_assessment`) | nur für Personen mit Tagebucheinträgen; die Prognose wird alle 5 Minuten neu berechnet |
| Perzentile Gewicht / Körpergrösse / Kopfumfang | letzte Perzentile in %, nur für Kinder mit WHO-Daten |
| Geburtstermin, Schwangerschaftswoche, Tage bis zum Termin, Fortschritt der Schwangerschaft, Trimester, Grössenvergleich | nur für ungeborene Babys |
| Geschätztes Gewicht, Länge, Kopf- und Bauchumfang (Ultraschall) | letzter Ultraschallwert, nur für ungeborene Babys und nur wenn vorhanden |

Sensoren entstehen und verschwinden automatisch mit den Daten, zum Beispiel erscheint ein Perzentilen-Sensor nach der
ersten Messung. Die Werte aktualisieren sich bei jeder Änderung, die Schlafprognose alle 5 Minuten und alles andere nachts zum Tageswechsel.

## Aktion `roomflow_family.add_measurement`

Fügt Messwerte einer Person hinzu. Ohne `date` und `time` gilt die aktuelle Zeit. Gibt es für dasselbe Datum und
dieselbe Uhrzeit schon einen Eintrag, werden die Werte darin ergänzt. Damit lässt sich zum Beispiel eine Waage anbinden:

```yaml
automation:
  - alias: Gewicht von Luca in RoomFlow Family speichern
    triggers:
      - trigger: state
        entity_id: sensor.kinderwaage_gewicht
    conditions:
      - condition: template
        value_template: "{{ trigger.to_state.state | float(0) > 0 }}"
    actions:
      - action: roomflow_family.add_measurement
        data:
          person: Luca
          weight: "{{ trigger.to_state.state | float }}"
```

Felder: `person` (Name wie im Panel), `date` (Standard: heute), `time` (Uhrzeit, Standard: jetzt, wenn kein Datum
angegeben ist), `note` und alle Messwerte: `height`, `weight`, `head`,
`neck`, `shoulder`, `chest`, `underbust`, `waist`, `belly`, `hip`, `upper_arm`, `wrist`, `arm_length`, `thigh`, `knee`,
`calf`, `ankle`, `inseam`, `shoe`, `shoe_heels`, `ring_left`, `ring_right` (Umfang in mm), `bra`, `top`, `jacket`, `dress`,
`pants`, `pants_length`, `underwear`, `socks`, `gloves`, `hat`, `diaper_size`, `temperature`, `bp_systolic`,
`bp_diastolic`, `heart_rate`, `resting_pulse` sowie `fetal_weight` (g), `fetal_length`,
`fetal_head`, `fetal_belly`, `fetal_bpd` (mm), `fetal_femur` (mm), `fetal_heartrate` und `fetal_fluid` für ein ungeborenes Baby.

## Aktion `roomflow_family.add_diary_event`

Fügt einen Eintrag zum Babytagebuch hinzu, zum Beispiel per Automation oder Knopf:

```yaml
action: roomflow_family.add_diary_event
data:
  person: Luca
  type: feeding        # feeding, diaper, sleep, bilirubin, medication, activity, pumping oder other
  kind: breast         # feeding: breast, bottle, solid; medication: medicine, vitamin, vaccination;
                       # activity: bath, walk, tummy, play, massage
  side: left           # left, right oder both (Stillen und Abpumpen)
  duration_min: 15
```

Weitere Felder: `time` (Standard: jetzt), `end` (Schlaf), `amount_ml`, `urine`, `stool`, `stool_color` (yellow, green, brown,
black, red, pale), `value` und `unit` (umol oder mgdl) für Bilirubin, `label` (Name des Medikaments oder Text bei `other`),
`dose` und `note`.

## Aktionen `roomflow_family.start_sleep` und `roomflow_family.stop_sleep`

Starten und beenden den Schlaf-Timer eines Kindes, zum Beispiel mit einem Knopf am Bett oder einer Nachtlicht-Automation:

```yaml
action: roomflow_family.start_sleep
data:
  person: Luca         # optional: time
```

`start_sleep` tut nichts, wenn bereits ein Schlaf läuft. `stop_sleep` meldet einen Fehler, wenn keiner läuft.

## Aktionen `roomflow_family.start_feeding`, `stop_feeding`, `start_pumping` und `stop_pumping`

Starten und beenden den Stillen-Timer, zum Beispiel mit einem Zigbee-Knopf am Stillsessel:

```yaml
action: roomflow_family.start_feeding
data:
  person: Luca
  side: left           # optional; ohne Angabe die andere Brust als beim letzten Mal
```

### Erinnerung an die nächste Medikamentengabe

```yaml
automation:
  - alias: Erinnerung nächste Gabe Luca
    triggers:
      - trigger: time
        at: sensor.luca_nachste_medikamentengabe_moglich
    actions:
      - action: notify.mobile_app_handy
        data:
          title: "{{ state_attr('sensor.luca_nachste_medikamentengabe_moglich', 'medicine') }}"
          message: Laut eingetragenem Abstand ist die nächste Gabe jetzt möglich.
```

Die Entitäts-ID kann je nach Sprache und Name abweichen; sie steht in den Entitäten der Person.

## Dashboard-Karte

```yaml
type: custom:roomflow-family-card
view: app           # app | lineup | person | pregnancy | diary | sleep | history | timers
person: Luca        # ohne Angabe die erste passende Person
title: Familie
days: "7"           # nur history: Zeitraum in Tagen (1, 7, 30, 365, 0 = alles)
filter: fever       # nur history: all oder fever (Temperatur und Medikamente)
rows: 12            # nur history: Anzahl Zeilen
```

- `lineup`: der Grössenvergleich der ganzen Familie.
- `person`: aktuelle Werte der Person mit Wachstumsdiagramm (bei Babys mit WHO-Perzentilen).
- `pregnancy`: Fortschritt und Mutter-Diagramme des ungeborenen Babys.
- `diary`: Babytagebuch mit Schlaf-Knopf (starten/stoppen), Prognose des nächsten Schlafs, Buttons für alle Eintragsarten, Tagessummen und letzten Einträgen.
- `sleep`: Schlafstatus mit Start/Stop-Knopf, Prognose des nächsten Schlafs und Statistik.
- `app`: die App-Ansicht für das Handy (siehe oben); am besten in einem eigenen Dashboard in der Ansicht «Panel
  (einzelne Karte)», damit sie den ganzen Bildschirm füllt.
- `timers`: grosse Start-/Stopp-Knöpfe für Schlaf und Stillen mit laufender Uhr und der Schlafprognose.
- `history`: Verlauf mit Filtern, Temperaturdiagramm und den Medikamenten der letzten 24 Stunden (mit «+ Gabe»);
  bearbeiten und löschen geht im Panel.

## Grenzen und Hinweise

- **Keine medizinische Beratung.** Perzentilen sind eine Orientierung, keine Diagnose. Bei Fragen helfen Kinderärztin,
  Kinderarzt oder Hebamme.
- **WHO-Perzentilen nur für 0–24 Monate** (Gewicht, Länge, Kopfumfang) und nur, wenn das Geschlecht des Kindes bekannt
  ist. Für ältere Kinder und Erwachsene gibt es Verlauf und Werte, aber keine Perzentilen. Die Daten sind die WHO Child
  Growth Standards 2006 (LMS-Methode). Schweizer Wachstumskurven (Prader) weichen davon etwas ab, und Kinderärzte
  nutzen je nach Praxis andere Kurven.
- Das Alter wird nicht für Frühgeburten korrigiert.
- **Keine Perzentilen für ungeborene Babys**: Die Ultraschallwerte werden nur mit der typischen Gewichtskurve
  verglichen (Hadlock, ab Woche 20), nicht als Perzentile bewertet; das geschätzte Gewicht ist auf etwa ±10–15 % genau.
  Die Schwangerschaft wird aus dem Geburtstermin berechnet (Beginn = Termin − 280 Tage, Naegele-Regel); der
  Grössenvergleich mit Früchten ist grob.
- Die Einschätzung der Temperatur und die Hinweise im Tagebuch ersetzen keine ärztliche Beratung.
- Die Schlafprognose ist eine Planungshilfe auf Basis allgemeiner Richtwerte, kein Muss; jedes Kind ist anders. Die Tagessumme
  «Schlaf heute» zählt Schlaf nach seinem Beginn, die Schlafstatistik rechnet die Nacht dem Abend zu, an dem sie begann.
  Die Prognose braucht mindestens drei Wachphasen aus den letzten 14 Tagen, um vom Richtwert abzuweichen.
- Die Messanleitungen sind allgemeine Hinweise; Grössentabellen der Hersteller fallen unterschiedlich aus. Die
  Umrechnungen (Schuh-, BH- und Ringgrösse) sind Faustregeln.
- Die Figuren sind schematisch (Frontalansicht) und keine massstäbliche Körperabbildung.
- Die Daten liegen lokal in Home Assistant (`.storage/roomflow_family.data`) und sind in den Backups enthalten.

## Entwicklung

```bash
pip install pytest
pytest -q                              # Berechnungen: WHO-Perzentilen, Schwangerschaft, Datenmodell, Ansichten
node --test tests/js/*.test.mjs        # Hilfsfunktionen und Texte des Panels
```
