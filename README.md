# Fiches — Live Poker

App mobile **offline-first (PWA)** per gestire tornei di poker live (da 5 a 30+ giocatori su più tavoli) e partite **Cash Game** con i tuoi amici — in italiano, senza pubblicità e senza account obbligatori.

## Funzionalità principali

- **Timer Torneo senza drift**: countdown ad alto contrasto che non perde secondi se blocchi il telefono, avviso a 1 minuto, campanello cambio livello e voce italiana opzionale, più Screen Wake Lock.
- **Gestione Giocatori (anche 20–40+)**: check-in veloce dalla **Rubrica**, singolo o **incolla lista da WhatsApp**, stato pagato/da pagare, rebuy, add-on, **Bounty / PKO** con tracciamento di chi elimina chi, rientro e tasto **Annulla (Undo)**.
- **Multi-Tavolo automatico**: sorteggio casuale posti (6–10 max/tavolo), inserimento late-reg, **avvisi automatici di bilanciamento** e **chiusura tavolo** fino al Tavolo Finale, più swap manuale toccando due posti.
- **Calcolatore Fiches & Color-Up**: valigette preconfigurate (300 / 500 / 1000 fiches) modificabili, distribuzione stack ottimale riservando i rebuy, avvisi se mancano fiches e guida **Color-Up** sulle pause.
- **Premi & Deal ICM**: montepremi netto (al netto di cassa/pizza e taglie), arrotondamento intelligente (garantendo somma esatta), **ICM esatto** e **Chip Chop** per i deal al tavolo finale.
- **Modalità Cash Game**: tracciamento buy-in/ricariche, contafiches rapido per il cash-out, verifica cassa (`Torna tutto` vs discrepanza), algoritmo **trasferimenti minimi** (`chi paga chi`) e riepilogo pronto per WhatsApp.
- **Lega & Storico**: classifica stagionale (punti, vittorie, netto, taglie), storico serate, backup/ripristino JSON.
- **Display TV & Wi-Fi Live QR**: vista a schermo intero leggibile da tutta la stanza (`?view=tv`) e vista spettatore per gli amici (`?view=live`) per trovare il proprio tavolo.

## Link sempre online (Cloudflare Workers — zero Mac mini!)

Apri e installa direttamente da:
**https://fiches-poker.edus1898.workers.dev**

- **Offline-first PWA:** funziona anche senza internet dopo la prima apertura (iPhone: *Condividi → Aggiungi alla schermata Home* · Android: *⋮ → Installa app*).
- **Stanza Live Cloud 24/7:** premi l'icona **QR** in alto a destra e tocca **Attiva** — ottieni un codice stanza (es. `K7M9PX`) e i QR per **Schermo Amici** e **Display TV** sincronizzati in tempo reale via WebSocket (Cloudflare Durable Objects + SQLite) anche su 4G/5G e col telefono dell'host bloccato.

## Sviluppo & Test Locale
```bash
cd /Users/edoardo/Downloads/fiches-poker
npm run dev      # Sviluppo locale
npm test         # Suite test motori (bui, tavoli, fiches, premi/ICM, cash settlement)
npm run build    # Type-check + build PWA offline in dist/
npm run build:live  # Opzionale: server Wi-Fi locale LAN (server/live-server.mjs)
```
