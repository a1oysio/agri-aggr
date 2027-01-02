# agri-aggr

Analisi dei prezzi all'ingrosso delle borse merci italiane, nel browser.

Sito: https://a1oysio.github.io/agri-aggr/

Griglia di panel configurabili, grafico con indicatori scrivibili dall'utente,
stagionalità, mappa del listino e novità del bollettino.

## Dati

Letti direttamente dal progetto [SPAI](https://spai.markets/)
(CSV del repository [a1oysio/spai](https://github.com/a1oysio/spai), ex datini): non
serve nessun server. Ogni borsa ha la propria fonte e licenza, indicate nelle
impostazioni dell'applicazione e in SPAI. Alcune sono restrittive: Torino, Treviso,
Padova e Catanzaro sono CC BY-NC-ND 3.0 IT; i dati di Milano non si possono
rivendere; Bari e Pescara chiedono un'autorizzazione per la riproduzione. Per i contratti fa fede il listino ufficiale della borsa.

## Sviluppo

Node 20.

```bash
npm ci
npm run serve   # sviluppo
npm test
npm run build
```

`VITE_APP_AGRI_DATA_URL` cambia l'origine dei CSV. Il push su `main` pubblica il
sito (GitHub Pages).

## Crediti e licenza

Basato su [aggr](https://github.com/Tucsky/aggr) di Tucsky. Distribuito con
licenza GPL-3.0, vedi [LICENSE](LICENSE).

Grafici: TradingView Lightweight Charts™, Copyright © TradingView, Inc.
https://www.tradingview.com/
