import Vue from 'vue'
import { DrawingType } from '@/utils/drawings'

/** transient state shared by the "Disegni" list and the chart canvas */
export default Vue.observable({
  tool: null as { paneId: string; type: DrawingType } | null,
  selected: null as { paneId: string; id: string } | null
})
