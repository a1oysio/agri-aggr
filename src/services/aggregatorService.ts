import EventEmitter from 'eventemitter3'

/**
 * In-app event bus. The realtime engine that fed it (exchange websockets in a
 * worker) was removed: only 'alert' events are emitted. The stats, counters and
 * prices panes still listen to its feeds, until they are rewritten for agri data.
 */
export default new EventEmitter()
