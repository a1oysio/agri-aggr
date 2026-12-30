export const METHOD_LABELS = {
  monthEnd: 'Fine mese su fine mese precedente',
  firstLast: 'Prima → ultima rilevazione del mese',
  average: 'Media del mese su media del mese precedente'
}

export const METHOD_NOTES = {
  monthEnd:
    'Ultima rilevazione del mese contro l’ultima del mese precedente. Se il mese precedente non è quotato la cella è vuota.',
  firstLast:
    'Ultima rilevazione del mese contro la prima dello stesso mese. Il movimento tra un mese e l’altro non si vede. Con una sola rilevazione la cella è vuota.',
  average:
    'Media delle rilevazioni del mese contro la media del mese precedente. Se il mese precedente non è quotato la cella è vuota.'
}
