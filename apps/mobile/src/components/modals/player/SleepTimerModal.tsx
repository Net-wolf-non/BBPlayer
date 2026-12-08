import { Orpheus } from '@bbplayer/orpheus'
import { useEffect, useState } from 'react'
import { StyleSheet, View } from 'react-native'
import { Dialog, Text, TextInput } from 'react-native-paper'

import Button from '@/components/common/Button'
import {
	useSleepTimerEndTime,
	useStopAtTrackEndPending,
} from '@/hooks/queries/orpheus'
import { useModalStore } from '@/hooks/stores/useModalStore'
import { toastAndLogError } from '@/utils/error-handling'
import { formatDurationToHHMMSS } from '@/utils/time'
import toast from '@/utils/toast'

const PRESET_DURATIONS = [15, 30, 45, 60] // in minutes

const SleepTimerModal = () => {
	const close = useModalStore((state) => state.close)
	const { data: sleepTimerEndAt, refetch: refetchSleepTimerEndAt } =
		useSleepTimerEndTime()
	const [remainingTime, setRemainingTime] = useState<number | null>(null)
	const [customInputVisible, setCustomInputVisible] = useState(false)
	const [customMinutes, setCustomMinutes] = useState('')
	const { data: stopAtTrackEndPending, refetch: refetchStopAtTrackEnd } =
		useStopAtTrackEndPending()
	const pauseAfterCurrent = stopAtTrackEndPending === true

	useEffect(() => {
		if (sleepTimerEndAt) {
			const interval = setInterval(() => {
				const remaining = Math.round((sleepTimerEndAt - Date.now()) / 1000)

				if (remaining > 0) {
					setRemainingTime(remaining)
				} else {
					setRemainingTime(null)
					clearInterval(interval)
				}
			}, 1000)

			const remaining = Math.round((sleepTimerEndAt - Date.now()) / 1000)
			setRemainingTime(remaining > 0 ? remaining : null)

			return () => clearInterval(interval)
		} else {
			setRemainingTime(null)
		}
	}, [sleepTimerEndAt])

	// 选定时间后弹窗保持打开，方便连着调（只有「关闭」或点空白处才收起）
	const handleSetTimer = async (minutes: number) => {
		try {
			await Orpheus.setSleepTimer(minutes * 60 * 1000)
			toast.success(`已设置 ${minutes} 分钟`)
			setCustomInputVisible(false)
			setCustomMinutes('')
			await refetchSleepTimerEndAt()
		} catch (e) {
			toastAndLogError('设置定时器失败', e, 'Modal.SleepTimer')
		}
	}

	const handleCancelTimer = async () => {
		try {
			await Orpheus.cancelSleepTimer()
			toast.success('已取消定时器')
			await refetchSleepTimerEndAt()
			await refetchStopAtTrackEnd()
		} catch (e) {
			toastAndLogError('取消定时器失败', e, 'Modal.SleepTimer')
		}
	}

	return (
		<>
			<Dialog.Title>定时关闭</Dialog.Title>
			<Dialog.Content>
				{remainingTime ? (
					<View style={styles.remainingTimeContainer}>
						<Text variant='headlineMedium'>
							剩余 {formatDurationToHHMMSS(remainingTime)}
						</Text>
					</View>
				) : (
					<Text style={styles.promptText}>选择一个预设时间或自定义</Text>
				)}
				<View style={styles.presetContainer}>
					{PRESET_DURATIONS.map((minutes) => (
						// On iOS, Paper's Surface moves flexBasis to its inner column,
						// where the percentage would set the button's height instead.
						<View
							key={minutes}
							style={styles.presetButton}
						>
							<Button
								testID='sleep-timer-preset'
								mode='contained-tonal'
								onPress={() => handleSetTimer(minutes)}
							>
								{minutes}
								{'\u2009'}分钟
							</Button>
						</View>
					))}
				</View>
				<View style={styles.pauseAfterRow}>
					<Button
						testID='sleep-timer-after-current'
						mode={pauseAfterCurrent ? 'contained' : 'outlined'}
						onPress={async () => {
							try {
								await Orpheus.setStopAtTrackEnd(!pauseAfterCurrent)
								await refetchStopAtTrackEnd()
							} catch (e) {
								toastAndLogError(
									'设置播完本首暂停失败',
									e,
									'Modal.SleepTimer',
								)
							}
						}}
					>
						{pauseAfterCurrent ? '播完本首暂停（已开启）' : '播完本首暂停'}
					</Button>
					{remainingTime !== null && !pauseAfterCurrent && (
						<Text style={styles.hintText}>定时器到点后直接暂停</Text>
					)}
					{pauseAfterCurrent && remainingTime !== null && (
						<Text style={styles.hintText}>
							定时器到点后会在本首播完时停止
						</Text>
					)}
					{pauseAfterCurrent && remainingTime === null && (
						<Text style={styles.hintText}>本首播完后停止</Text>
					)}
				</View>
				{customInputVisible ? (
					<View style={styles.customInputContainer}>
						<TextInput
							label='分钟'
							value={customMinutes}
							onChangeText={setCustomMinutes}
							keyboardType='numeric'
							autoFocus
							mode='outlined'
							style={styles.customInput}
						/>
						<Button
							testID='sleep-timer-custom-confirm'
							mode='contained'
							onPress={async () => {
								const minutes = parseInt(customMinutes, 10)

								if (!isNaN(minutes) && minutes > 0) {
									await handleSetTimer(minutes)
								}
							}}
						>
							设置
						</Button>
					</View>
				) : (
					<Button
						mode='text'
						onPress={() => setCustomInputVisible(true)}
					>
						自定义
					</Button>
				)}
			</Dialog.Content>
			<Dialog.Actions>
				{sleepTimerEndAt && (
					<Button
						testID='sleep-timer-cancel'
						onPress={handleCancelTimer}
						textColor='red'
					>
						取消定时器
					</Button>
				)}
				<Button onPress={() => close('SleepTimer')}>关闭</Button>
			</Dialog.Actions>
		</>
	)
}

const styles = StyleSheet.create({
	remainingTimeContainer: {
		alignItems: 'center',
		marginBottom: 16,
	},
	promptText: {
		textAlign: 'center',
		marginBottom: 16,
	},
	presetContainer: {
		flexDirection: 'row',
		flexWrap: 'wrap',
		justifyContent: 'center',
		gap: 8,
		marginBottom: 8,
	},
	presetButton: {
		flexBasis: '45%',
		flexGrow: 1,
	},
	pauseAfterRow: {
		marginTop: 8,
		marginBottom: 8,
		alignItems: 'center',
	},
	hintText: {
		marginTop: 6,
		opacity: 0.6,
	},
	customInputContainer: {
		flexDirection: 'row',
		alignItems: 'center',
	},
	customInput: {
		flex: 1,
		marginRight: 8,
	},
})

export default SleepTimerModal
