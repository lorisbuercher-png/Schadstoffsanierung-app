// Prüffragen aus den B&B-Vorlagen AS1–AS10, Journal AS9 und dem Kleinen Handbuch Asbestsanierer.
// "strikt": Ein Nein blockiert den Schritt und erzeugt einen Mangel.
export type ChecklistenCode = "AS1" | "AS8" | "AS6" | "AS4" | "AS2" | "AS5" | "AS7" | "TC" | "PSA" | "AS10" | "AS3" | "RB" | "DOK";
export type ChecklistenVorlage = { name: string; strikt: boolean; abschnitte: { titel: string; fragen: string[] }[] };

/** Erwartete Antwort pro Frage (Schlüssel "Abschnitt.Frage"). Standard ist «Ja».
 *  "nein": «Nein» ist die gute Antwort (z. B. «Gibt es Bauteile, die nicht untersucht werden konnten?»).
 *  "frei": Ja und Nein sind beide korrekt, die Frage klärt nur etwas ab (z. B. «Braucht es Nachuntersuchungen?»). */
export const ERWARTET: Partial<Record<ChecklistenCode, Record<string, "nein" | "frei">>> = {
  AS1: {
    "0.3": "frei",  // Verputz: in welcher Schicht ist der Asbest?
    "0.4": "frei",  // Werden Plättli mit Grundputz saniert?
    "0.5": "frei",  // Braucht es Nachuntersuchungen?
    "1.4": "frei",  // Braucht es ein Gerüst?
    "1.7": "frei",  // Demontierte Teile entsorgen oder wiederverwenden?
    "1.8": "frei",  // Boden um die Zone abdecken?
    "1.9": "nein",  // Mögliche Folgeschäden?
    "1.10": "frei", // Finden andere Arbeiten statt?
    "1.15": "frei", // Notstromaggregat notwendig?
  },
  AS8: {
    "1.0": "nein",  // Räume, die nicht untersucht werden konnten?
    "1.1": "nein",  // Bauteile, die nicht untersucht werden konnten?
  },
  AS6: {
    "0.6": "frei",  // Braucht es Bewilligungen oder Meldungen?
    "1.1": "frei",  // Muss beim Aufbau bereits PSA getragen werden?
    "1.7": "frei",  // Eigene Absauganlage bei Notausgängen notwendig?
    "3.5": "frei",  // Materialschleuse mit Dusche, falls erforderlich?
  },
};

export const CHECKLISTEN: Record<ChecklistenCode, ChecklistenVorlage> = {
  "AS1": {
    "name": "Checkliste Auftrag Sanierung",
    "strikt": false,
    "abschnitte": [
      {
        "titel": "A Grundlagen",
        "fragen": [
          "Können wir die Situation sicher selber beurteilen? Sonst Experten beiziehen",
          "Ist das Sanierungsziel klar? Teilsanierung, vollständig oder vor Abbruch?",
          "Ist der Diagnosebericht vollständig?",
          "Verputz: In welcher Schicht ist der Asbest?",
          "Werden Plättli mit Grundputz saniert?",
          "Braucht es Nachuntersuchungen? Wer macht diese?",
          "Stimmen die Mengenangaben und Masse?",
          "Stimmen die vorgeschlagenen Sanierungsmethoden?",
          "Sind die Entsorgungswege klar? Braucht es eine Annahmegenehmigung?",
          "Wie viel Zeit steht für die Sanierung zur Verfügung?",
          "Wie viel Personal braucht es?",
          "Gibt es eine VeVA-Nummer für Gebäude oder Bauherr? Wer unterzeichnet?"
        ]
      },
      {
        "titel": "B Schnittstellen",
        "fragen": [
          "Welche Stromversorgung wird benötigt? Wer stellt sie sicher?",
          "Wer schaltet den Sanierungsbereich sicher spannungsfrei?",
          "Brandmeldeanlage / Sprinkler: geschützt oder abgestellt?",
          "Frischwasser und Ablauf für Abwasser vorhanden?",
          "Braucht es ein Gerüst? Wer stellt und kontrolliert es?",
          "Platz für Mulde vorhanden und gesichert?",
          "Wer demontiert Installationen vor der Sanierung?",
          "Demontierte Teile entsorgen oder wiederverwenden?",
          "Boden um die Zone abdecken?",
          "Mögliche Folgeschäden, die repariert werden müssen?",
          "Finden während der Sanierung andere Arbeiten statt?",
          "Luftmessung über Grenzwert: Wer bezahlt die Nachmessung?",
          "Wer macht visuelle Kontrollen und Raumluftmessungen?",
          "Werden alle Zonen freigemessen?",
          "Wie schnell ist die Fachbauleitung vor Ort, wann Messung ankündigen?",
          "Ist ein Notstromaggregat notwendig?",
          "Tragfähigkeit Boden / Verkehrswege geprüft?",
          "Sichere Rettungswege und Notausgänge vorhanden?",
          "WC auf der Baustelle vorhanden?",
          "Weitere Schnittstellen / Besonderheiten geklärt?"
        ]
      }
    ]
  },
  "AS8": {
    "name": "Plausibilität Gutachten",
    "strikt": false,
    "abschnitte": [
      {
        "titel": "A Projekt-Perimeter",
        "fragen": [
          "Wurde der ganze Umbaubereich auch untersucht?"
        ]
      },
      {
        "titel": "B Vorbehalte",
        "fragen": [
          "Gibt es Räume, die nicht untersucht werden konnten?",
          "Gibt es Bauteile, die nicht untersucht werden konnten?",
          "Bei widersprüchlichen Laborresultaten: Schlussfolgerung und Vorgehen klar?"
        ]
      },
      {
        "titel": "C Vollständigkeit",
        "fragen": [
          "Wurden alle Verputztypen beprobt?",
          "Bei asbesthaltigem Verputz: Ist die betroffene Schicht abgeklärt?",
          "Wurden alle Fliesenkleber und Bodenbeläge beprobt?",
          "Bei grossen Verputzflächen mehr als eine Probe?"
        ]
      },
      {
        "titel": "D Weiteres",
        "fragen": [
          "Ist der Bericht nicht älter als ca. 3 Jahre?",
          "Ist die Untersuchungstiefe ausreichend?"
        ]
      }
    ]
  },
  "AS6": {
    "name": "Checkliste Sanierungsplan",
    "strikt": false,
    "abschnitte": [
      {
        "titel": "A Ausgangslage und Schnittstellen",
        "fragen": [
          "Ist das Sanierungsziel klar?",
          "Sind die Rahmenbedingungen klar?",
          "Gutachten vollständig, plausibel und deckungsgleich mit dem Umbauperimeter?",
          "Schnittstellen klar, mit Namen und Telefonnummern?",
          "Alle Personen in der Zone aufgeführt, inkl. Temporäre?",
          "Klar, wer visuelle Kontrollen und Messungen macht?",
          "Braucht es Bewilligungen oder Meldungen an Behörden, Suva, Kanton?"
        ]
      },
      {
        "titel": "B Arbeitssicherheit",
        "fragen": [
          "Richtige PSA für die Schadstoffe klar und begründet?",
          "Muss beim Aufbau der Zone bereits PSA getragen werden?",
          "Andere Gefahren abgeklärt (Lärm, Absturz …)?",
          "Massnahmen nach STOP-Prinzip klar?",
          "Alarm in allen Teilzonen hör- oder sichtbar?",
          "Kommunikation mit Personen in der Zone gewährleistet?",
          "Notfälle und Rettungswege innen und aussen klar?",
          "Eigene Absauganlage bei Notausgängen notwendig?",
          "Personen für die Gefahren geschult?"
        ]
      },
      {
        "titel": "C Ablauf",
        "fragen": [
          "Ablauf der Sanierung schlüssig?",
          "Klar, was bauseits vorher gemacht wird und wer zuständig ist?",
          "Arbeitsmethode klar beschrieben?",
          "Massnahmen zur Faserminimierung beschrieben und begründet?",
          "Gerüst und Geräte für Asbestarbeiten geeignet?"
        ]
      },
      {
        "titel": "D Zone und Luftwechsel",
        "fragen": [
          "Erschliessung und Verkehrswege aller Teilzonen klar und sicher?",
          "Position Schleusen, Klappen, UHG und Durchflussmengen angegeben?",
          "Alle Teilzonen ausreichend durchlüftet?",
          "UHG sicher installier- und bedienbar?",
          "Leistung UHG und elektrische Leistung ausreichend?",
          "Materialschleuse mit Dusche, falls erforderlich?"
        ]
      },
      {
        "titel": "E Sauger",
        "fragen": [
          "Position der Sauger klar?",
          "Sauger für Quellabsaugung geeignet?",
          "Genügend Leistung für Schleifmaschine oder Fräse?",
          "Abluft des Weiss-Saugers ins Freie ableitbar?"
        ]
      },
      {
        "titel": "F Abfälle",
        "fragen": [
          "Geschätzte Abfallmenge angegeben?",
          "Dekontamination von Abfällen und Arbeitsmitteln gewährleistet?",
          "Abfalllogistik und Mulde ohne Zwischenlager geplant?",
          "Klar, wer die Abfälle transportiert?",
          "Klar, welche Abfälle wo entsorgt werden?"
        ]
      }
    ]
  },
  "AS4": {
    "name": "Checkliste PSA",
    "strikt": true,
    "abschnitte": [
      {
        "titel": "A PSA für Asbest",
        "fragen": [
          "Richtige Atemschutzmaske vorhanden, in gutem Zustand und sauber?",
          "Mitarbeiter sauber rasiert?",
          "Maske sitzt korrekt?",
          "Maske ist dicht?",
          "Druckluftgerät und Luftfilter funktionieren?",
          "Kein CO₂, CO, Dampf oder Staub wird angesaugt?",
          "Korrekter Schutzanzug Kat. 3, Typ 5/6?",
          "Schutzanzug sauber abgeklebt?"
        ]
      },
      {
        "titel": "B Weitere PSA",
        "fragen": [
          "Sicherheitsschuhe S3 vorhanden?",
          "Schutzbrille vorhanden und geeignet?",
          "Helm vorhanden und geeignet?",
          "Handschuhe vorhanden und geeignet?",
          "Gehörschutz vorhanden und geeignet?",
          "Absturzsicherung vorhanden, falls notwendig?"
        ]
      },
      {
        "titel": "C Weitere Gefahren",
        "fragen": [
          "Gerüst gesichert?",
          "Einsturzgefahr beurteilt?",
          "Stolpergefahr beurteilt und reduziert?",
          "Gefahren durch Strom beurteilt?",
          "Gefahren durch Hitze beurteilt?",
          "Baustellen-Zugang sicher?",
          "Beleuchtung ausreichend?"
        ]
      }
    ]
  },
  "AS2": {
    "name": "Checkliste Grünes Licht",
    "strikt": true,
    "abschnitte": [
      {
        "titel": "A Mitarbeiter",
        "fragen": [
          "Weisungsbefugter Asbest-Spezialist permanent vor Ort",
          "Mitarbeiter über Arbeit mit Asbest instruiert",
          "Mitarbeiter über allgemeine Arbeitssicherheit instruiert",
          "Nötige Schutzausrüstung dabei und korrekt benützt",
          "Asbestsanierung der Suva gemeldet",
          "Sauberer Arbeitsplan inkl. Mitarbeiterliste"
        ]
      },
      {
        "titel": "B Arbeitssicherheit",
        "fragen": [
          "Staubarme Verfahren werden angewendet",
          "Richtige Atemschutzmasken werden getragen",
          "Alle in der Zone tragen Schutzanzug",
          "Notfallnummern gut sichtbar aufgehängt",
          "Alle kennen das Verhalten bei Notfällen",
          "1.-Hilfe-Koffer, Notfall-Set und Feuerlöscher neben der Schleuse",
          "Asbestwarnschilder gut sichtbar"
        ]
      },
      {
        "titel": "C Zone und Durchlüftung",
        "fragen": [
          "Zone entspricht dem Sanierungsplan",
          "Abdichtung komplett und robust",
          "Nicht dekontaminierbare Flächen abgedeckt",
          "Kommunikation / Sichtkontakt in die Zone gewährleistet",
          "Durchlüftung aller Teilzonen, keine toten Zonen",
          "Luftaustausch der Schleuse ausreichend"
        ]
      },
      {
        "titel": "D Dekontamination",
        "fragen": [
          "Zugänge zum Arbeitsbereich abgesperrt und gesichert",
          "Mitarbeiter dekontaminieren sich korrekt",
          "Dusche funktioniert, warmes Wasser vorhanden",
          "Abfälle sauber verpackt und dekontaminiert",
          "Geräte werden dekontaminiert"
        ]
      },
      {
        "titel": "E UHG und Sauger",
        "fragen": [
          "Unterdruck mind. 20 Pa inkl. Aufzeichnung, Reserve ausreichend",
          "Abluft von UHG und Sauger nach aussen geführt",
          "Filterbelastung der UHG nicht zu hoch",
          "UHG und Sauger mit Kennzeichnung nächste Revision",
          "Akustischer / visueller Alarm funktioniert und ist in der Zone wahrnehmbar",
          "Telealarm funktioniert"
        ]
      },
      {
        "titel": "F Verschiedenes",
        "fragen": [
          "Stromversorgung ausreichend und mit FI-Schalter",
          "Zu demontierende elektrische Bauteile nachweislich stromfrei",
          "Abwasser wird gefiltert",
          "Abfälle werden laufend abgepackt und entfernt",
          "Abfälle werden sicher gelagert",
          "Schleusenjournal und tägliche Checkliste werden verwendet"
        ]
      }
    ]
  },
  "AS5": {
    "name": "Instruktion Mitarbeiter (AS5)",
    "strikt": true,
    "abschnitte": [
      {
        "titel": "A Warum Asbest gefährlich ist",
        "fragen": [
          "Asbest besteht aus extrem feinen, unsichtbaren Fasern",
          "Fasern gelangen bis in die Lunge / Alveolen",
          "Der Körper kann die Fasern nicht entfernen, es kann Krebs entstehen"
        ]
      },
      {
        "titel": "B Atemschutzmaske",
        "fragen": [
          "Maske für den roten Bereich gezeigt",
          "Anziehen und Kontrolle praktisch geübt",
          "Hygiene: Maske nach dem Einsatz reinigen",
          "Rasur: sauber rasiert für dichten Sitz",
          "Keine Maske bietet 100 % Schutz",
          "Maske in der Zone nie ausziehen"
        ]
      },
      {
        "titel": "C PSA und Zutritt",
        "fragen": [
          "Schutzanzug gemeinsam angezogen und abgeklebt",
          "Weitere PSA erklärt: Schuhe, Brille, Helm, Handschuhe, Gehörschutz",
          "Nur instruierte Personen dürfen in den Arbeitsbereich"
        ]
      },
      {
        "titel": "D Ausschleusen",
        "fragen": [
          "Schleusenkammern praktisch gezeigt",
          "Zuerst mit Maske duschen, dann Maske ab und Gesicht waschen",
          "Vor Eintritt in die Zone Toilette benutzen"
        ]
      },
      {
        "titel": "E Notfälle",
        "fragen": [
          "Übelkeit / Atembeschwerden: Zone sofort verlassen",
          "Unfall: Person evakuieren, Atmung sicherstellen",
          "Feuerlöscher, Erste Hilfe und Notfallnummern gezeigt",
          "Alarm: Arbeit einstellen, zur Schleuse kommen",
          "Im Notfall darf der Aussenbereich kontaminiert werden"
        ]
      },
      {
        "titel": "F Diese Baustelle",
        "fragen": [
          "Asbesthaltige Materialien dieser Baustelle gezeigt",
          "Spezifische Arbeitsweisen erklärt",
          "Andere Gefahren und Arbeitssicherheit erklärt",
          "Dekontamination und Transport der Abfälle erklärt",
          "Bedienung UHG und Geräte erklärt",
          "Vorgehen Schlussreinigung erklärt"
        ]
      },
      {
        "titel": "G Verständnis",
        "fragen": [
          "Mitarbeiter kann Theorie wiederholen und Praxis selbstständig ausführen"
        ]
      }
    ]
  },
  "AS7": {
    "name": "Erstinstruktion neue Mitarbeiter (AS7)",
    "strikt": true,
    "abschnitte": [
      {
        "titel": "A Organisation",
        "fragen": [
          "Durch Vorarbeiter oder KOPAS durchgeführt",
          "Auf Baustelle oder an aufgebauter Zone",
          "Mindestens 30–60 Minuten Zeit",
          "PSA und Schulungsunterlagen vorhanden"
        ]
      },
      {
        "titel": "B Grundsätze",
        "fragen": [
          "Inhalte praktisch geübt",
          "In einer Sprache, die der Mitarbeiter versteht",
          "Mitarbeiter wird danach zuerst begleitet"
        ]
      },
      {
        "titel": "D Theorie",
        "fragen": [
          "Feine, unsichtbare Fasern erklärt",
          "Fasern gelangen in die Lunge",
          "Gesundheitsrisiken und Krebs erklärt",
          "Erkrankung oft erst Jahre später"
        ]
      },
      {
        "titel": "E Schutzausrüstung",
        "fragen": [
          "Vollmaske mit Druckluft angezogen",
          "Dichtsitz geübt",
          "Schutzanzug korrekt angezogen und abgeklebt",
          "PSA wird selbstständig korrekt angelegt"
        ]
      },
      {
        "titel": "F/G Zone und Ausschleusen",
        "fragen": [
          "Aufbau der Zone und UHG erklärt",
          "Personen- und Materialschleuse benutzt",
          "Verbotene Handlungen erklärt",
          "Ausschleusen Schritt für Schritt geübt",
          "Duschen mit Maske erklärt",
          "Dekontamination Werkzeuge und Abfälle erklärt"
        ]
      },
      {
        "titel": "H/I Notfälle und Abschluss",
        "fragen": [
          "Atemprobleme, Unfall, Alarm erklärt",
          "Notausgänge, Feuerlöscher, Erste Hilfe gezeigt",
          "Kann Gefahren von Asbest erklären",
          "Kann korrekt ein- und ausschleusen",
          "Bereit, zuerst unter Begleitung zu arbeiten"
        ]
      }
    ]
  },
  "TC": {
    "name": "Tägliche Checkliste (Journal AS9)",
    "strikt": true,
    "abschnitte": [
      {
        "titel": "Sanierungszone heute",
        "fragen": [
          "Ausgebildeter Spezialist ist permanent vor Ort",
          "Mitarbeiter sind instruiert",
          "In der Zone tragen alle permanent P3-Maske mit Druckluft",
          "Alle tragen die richtige weitere Schutzausrüstung",
          "Zone entspricht Sanierungsplan",
          "Zone ist dicht",
          "Unterdruck-Messgerät löst bei 20 Pa Alarm aus",
          "Min. 8-facher Luftwechsel in allen Bereichen",
          "Abluft UHG nach aussen",
          "Abluft Staubsauger nach aussen oder in Zone",
          "Dusche funktioniert (warmes Wasser)",
          "Abfälle sauber verpackt und sicher gelagert",
          "Akustischer / visueller Alarm funktioniert"
        ]
      }
    ]
  },
  "PSA": {
    "name": "PSA-Selbstcheck",
    "strikt": true,
    "abschnitte": [
      {
        "titel": "Vor dem Eintritt",
        "fragen": [
          "Ich fühle mich gesund genug, um mit Maske zu arbeiten",
          "Ich bin sauber rasiert",
          "Vollmaske, P3-Filter und Druckluft geprüft",
          "Maske ist dicht (Dichtsitz geprüft)",
          "Schutzanzug Kat. 3 Typ 5/6 an Kopf, Händen und Füssen abgeklebt",
          "Ich weiss, was bei einem Notfall in der Zone zu tun ist",
          "Ich weiss, welche Materialien hier Asbest enthalten"
        ]
      }
    ]
  },
  "AS10": {
    "name": "Visuelle Kontrolle durch Sanierer (AS10)",
    "strikt": true,
    "abschnitte": [
      {
        "titel": "G Schlusskontrolle",
        "fragen": [
          "Unterdrucksystem in Betrieb, mind. 20 Pa",
          "Vorfilter der UHG getauscht oder abgedeckt",
          "Ausleuchtung ausreichend",
          "Zone leergeräumt und trocken",
          "Keine sichtbaren Asbestreste, alle Flächen aus der Nähe kontrolliert",
          "Verbleibende Asbestmaterialien dokumentiert, Bauherr schriftlich informiert",
          "Schleusen leer, sauber und trocken",
          "Auch auf, hinter und unter Einrichtungen keine Staubspuren",
          "Gerüstgelenke, Trittflächen, Treppen staubfrei",
          "Kein poröses Material (Kork, Mineralwolle) verblieben",
          "Gereinigte Werkzeuge kontrolliert"
        ]
      }
    ]
  },
  "AS3": {
    "name": "Kontrolle durch Fachbauleitung (AS3)",
    "strikt": true,
    "abschnitte": [
      {
        "titel": "H Fachbauleitung",
        "fragen": [
          "Alle Punkte der Sanierer-Kontrolle bearbeitet",
          "Visuelle Kontrolle vor der Raumluftmessung in Ordnung",
          "Nutzungssimulation durchgeführt (Methode in Bemerkung)",
          "Resultat Zonenfreimessung liegt vor",
          "Bericht visuelle Kontrolle und Messung an Sanierer übermittelt"
        ]
      }
    ]
  },
  "RB": {
    "name": "Rückbau der Zone",
    "strikt": true,
    "abschnitte": [
      {
        "titel": "I Abschluss nach Rückbau",
        "fragen": [
          "Abschottungen korrekt und vollständig abgebaut",
          "Andockflächen rückstandsfrei gereinigt",
          "UHG, Lutten, Filter, Schleusen abtransportiert",
          "Flächen ausserhalb der Zone sauber",
          "Mulden und Bauplatzinstallation geräumt"
        ]
      }
    ]
  },
  "DOK": {
    "name": "Dokumentation und Übergabe",
    "strikt": true,
    "abschnitte": [
      {
        "titel": "J Sanierer",
        "fragen": [
          "Journal, Unterdruckmessungen und Schleusenjournal archiviert",
          "Entsorgungsbelege vollständig archiviert",
          "Belege der Messungen und Kontrollen archiviert",
          "Dokumentation und Schlussbericht dem Auftraggeber übergeben"
        ]
      },
      {
        "titel": "K Fachbauleitung",
        "fragen": [
          "Checklisten, Laborresultate und Fotos abgelegt",
          "Entsorgungsbelege kontrolliert",
          "Verbleibende Schadstoffe dokumentiert",
          "Schlussbericht an Bauherrschaft übergeben"
        ]
      }
    ]
  }
};
