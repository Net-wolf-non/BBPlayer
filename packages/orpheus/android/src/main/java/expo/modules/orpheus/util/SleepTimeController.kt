package expo.modules.orpheus.util

import android.os.Handler
import android.os.Looper
import android.os.SystemClock
import androidx.media3.common.Player

/**
 * 睡眠定时器与「播完本首暂停」的控制器。
 *
 * 四档语义（和主流音乐 App 一致）：
 * 1. 什么都不开：一直播，不打断。
 * 2. 只开定时器：到点直接暂停，不管这首放没放完。
 * 3. 定时器 + 「播完本首暂停」：到点不掐歌，等当前这一首放完再停。
 * 4. 只开「播完本首暂停」：当前这一首放完就停。
 *
 * 定时器到点是否延后，只看用户有没有显式打开「播完本首暂停」，
 * 不会像之前那样只要到点就自动变成曲末停止。
 */
class SleepTimeController(private val player: Player) {

    private val handler = Handler(Looper.getMainLooper())

    private var internalStopTargetMs: Long? = null

    /** 用户显式打开的「播完本首暂停」，与定时器相互独立，互不覆盖 */
    private var stopAtTrackEnd = false

    private val stopRunnable = Runnable {
        performStop()
    }

    /**
     * 开启定时器（不会清掉已经手动打开的「播完本首暂停」）
     * @param durationMs 多少毫秒后停止
     */
    fun start(durationMs: Long) {
        if (durationMs <= 0) {
            cancel()
            return
        }

        cancelTimer()

        internalStopTargetMs = SystemClock.elapsedRealtime() + durationMs

        handler.postDelayed(stopRunnable, durationMs)
    }

    /** 取消定时器（保留手动的「播完本首暂停」开关） */
    fun cancel() {
        cancelTimer()
    }

    private fun cancelTimer() {
        internalStopTargetMs = null
        handler.removeCallbacks(stopRunnable)
    }

    /**
     * @return 返回的是标准的 UTC 时间戳 (System.currentTimeMillis 格式)，如果没开启则返回 null
     */
    fun getStopTimeMs(): Long? {
        val target = internalStopTargetMs ?: return null
        val nowElapsed = SystemClock.elapsedRealtime()

        val remainingMs = target - nowElapsed

        if (remainingMs <= 0) {
            return null
        }

        return System.currentTimeMillis() + remainingMs
    }

    /** 定时器是否还在倒计时（已到点或没开都返回 false） */
    fun isTimerPending(): Boolean {
        val target = internalStopTargetMs ?: return false

        return target - SystemClock.elapsedRealtime() > 0
    }

    /** 手动「播完本首暂停」：不设截止时间，直接挂起到曲末 */
    fun requestStopAtTrackEnd() {
        stopAtTrackEnd = true
    }

    /** 手动切换「播完本首暂停」开关 */
    fun setStopAtTrackEnd(enabled: Boolean) {
        stopAtTrackEnd = enabled
    }

    /** 是否正等待当前曲目播完后暂停 */
    fun isStopAtTrackEndPending(): Boolean = stopAtTrackEnd

    /**
     * 曲末调用：有挂起的停止请求就消费掉，由调用方执行暂停。
     * @return 本次是否消费了挂起请求
     */
    fun consumeStopAtTrackEnd(): Boolean {
        // 定时器还没到点：用户要的是「到点之后再放完当前这首」，
        // 中途任何一首自然结束都不能提前停，也不能把开关消费掉。
        if (isTimerPending()) return false
        if (!stopAtTrackEnd) return false
        stopAtTrackEnd = false
        return true
    }

    /** 用户主动暂停时撤销挂起，避免第二天恢复播放后莫名停歌 */
    fun cancelStopAtTrackEnd() {
        stopAtTrackEnd = false
    }

    private fun performStop() {
        cancelTimer()

        // 用户显式要求「播完本首」：到点不掐歌，交给曲末那次暂停
        if (stopAtTrackEnd) return

        // 只开了定时器：到点立刻停，不管这首有没有放完
        player.pause()
    }
}
