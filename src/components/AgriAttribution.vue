<template>
  <footer class="agri-attribution" :style="{ height: height + 'px' }">
    <span v-for="item in sources" :key="item.borsa" class="mr8">
      Dati: {{ item.publisher }}
      <template v-if="item.license">({{ item.license }})</template>
      <a
        v-if="item.url"
        :href="item.url"
        target="_blank"
        rel="noopener"
        class="ml4"
        >fonte</a
      >
      <span v-if="item.updated" class="ml4">· {{ item.updated }}</span>
    </span>
    <span class="mr8">
      · elaborazione
      <a
        href="https://github.com/a1oysio/prezzi-agricoli"
        target="_blank"
        rel="noopener"
        >prezzi-agricoli</a
      >
    </span>
    <span class="agri-attribution__warning">
      · non è il listino ufficiale: per i contratti fa fede quello della borsa
    </span>
  </footer>
</template>

<script lang="ts">
import { Component, Vue } from 'vue-property-decorator'
import { ATTRIBUTION_HEIGHT } from '@/utils/constants'

/**
 * Data source line, always visible (CC BY 4.0 requires citing the
 * Camera di Commercio di Verona, CLAUDE.md §2.2.5)
 */
@Component({ name: 'AgriAttribution' })
export default class AgriAttribution extends Vue {
  height = ATTRIBUTION_HEIGHT

  get sources() {
    const meta = this.$store.state.agri.meta

    return Object.keys(meta).map(borsa => {
      const { exchange, meta: info } = meta[borsa]

      return {
        borsa,
        publisher: (exchange && (exchange.publisher || exchange.name)) || borsa,
        license: exchange && exchange.license,
        url: exchange && exchange.source_url,
        updated:
          info && info.generated_at
            ? `aggiornati al ${new Date(info.generated_at).toLocaleDateString(
                'it-IT'
              )}` +
              (info.last_issue_number
                ? `, bollettino n. ${info.last_issue_number}`
                : '')
            : null
      }
    })
  }
}
</script>

<style lang="scss" scoped>
.agri-attribution {
  flex-shrink: 0;
  display: flex;
  align-items: center;
  padding: 0 0.5rem;
  overflow: hidden;
  white-space: nowrap;
  font-size: 11px;
  color: var(--theme-color-o75);
  background-color: var(--theme-background-100);

  a {
    color: inherit;
    text-decoration: underline;
  }
}
</style>
