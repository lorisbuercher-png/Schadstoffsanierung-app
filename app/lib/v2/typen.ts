import type { ChecklistenCode } from "./checklisten";

export type Antwort = "ja" | "nein" | "na";

/** Verweis auf eine Datei (Foto, PDF, Unterschrift). Die Datei liegt im Gerät (IndexedDB) und in der Cloud-Ablage. */
export type DateiRef = { id: string; name: string; typ: string; groesse: number; pfad: string };

export type Unterschrift = { name: string; zeit: number; bild?: DateiRef };

export type Checkliste = {
  a: Record<string, Antwort>;
  bem?: Record<string, string>;
  fotos?: Record<string, DateiRef[]>;
  unterschrift?: Unterschrift;
  /** Fragen, für die bereits ein Mangel erzeugt wurde */
  mk?: Record<string, true>;
};

export type Mangel = {
  text: string;
  quelle: string;
  kritisch: boolean;
  offen: boolean;
  erfasst: { name: string; zeit: number };
  fotos?: DateiRef[];
  behoben?: { name: string; zeit: number; bemerkung?: string };
};

export type Messung = { zeit: number; pa: number; name: string; pause?: boolean };
export type Zutritt = {
  mitarbeiter: string; typ: "ein" | "aus"; zeit: number; name: string;
  /** Besuch (Fachbauleitung, Suva, Bauherr …): Name statt Mitarbeiter-ID */
  gast?: { name: string; firma?: string };
  /** z. B. «Alarm / Evakuierung» oder «Feierabend» bei «Alle ausschleusen» */
  grund?: string;
};

export type Arbeitstag = {
  tagescheck?: Checkliste;
  messungen?: Record<string, Messung>;
  journal?: string;
  fotos?: DateiRef[];
  abschluss?: Unterschrift;
};

export type Instruktion = { checkliste?: Checkliste; mitarbeiterUnterschrift?: Unterschrift };

export type Baustelle = {
  id: string;
  nr: string;
  name: string;
  adresse: string;
  ort: string;
  start: string;
  ende?: string;
  art: string;
  bauherr?: string;
  fachbauleitung?: string;
  vorarbeiterTel?: string;
  angelegt: number;
  /** Kopfdaten und Team pflegt nur die Projektleitung */
  team: Record<string, true>;
  geraete: Record<string, true>;
  schritte: Record<string, SchrittDaten>;
  checklisten: Partial<Record<ChecklistenCode, Checkliste>>;
  instruktionen: Record<string, Instruktion>;
  tage: Record<string, Arbeitstag>;
  psa: Record<string, Record<string, Checkliste>>;
  zutritte: Record<string, Zutritt>;
  maengel: Record<string, Mangel>;
  belege: Record<string, { nr: string; kg: number; art: string; datum: string; datei?: DateiRef }>;
  /** Protokoll aller Eingaben (zusätzlich speichert die Datenbank jede Version unveränderbar) */
  verlauf: Record<string, { zeit: number; name: string; text: string }>;
  /** Schnittstellen: Bauherrschaft, Fachbauleitung, Elektriker usw. (Projektakte) */
  kontakte?: Record<string, Kontakt>;
  /** Notfallkonzept dieser Baustelle (Feldname → Text) */
  notfallkonzept?: Record<string, string>;
  /** Manuelle Bestätigungen im Suva-Audit */
  suvaAudit?: Record<string, AuditEintrag>;
};

export type Kontakt = { rolle: string; firma?: string; name?: string; telefon?: string; email?: string; notiz?: string };

export type SchrittDaten = {
  erledigt?: Unterschrift;
  dateien?: DateiRef[];
  werte?: Record<string, unknown>;
};

export type Mitarbeiter = {
  id: string;
  name: string;
  rolle: "Vorarbeiter" | "Sanierer" | "Hilfskraft";
  neu: boolean;
  aktiv: boolean;
  telefon?: string;
  sprache?: string;
  /** Asbest-Ausbildung gültig bis (JJJJ-MM-TT) */
  ausbildungBis?: string;
  /** Für die arbeitsmedizinische Vorsorge der Suva gemeldet */
  vorsorge?: boolean;
};

export type Geraet = { id: string; name: string; typ: "UHG" | "Sauger" | "Messgerät" | "Anderes"; nr: string; revisionBis?: string; leistung?: number };

export type Firma = { name: string; suvaAnerkennung?: string; anerkennungBis?: string; /** Buchstaben vor der Baustellennummer, z. B. «BB» */ nrKuerzel?: string };
export type Stammdaten = { firma?: Firma; mitarbeiter: Record<string, Mitarbeiter>; geraete: Record<string, Geraet> };
export type AuditEintrag = { status: "erfuellt" | "nicht" | "na"; notiz?: string; unterschrift: Unterschrift };

export type Rolle = "admin" | "vorarbeiter";
export type Benutzer = { id: string; name: string; rolle: Rolle };
