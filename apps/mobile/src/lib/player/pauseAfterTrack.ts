import { observable } from '@legendapp/state'

/**
 * 「播完本首暂停」：置为 true 后，当前曲目播放结束时会自动暂停并清除标记。
 * 只保存在内存中，随进程结束失效。
 */
export const pauseAfterCurrentTrack$ = observable(false)
