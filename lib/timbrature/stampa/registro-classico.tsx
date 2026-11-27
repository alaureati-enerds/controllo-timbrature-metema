import { Page, StyleSheet, Text, View } from "@react-pdf/renderer"
import { format } from "date-fns"
import { it } from "date-fns/locale"

import type { DatiStampa } from "@/lib/timbrature/stampa/dati"

// Template «Registro presenze»: riproduce il modulo cartaceo storico —  una
// riga per ogni giorno del mese, orari da marcatempo affiancati a quelli
// arrotondati, ordinario e straordinario (lavoro/viaggio) a destra, totali del
// mese in fondo. Data e giorno sono un'unica colonna breve («01 Lun»), come
// nella pagina a schermo: mese e anno sono già nell'intestazione del
// documento. Il pernotto (dal rapportino) è la colonna «Trasferta» subito
// prima della prima entrata, con una X quando presente.
//
// Questo componente rende la SOLA `<Page>` di un dipendente: il wrapper
// `<Document>` è in ./documenti.tsx, così la stessa pagina si usa sia nella
// stampa singola sia in quella cumulativa (più pagine in un unico documento).
//
// NB: componenti di @react-pdf/renderer, NON di React DOM. Questo file è
// server-only: non importarlo mai da un client component (vedi ./catalog.ts,
// che è la parte importabile dal client).

const MESI = [
  "Gennaio",
  "Febbraio",
  "Marzo",
  "Aprile",
  "Maggio",
  "Giugno",
  "Luglio",
  "Agosto",
  "Settembre",
  "Ottobre",
  "Novembre",
  "Dicembre",
]

function oreHHMM(minuti: number): string {
  if (minuti === 0) return "—"
  const h = Math.floor(minuti / 60)
  const m = minuti % 60
  return `${String(h).padStart(2, "0")}:${String(m).padStart(2, "0")}`
}

function formattaTotale(minuti: number): string {
  if (minuti === 0) return "—"
  const h = Math.floor(minuti / 60)
  const m = minuti % 60
  return `${h}h ${m}m`
}

function ora(valore: string | null): string {
  return valore ? valore.slice(0, 5) : "—"
}

// «01 Lun»: data breve come nella pagina a schermo (mese/anno sono già in
// intestazione, non serve ripeterli su ogni riga).
function dataBreve(data: Date): string {
  const giorno = format(data, "EEE", { locale: it }).replace(/^./, (c) =>
    c.toUpperCase()
  )
  return `${format(data, "dd")} ${giorno}`
}

const NERO = "#1a1a1a"
const GRIGIO = "#6b7280"
const ROSSO = "#c0392b" // sabato e domenica
const CORRETTO = "#2f7f93" // orari arrotondati
const BORDO = "#d4d4d8"

const styles = StyleSheet.create({
  page: {
    paddingTop: 28,
    paddingBottom: 40,
    paddingHorizontal: 28,
    fontFamily: "Helvetica",
    fontSize: 7.5,
    color: NERO,
  },
  titolo: { fontFamily: "Helvetica-Bold", fontSize: 12 },
  nome: {
    fontFamily: "Helvetica-Bold",
    fontSize: 13,
    textAlign: "center",
    marginTop: 6,
    marginBottom: 2,
  },
  periodo: {
    textAlign: "center",
    fontSize: 8,
    color: GRIGIO,
    marginBottom: 10,
  },

  // Intestazione a due piani: gruppi di colonne + colonne vere.
  gruppi: { flexDirection: "row", alignItems: "flex-end" },
  gruppo: { textAlign: "center", fontSize: 7.5, color: GRIGIO },
  colonne: {
    flexDirection: "row",
    borderBottomWidth: 0.75,
    borderBottomColor: NERO,
    paddingBottom: 2,
    marginTop: 2,
  },
  intestazione: { fontSize: 7, color: GRIGIO, textAlign: "center" },
  // «Lav. straord.» è la più lunga delle tre etichette di totale: un punto
  // in meno di corpo evita che vada a capo, mentre le altre due restano
  // leggibili alla pari (stessa dimensione, per coerenza fra loro). Per lo
  // stesso motivo qui le etichette sono abbreviate: nei 7% di colonna le forme
  // per esteso della pagina («Lav. Ordinario») non ci stanno su una riga.
  intestazioneTot: { fontSize: 6, color: GRIGIO, textAlign: "center" },

  riga: {
    flexDirection: "row",
    alignItems: "center",
    minHeight: 13.5,
    borderBottomWidth: 0.25,
    borderBottomColor: BORDO,
  },
  // Sabato lavorato: riga in grassetto su fondo grigio chiaro per farla
  // risaltare. Grigio neutro e non tinta: resta visibile anche in B/N.
  rigaEvidenziata: { fontFamily: "Helvetica-Bold", backgroundColor: "#ececec" },
  cella: { textAlign: "center" },

  // Larghezze: sommano a 100%. wData è stretta (basta «01 Lun»): lo spazio
  // liberato rispetto alla vecchia colonna data+giorno separata diventa
  // margine fra i blocchi (wSpacer), non altra larghezza sprecata.
  wData: { width: "9%", paddingLeft: 2 },
  wTR: { width: "6%" },
  wOra: { width: "7%" },
  wTot: { width: "7%" },
  wSpacer: { width: "4%" },

  // Banda del giustificativo di assenza: occupa ESATTAMENTE la fascia degli
  // orari — 28 (marcatempo) + 4 (spacer) + 28 (arrotondata) + 4 (spacer) = 64%
  // — così la riga continua a sommare a 100 (9 + 6 + 64 + 21) e le colonne dei
  // totali restano allineate a quelle delle altre righe.
  wBanda: { width: "64%" },
  banda: {
    fontFamily: "Helvetica-Oblique",
    color: GRIGIO,
    textAlign: "center",
    letterSpacing: 0.5,
    // Padding, mai margin: yoga calcola le percentuali in border-box, quindi un
    // margine si sommerebbe al 64% e sfonderebbe la riga (stessa ragione per
    // cui `boxTot` mette il margine sul Text interno).
    paddingVertical: 1,
    borderTopWidth: 0.25,
    borderBottomWidth: 0.25,
    borderColor: BORDO,
  },

  // Ordinario/straordinario: cella riquadrata come sul modulo storico.
  boxTot: {
    marginHorizontal: 1.5,
    paddingVertical: 1.5,
    borderWidth: 0.25,
    borderColor: BORDO,
    backgroundColor: "#faf9f7",
    textAlign: "center",
  },

  totali: {
    flexDirection: "column",
    gap: 4,
    marginTop: 14,
    paddingTop: 8,
    borderTopWidth: 0.75,
    borderTopColor: NERO,
  },
  totale: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    minWidth: 180,
  },
  totaleValore: {
    fontFamily: "Helvetica-Bold",
    fontSize: 9,
    minWidth: 64,
    paddingVertical: 3,
    paddingHorizontal: 8,
    borderWidth: 0.5,
    borderColor: NERO,
    textAlign: "right",
  },

  pie: {
    position: "absolute",
    bottom: 20,
    left: 28,
    right: 28,
    flexDirection: "row",
    justifyContent: "space-between",
    fontSize: 7,
    color: GRIGIO,
  },
})

function Riga({ r }: { r: DatiStampa["righe"][number] }) {
  const data = new Date(r.giorno + "T12:00:00")
  const colore = r.weekend ? { color: ROSSO } : undefined

  return (
    // Il grassetto sulla View si eredita su tutti i Text della riga.
    <View
      style={[styles.riga, r.sabatoLavorato ? styles.rigaEvidenziata : {}]}
      wrap={false}
    >
      <Text style={[styles.wData, colore ?? {}]}>{dataBreve(data)}</Text>
      <Text style={[styles.cella, styles.wTR]}>
        {r.pernottamento ? "X" : ""}
      </Text>

      {/* Giornata giustificata: al posto degli otto orari (che sarebbero tutti
          «—», perché il motore azzera la giornata) va il motivo dell'assenza. */}
      {r.giustificativo ? (
        <View style={styles.wBanda}>
          <Text style={styles.banda}>
            {r.giustificativo.descrizione.toUpperCase()}
          </Text>
        </View>
      ) : (
        <>
          {[r.entrata1, r.uscita1, r.entrata2, r.uscita2].map((v, i) => (
            <Text
              key={`reale-${i}`}
              style={[styles.cella, styles.wOra, { color: NERO }]}
            >
              {ora(v)}
            </Text>
          ))}

          <Text style={styles.wSpacer} />

          {[r.ce1, r.cu1, r.ce2, r.cu2].map((v, i) => (
            <Text
              key={`corretto-${i}`}
              style={[styles.cella, styles.wOra, { color: CORRETTO }]}
            >
              {ora(v)}
            </Text>
          ))}

          <Text style={styles.wSpacer} />
        </>
      )}

      <View style={styles.wTot}>
        <Text style={styles.boxTot}>{oreHHMM(r.ordinario)}</Text>
      </View>
      <View style={styles.wTot}>
        <Text style={styles.boxTot}>{oreHHMM(r.straordinario)}</Text>
      </View>
      <View style={styles.wTot}>
        <Text style={styles.boxTot}>{oreHHMM(r.straordinarioViaggio)}</Text>
      </View>
    </View>
  )
}

export function PaginaRegistroClassico({ dati }: { dati: DatiStampa }) {
  const { dipendente, righe, totali, stampatoIl } = dati

  return (
    <Page size="A4" style={styles.page}>
      <Text style={styles.titolo}>Registro Presenze</Text>
      <Text style={styles.nome}>
        {(dipendente.descrizione || dipendente.codice).toUpperCase()}
      </Text>
      <Text style={styles.periodo}>
        {MESI[dati.mese - 1]} {dati.anno}
      </Text>

      {/* Intestazione della tabella: ripetuta a ogni pagina (`fixed`). */}
      <View fixed>
        <View style={styles.gruppi}>
          <Text style={styles.wData}>Data</Text>
          <Text style={[styles.gruppo, styles.wTR]}>Trasferta</Text>
          <Text style={[styles.gruppo, { width: "28%" }]}>
            Situazione da marcatempo
          </Text>
          <Text style={styles.wSpacer} />
          <Text style={[styles.gruppo, { width: "28%" }]}>
            Situazione arrotondata
          </Text>
          <Text style={styles.wSpacer} />
          <Text style={[styles.gruppo, { width: "21%" }]}>Totale</Text>
        </View>
        <View style={styles.colonne}>
          <Text style={styles.wData} />
          <Text style={styles.wTR} />
          {["Entrata", "Uscita", "Entrata", "Uscita"].map((t, i) => (
            <Text
              key={`h-reale-${i}`}
              style={[styles.intestazione, styles.wOra]}
            >
              {t}
            </Text>
          ))}
          <Text style={styles.wSpacer} />
          {["Entrata", "Uscita", "Entrata", "Uscita"].map((t, i) => (
            <Text
              key={`h-corretto-${i}`}
              style={[styles.intestazione, styles.wOra]}
            >
              {t}
            </Text>
          ))}
          <Text style={styles.wSpacer} />
          <Text style={[styles.intestazioneTot, styles.wTot]}>Lav. ord.</Text>
          <Text style={[styles.intestazioneTot, styles.wTot]}>
            Lav. straord.
          </Text>
          <Text style={[styles.intestazioneTot, styles.wTot]}>Ore viaggio</Text>
        </View>
      </View>

      {righe.map((r) => (
        <Riga key={r.giorno} r={r} />
      ))}

      <View style={{ alignItems: "flex-end" }}>
        <View style={styles.totali}>
          <View style={styles.totale}>
            <Text>Lavoro ordinario</Text>
            <Text style={styles.totaleValore}>
              {formattaTotale(totali.ordinario)}
            </Text>
          </View>
          <View style={styles.totale}>
            <Text>Lavoro straordinario</Text>
            <Text style={styles.totaleValore}>
              {formattaTotale(totali.straordinario)}
            </Text>
          </View>
          <View style={styles.totale}>
            <Text>Ore viaggio</Text>
            <Text style={styles.totaleValore}>
              {formattaTotale(totali.straordinarioViaggio)}
            </Text>
          </View>
          <View style={styles.totale}>
            <Text>Totale ore</Text>
            <Text style={styles.totaleValore}>
              {formattaTotale(totali.totale)}
            </Text>
          </View>
          <View style={styles.totale}>
            <Text>Giorni trasferta</Text>
            <Text style={styles.totaleValore}>{totali.giorniTrasferta}</Text>
          </View>
        </View>
      </View>

      <View style={styles.pie} fixed>
        <Text>Stampato il {format(stampatoIl, "dd/MM/yyyy")}</Text>
        <Text
          render={({ pageNumber, totalPages }) =>
            `Pagina ${pageNumber} di ${totalPages}`
          }
        />
      </View>
    </Page>
  )
}
