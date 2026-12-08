import { Orpheus, useAdjacentTracks } from '@bbplayer/orpheus'
import { useValue } from '@legendapp/state/react'
import { BlurView } from 'expo-blur'
import { Image } from 'expo-image'
import { useRouter, useSegments } from 'expo-router'
import { memo, useContext, useEffect, useLayoutEffect, useRef, useState } from 'react'
import type { ComponentRef, RefObject } from 'react'
import type { ViewInstance } from 'react-native'
import {
	Platform,
	Pressable,
	StyleSheet,
	useWindowDimensions,
	View,
} from 'react-native'
import { EaseView } from 'react-native-ease'
import {
	Directions,
	useTapGesture,
	usePanGesture,
	useFlingGesture,
	useCompetingGestures,
	GestureDetector,
	Touchable,
} from 'react-native-gesture-handler'
import { Icon, Text, useTheme } from 'react-native-paper'
import Animated, {
	useAnimatedStyle,
	useReducedMotion,
	useSharedValue,
	withTiming,
} from 'react-native-reanimated'
import { useSafeAreaInsets } from 'react-native-safe-area-context'
import { scheduleOnRN } from 'react-native-worklets'

import { useCustomTabBarMetrics } from '@/components/navigation/CustomTabBarContext'
import useCurrentTrack from '@/hooks/player/useCurrentTrack'
import useSmoothProgress from '@/hooks/player/useSmoothProgress'
import useStablePlaybackIndicator from '@/hooks/player/useStablePlaybackIndicator'
import {
	nowPlayingBarStore$,
	shouldHideMiniPlayer,
	shouldHideNowPlayingBar,
} from '@/hooks/stores/nowPlayingBarStore'
import useAppStore from '@/hooks/stores/useAppStore'
import { useModalStore } from '@/hooks/stores/useModalStore'
import { usePlayerQueueSheetStore } from '@/hooks/stores/usePlayerQueueSheetStore'
import { NativeTabRailWidthContext } from '@/hooks/ui/useResponsiveLayout'
import * as Haptics from '@/utils/haptics'
import { resolveBilibiliImageUrl, resolveTrackCover } from '@/utils/imageUrl'

import ActivityIndicator from './common/ActivityIndicator'

const resolveBarCover = (
	uniqueKey: string | undefined,
	coverUrl: string | null | undefined,
) => {
	const cover = resolveTrackCover(uniqueKey, coverUrl)

	return Platform.OS === 'ios' ? resolveBilibiliImageUrl(cover, 200) : cover
}

// 按显示的图标决定操作：短暂缓冲时原生 isPlaying 会变成 false，但图标仍是暂停，点了应该暂停
const playPause = async (showingPause: boolean) => {
	void Haptics.performHaptics(Haptics.AndroidHaptics.Context_Click)

	if (showingPause) {
		void Orpheus.pause()
	} else {
		await Orpheus.play()
	}
}

function NowPlayingBar({
	blurTarget,
}: {
	blurTarget: RefObject<ComponentRef<typeof View> | null>
}) {
	const segments = useSegments()
	// mini 播放条常驻：避开全屏播放器、引导页、设置页和测试页，其余页面保留。
	const shouldShow = !shouldHideMiniPlayer(segments.join('/'))

	if (!shouldShow) {
		return null
	}

	return <NowPlayingBarContent blurTarget={blurTarget} />
}

const NowPlayingBarContent = memo(function NowPlayingBarContent({
	blurTarget,
}: {
	blurTarget: RefObject<ComponentRef<typeof View> | null>
}) {
	const { colors, dark } = useTheme()
	const { isPlaying, isBuffering } = useStablePlaybackIndicator()
	const currentTrack = useCurrentTrack()
	const router = useRouter()
	const insets = useSafeAreaInsets()
	const { width: windowWidth } = useWindowDimensions()
	const isVisible = currentTrack !== null
	const segments = useSegments()
	const backgroundColor = useValue(nowPlayingBarStore$.backgroundColor)
	// 宽屏导航栏常驻根布局，所有显示播放条的页面都给它让出同样的宽度。
	const railWidth = useContext(NativeTabRailWidthContext)

	const retainedBottomTabBarHeight = useValue(
		nowPlayingBarStore$.retainedBottomTabBarHeight,
	)

	const nowPlayingBarStyle = useAppStore((s) => s.settings.nowPlayingBarStyle)
	const pureWhiteBackground = useAppStore((s) => s.settings.pureWhiteBackground)
	const customTabBar = useCustomTabBarMetrics()

	// 悬浮底栏在播放列表等二级页同样常驻，播放条要浮在它上方而不是被压住；
	// 这些页面不会上报 tab 高度，直接用上下文里的占用高度。
	const tabBarVisible =
		customTabBar.enabled &&
		segments[0] !== 'modal' &&
		!shouldHideNowPlayingBar(segments.join('/'))
	const bottomBarHeight =
		segments[0] === 'modal'
			? retainedBottomTabBarHeight
			: tabBarVisible
				? customTabBar.occupiedHeight
				: 0

	const finalPlayingIndicator = isPlaying ? 'pause' : 'play'

	const {
		adjacent: { previous: prevTrack, next: nextTrack },
		refresh: refreshAdjacent,
	} = useAdjacentTracks()

	useEffect(() => {
		refreshAdjacent()
	}, [refreshAdjacent])

	const hasPrevSv = useSharedValue(false)
	const hasNextSv = useSharedValue(false)

	useEffect(() => {
		hasPrevSv.set(prevTrack != null)
		hasNextSv.set(nextTrack != null)
	}, [hasPrevSv, hasNextSv, prevTrack, nextTrack])

	const dragOffset = useSharedValue(0)
	const hapticFired = useSharedValue(0)

	const normalOpacity = useAnimatedStyle(() => ({
		opacity: 1 - Math.min(Math.abs(dragOffset.value) / 40, 1),
	}))

	const prevIndicatorOpacity = useAnimatedStyle(() => ({
		opacity: Math.min(Math.max(dragOffset.value / 40, 0), 1),
	}))

	const nextIndicatorOpacity = useAnimatedStyle(() => ({
		opacity: Math.min(Math.max(-dragOffset.value / 40, 0), 1),
	}))

	const navigateOnPlayerUpFling = useFlingGesture({
		direction: Directions.UP,
		onActivate: () => {
			scheduleOnRN(router.navigate, '/player')
		},
	})

	const SWIPE_THRESHOLD = 80

	const panGesture = usePanGesture({
		activeOffsetX: [-10, 10],
		failOffsetY: [-20, 20],
		onUpdate: (e) => {
			'worklet'

			if (
				(e.translationX > 0 && !hasPrevSv.value) ||
				(e.translationX < 0 && !hasNextSv.value)
			) {
				return
			}

			dragOffset.set(e.translationX)

			if (
				e.translationX > SWIPE_THRESHOLD &&
				hapticFired.value !== 1 &&
				hasPrevSv.value
			) {
				hapticFired.set(1)
				scheduleOnRN(
					Haptics.performHaptics,
					Haptics.AndroidHaptics.Context_Click,
				)
			} else if (
				e.translationX < -SWIPE_THRESHOLD &&
				hapticFired.value !== -1 &&
				hasNextSv.value
			) {
				hapticFired.set(-1)
				scheduleOnRN(
					Haptics.performHaptics,
					Haptics.AndroidHaptics.Context_Click,
				)
			}
		},
		onDeactivate: () => {
			'worklet'

			if (dragOffset.value > SWIPE_THRESHOLD && hasPrevSv.value) {
				scheduleOnRN(() => void Orpheus.skipToPrevious())
			} else if (dragOffset.value < -SWIPE_THRESHOLD && hasNextSv.value) {
				scheduleOnRN(() => void Orpheus.skipToNext())
			}

			dragOffset.set(withTiming(0))
			hapticFired.set(0)
		},
	})

	const outerTap = useTapGesture({
		onDeactivate: (e) => {
			if (!e.canceled) {
				scheduleOnRN(router.navigate, '/player')
			}
		},
	})

	const combinedGesture = useCompetingGestures(
		navigateOnPlayerUpFling,
		panGesture,
		outerTap,
	)

	const playerStyle =
		nowPlayingBarStyle === 'bottom'
			? [styles.nowPlayingBarBottom]
			: [styles.nowPlayingBarFloat]

	// 根级覆盖层使用原生 Tab 栏的完整高度，安全区只补一次。
	const isDocked = nowPlayingBarStyle === 'bottom' && Platform.OS !== 'ios'

	// 自绘底栏的占用高度已包含安全区，不能套用原来那套 max(高度, inset) 公式。
	const bottomMargin = customTabBar.enabled
		? bottomBarHeight > 0
			? bottomBarHeight + 8
			: insets.bottom + 10
		: isDocked
			? bottomBarHeight
			: Math.max(bottomBarHeight, insets.bottom) + 10

	const bottomPadding = isDocked && bottomBarHeight === 0 ? insets.bottom : 0

	// 玻璃胶囊用真实背景模糊，避免半透明底色把下面的列表文字透出来
	const capsuleRadius = nowPlayingBarStyle === 'bottom' ? 12 : 24
	const [blurReady, setBlurReady] = useState(false)
	// 弹窗是 Portal 渲染在上层的独立窗口，此时模糊目标被遮住，
	// dimezisBlur 会抓不到内容而糊出一块黑色（尤其左下角），所以弹窗期间先关掉模糊。
	const modalOpen = useModalStore((state: { modals: unknown[] }) => state.modals.length > 0)
	// 定时关闭弹窗打开时不显示迷你播放器（它自己会盖住弹窗底部，看着很乱）
	const sleepTimerOpen = useModalStore((state: { modals: { key: string }[] }) =>
		state.modals.some((m) => m.key === 'SleepTimer'),
	)

	useEffect(() => {
		const frame = requestAnimationFrame(() => setBlurReady(true))

		return () => cancelAnimationFrame(frame)
	}, [])

	const reduceMotion = useReducedMotion()

	if (sleepTimerOpen) return null
	// 沉浸模式下播放条瞬时显示/隐藏，不做任何过渡。
	const disableTransition = reduceMotion

	return (
		<EaseView
			initialAnimate={{ translateY: -bottomMargin }}
			animate={{ translateY: -bottomMargin }}
			transition={
				disableTransition
					? { type: 'none' }
					: { type: 'timing', duration: 240, easing: 'easeOut' }
			}
			pointerEvents='box-none'
			style={[
				styles.nowPlayingBarContainer,
				{ paddingLeft: insets.left + railWidth, paddingRight: insets.right },
			]}
		>
			{isVisible && (
				<GestureDetector gesture={combinedGesture}>
					<View
						style={[
							playerStyle,
							{
								width:
									windowWidth -
									insets.left -
									insets.right -
									railWidth -
									(nowPlayingBarStyle === 'bottom' ? 0 : 32),
							},
							{
								// 白底主题下也保持半透明玻璃胶囊，不再用实心白底+黑描边
								backgroundColor: pureWhiteBackground
									? 'transparent'
									: (backgroundColor ?? colors.elevation.level2),
								borderColor: pureWhiteBackground
									? dark
										? 'rgba(255, 255, 255, 0.2)'
										: 'rgba(255, 255, 255, 0.65)'
									: colors.outlineVariant,
								borderWidth: pureWhiteBackground ? 1 : 0,
								paddingBottom: bottomPadding,
								height:
									nowPlayingBarStyle === 'bottom'
										? 70 + bottomPadding
										: undefined,
							},
						]}
						testID='now-playing-bar'
					>
						{pureWhiteBackground && (
							<View
								pointerEvents='none'
								style={[
									StyleSheet.absoluteFill,
									{ borderRadius: capsuleRadius, overflow: 'hidden' },
								]}
							>
								{blurReady && !modalOpen && (
									<BlurView
										blurTarget={blurTarget}
										blurMethod='dimezisBlurViewSdk31Plus'
										intensity={55}
										tint={dark ? 'dark' : 'light'}
										style={StyleSheet.absoluteFill}
									/>
								)}
								<View
									style={[
										StyleSheet.absoluteFill,
										{
											backgroundColor: dark
												? 'rgba(20, 20, 24, 0.45)'
												: 'rgba(255, 255, 255, 0.4)',
										},
									]}
								/>
							</View>
						)}
						<View
							style={[
								styles.nowPlayingBarContent,
								Platform.OS === 'ios' &&
									styles.nowPlayingBarContentAboveProgress,
							]}
						>
							{/* 触摸由外层手势处理（点按、上滑打开播放器，左右滑切歌）；这一层只给
							    遥控器 / 键盘一个可以聚焦、按确认键打开播放器的位置。 */}
							<Pressable
								style={styles.nowPlayingBarOpener}
								pointerEvents={Platform.isTV ? 'auto' : 'none'}
								testID='now-playing-open-player'
								onPress={() => router.navigate('/player')}
								accessibilityRole='button'
								accessibilityLabel='打开播放器'
							>
								<Image
									source={{
										uri:
											resolveBarCover(
												currentTrack.uniqueKey,
												currentTrack.coverUrl,
											) ?? undefined,
									}}
									style={[
										styles.nowPlayingBarImage,
										{
											borderColor: colors.primary,
											borderRadius: nowPlayingBarStyle === 'bottom' ? 12 : 24,
										},
										Platform.OS === 'ios' && {
											backgroundColor: colors.surfaceVariant,
										},
									]}
									recyclingKey={currentTrack.uniqueKey}
									cachePolicy={'disk'}
								/>

								<View
									style={[
										styles.nowPlayingBarTextContainer,
										{ position: 'relative' },
									]}
								>
									{/* Normal state: displayed inline so the parent has height */}
									<Animated.View
										style={[
											normalOpacity,
											{ flex: 1, justifyContent: 'center' },
										]}
										pointerEvents='none'
									>
										<Text
											variant='titleSmall'
											numberOfLines={1}
											style={{ color: colors.onSurface }}
										>
											{currentTrack.title ?? '未知曲目'}
										</Text>
										<Text
											variant='bodySmall'
											numberOfLines={1}
											style={{ color: colors.onSurfaceVariant }}
										>
											{currentTrack.artist?.name ?? '未知'}
										</Text>
									</Animated.View>

									{/* Prev/next indicators: absolutely positioned on top */}
									<Animated.View
										style={[
											prevIndicatorOpacity,
											StyleSheet.absoluteFill,
											{ justifyContent: 'center' },
										]}
										pointerEvents='none'
									>
										<Text
											variant='titleSmall'
											numberOfLines={1}
											style={{ color: colors.onSurface, fontWeight: 'bold' }}
										>
											上一首
										</Text>
										<Text
											variant='bodySmall'
											numberOfLines={1}
											style={{ color: colors.onSurfaceVariant }}
										>
											{prevTrack?.title ?? ''}
										</Text>
									</Animated.View>

									<Animated.View
										style={[
											nextIndicatorOpacity,
											StyleSheet.absoluteFill,
											{ justifyContent: 'center' },
										]}
										pointerEvents='none'
									>
										<Text
											variant='titleSmall'
											numberOfLines={1}
											style={{ color: colors.onSurface, fontWeight: 'bold' }}
										>
											下一首
										</Text>
										<Text
											variant='bodySmall'
											numberOfLines={1}
											style={{ color: colors.onSurfaceVariant }}
										>
											{nextTrack?.title ?? ''}
										</Text>
									</Animated.View>
								</View>
							</Pressable>

							<View style={styles.nowPlayingBarControls}>
								<Touchable
									testID='now-playing-play-pause'
									style={styles.nowPlayingBarControlButton}
									onPress={() => playPause(isPlaying)}
								>
									{isBuffering ? (
										<ActivityIndicator size='small' />
									) : (
										<Icon
											source={finalPlayingIndicator}
											size={24}
											color={colors.onSurface}
										/>
									)}
								</Touchable>

								<Touchable
									testID='now-playing-open-queue'
									style={styles.nowPlayingBarControlButton}
									onPress={() => usePlayerQueueSheetStore.getState().open()}
								>
									<Icon
										source='format-list-bulleted'
										size={20}
										color={colors.onSurface}
									/>
								</Touchable>
							</View>
						</View>
					</View>
				</GestureDetector>
			)}
		</EaseView>
	)
})

const styles = StyleSheet.create({
	progressBarContainer: {
		width: '100%',
	},
	progressBarTrack: {
		height: 2,
		overflow: 'hidden',
		position: 'relative',
	},
	progressBarIndicator: {
		height: 2,
		position: 'absolute',
		left: 0,
		top: 0,
		bottom: 0,
		right: 0,
	},
	nowPlayingBarContainer: {
		position: 'absolute',
		left: 0,
		right: 0,
		bottom: 0,
		alignItems: 'center',
	},
	nowPlayingBarBottom: {
		flex: 1,
		alignItems: 'center',
		justifyContent: 'center',
		borderTopLeftRadius: 24,
		borderTopRightRadius: 24,
		paddingHorizontal: 20,
		position: 'relative',
		height: 70,
	},
	nowPlayingBarFloat: {
		flex: 1,
		alignItems: 'center',
		justifyContent: 'center',
		borderRadius: 24,
		marginHorizontal: 16,
		position: 'relative',
		height: 48,
		shadowColor: '#000',
		shadowOffset: {
			width: 0,
			height: 4,
		},
		shadowOpacity: 0.16,
		shadowRadius: 12,
		elevation: 8,
	},
	nowPlayingBarContent: {
		flexDirection: 'row',
		alignItems: 'center',
	},
	// iOS 上封面的 zIndex 只在自己的父视图内生效，整块内容要提到进度条之上。
	nowPlayingBarContentAboveProgress: {
		zIndex: 2,
	},
	nowPlayingBarOpener: {
		flex: 1,
		flexDirection: 'row',
		alignItems: 'center',
	},
	nowPlayingBarImage: {
		height: 48,
		width: 48,
		borderWidth: 1,
		zIndex: 2,
	},
	nowPlayingBarTextContainer: {
		marginLeft: 12,
		flex: 1,
		justifyContent: 'center',
		marginRight: 8,
	},
	nowPlayingBarControls: {
		flexDirection: 'row',
		alignItems: 'center',
		marginRight: 4,
	},
	nowPlayingBarControlButton: {
		borderRadius: 99999,
		padding: 10,
	},
	nowPlayingBarProgressContainer: {
		alignSelf: 'center',
		position: 'absolute',
		bottom: 0,
		zIndex: 1,
	},
})

NowPlayingBar.displayName = 'NowPlayingBar'

export default NowPlayingBar
