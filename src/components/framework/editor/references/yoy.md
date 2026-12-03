```ts
yoy(value: number, time: number): number | null
```

Variazione % rispetto alla **stessa settimana ISO dell'anno precedente**.

## Parameters

- `value`: valore della rilevazione corrente (es. il punto medio).
- `time`: tempo della barra in secondi (`time`).

## Returns

- `(value / valore_anno_prima − 1) × 100`, oppure `null` se quella settimana non è stata quotata o non esiste (es. settimana 53). Non usa mai la settimana più vicina e non interpola.

*Note: ha senso con il timeframe 7G, dove ogni barra è una settimana ISO.*
