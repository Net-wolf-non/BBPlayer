package expo.modules.orpheus.util

import android.os.Handler
import android.os.Looper
import android.os.SystemClock
import androidx.media3.common.Player

/**
 * 睡眠定时器与「播完本首暂停」的统一控制器。
 *
 * 和主流音乐 App 的定时关闭一致：到点只是提出停止请求，真正的暂停发生在曲末——
 * 正在放的那一首会完整放完，不会半首歌被掐断。手动「播完本首暂停」等价于
 * 截止时间为 0 的同一个请求，两者共用 [stopAtTrackEnd] 这一个挂起标记。
 */
class SleepTimeController(private val player: Player) {

    private val handler = Handler(Looper.getMainLooper())

    private var internalStopTargetMs: Long? = null

    /** 已提出停止请求，等当前曲目播完再暂停 */
    private var stopAtTrackEnd = false

    private val stopRunnable = Runnable {
        performStop()
    }

    /**
     * 开启定时器
     * @param durationMs 多少毫秒后停止
     */
    fun start(durationMs: Long) {
        if (durationMs <= 0) {
            cancel()
            return
        }

        cancel()

        internalStopTargetMs = SystemClock.elapsedRealtime() + durationMs

        handler.postDelayed(stopRunnable, durationMs)
    }

    /**
     * 取消定时器，同时撤销还挂着的曲末停止请求
     */
    fun cancel() {
        internalStopTargetMs = null
        stopAtTrackEnd = false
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

    /** 手动「播完本首暂停」：不设截止时间，直接挂起到曲末 */
    fun requestStopAtTrackEnd() {
        stopAtTrackEnd = true
    }

    /** 是否正等待当前曲目播完后暂停 */
    fun isStopAtTrackEndPending(): Boolean = stopAtTrackEnd

    /**
     * 曲末调用：有挂起的停止请求就消费掉，由调用方执行暂停。
     * @return 本次是否消费了挂起请求
     */
    fun consumeStopAtTrackEnd(): Boolean {
        if (!stopAtTrackEnd) return false
        stopAtTrackEnd = false
        return true
    }

    /** 用户主动暂停时撤销挂起，避免第二天恢复播放后莫名停歌 */
    fun cancelStopAtTrackEnd() {
        stopAtTrackEnd = false
    }

    private fun performStop() {
        // 到点时还在播：不掐歌，记下请求，等这一首播完
        if (player.isPlaying) {
            internalStopTargetMs = null
            stopAtTrackEnd = true
            return
        }

        // 到点时已经没在播（用户手动暂停、队列结束等），直接收尾
        stopAtTrackEnd = false
        player.pause()
        cancel()
    }
}
