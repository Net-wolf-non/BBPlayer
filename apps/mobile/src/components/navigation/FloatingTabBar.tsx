import { BlurView } from 'expo-blur'
import { Image } from 'expo-image'
import { LinearGradient } from 'expo-linear-gradient'
import { usePathname, useRouter, useSegments } from 'expo-router'
import { memo, useEffect, useMemo, useRef, useState } from 'react'
import type { ComponentRef, RefObject } from 'react'
import { Pressable, StyleSheet, View as RNView, type View } from 'react-native'
import { Gesture, GestureDetector } from 'react-native-gesture-handler'
import { Icon, Text, useTheme } from 'react-native-paper'
import Animated, {
	runOnJS,
	useAnimatedStyle,
	useSharedValue,
	withSpring,
} from 'react-native-reanimated'
import { useSafeAreaInsets } from 'react-native-safe-area-context'

import { shouldHideNowPlayingBar } from '@/hooks/stores/nowPlayingBarStore'
import useAppStore from '@/hooks/stores/useAppStore'
import { useModalStore } from '@/hooks/stores/useModalStore'
import useSkinStore from '@/hooks/stores/useSkinStore'
import useActiveSkin from '@/hooks/theme/useActiveSkin'
import type { TabBarItemId } from '@/types/core/appStore'

import {
	TAB_BAR_FLOAT_GAP,
	useCustomTabBarMetrics,
} from './CustomTabBarContext'

type BlurTargetRef = RefObject<ComponentRef<typeof View> | null>

const TAB_DEFS: Record<
	TabBarItemId,
	{ label: string; icon: string; skinKey: 'home' | 'library' | 'settings' }
> = {
	search: { label: '搜索', icon: 'magnify', skinKey: 'home' },
	library: { label: '音乐库', icon: 'bookshelf', skinKey: 'library' },
	my: { label: '我的', icon: 'account', skinKey: 'settings' },
}

/**
 * 弹簧参数对照 Kyant0/AndroidLiquidGlass 的 DampedDragAnimation：
 * - 指示器位移用欠阻尼，移动到位后会回弹一次（ζ≈0.59）
 * - 按压缩放跟随更快、几乎不晃（ζ≈0.72）
 * - 松手回落带一点过冲（ζ≈0.65）
 */
const SPRING_TRAVEL = { damping: 18, stiffness: 260, mass: 0.9 }
const SPRING_PRESS = { damping: 19, stiffness: 250, mass: 0.7 }
const SPRING_RELEASE = { damping: 16, stiffness: 220, mass: 0.7 }
const SPRING_LONG_PRESS = { damping: 18, stiffness: 200, mass: 0.7 }

/** 按下放大到 1.12 倍，长按再涨到 1.18 倍 */
const PRESS_SCALE = 1.12
const LONG_PRESS_SCALE = 1.18

/**
 * 悬浮底栏。原生底栏被 `NativeTabs hidden` 隐藏，这里用 router 切页，
 * 与平板端的 NavigationRail 是同一套思路。
 */
export default function FloatingTabBar({
	blurTarget,
}: {
	blurTarget: BlurTargetRef
}) {
	const metrics = useCustomTabBarMetrics()
	const segments = useSegments()

	if (!metrics.enabled) return null
	if (shouldHideNowPlayingBar(segments.join('/'))) return null

	return (
		<FloatingTabBarInner
			blurTarget={blurTarget}
			metrics={metrics}
		/>
	)
}

function FloatingTabBarInner({
	blurTarget,
	metrics,
}: {
	blurTarget: BlurTargetRef
	metrics: ReturnType<typeof useCustomTabBarMetrics>
}) {
	const insets = useSafeAreaInsets()
	const router = useRouter()
	const pathname = usePathname()
	const { colors, dark } = useTheme()

	const tabBarStyle = useAppStore((state) => state.settings.tabBarStyle)
	const blurIntensity = useAppStore(
		(state) => state.settings.tabBarBlurIntensity,
	)
	const tintOpacity = useAppStore((state) => state.settings.tabBarTintOpacity)
	const showLabels = useAppStore((state) => state.settings.tabBarShowLabels)
	const items = useAppStore((state) => state.settings.tabBarItems)

	const activeSkin = useActiveSkin()
	const activeSkinIndex = useSkinStore((state) => state.activeSkinIndex)
	const skinIcons = activeSkin?.skins[activeSkinIndex]?.tabBar.icons

	const [barWidth, setBarWidth] = useState(0)
	// BlurTargetView 的 ref 在首帧还没挂上，这时创建 BlurView 会拿到空目标导致原生崩溃。
	const [blurReady, setBlurReady] = useState(false)

	useEffect(() => {
		const frame = requestAnimationFrame(() => setBlurReady(true))

		return () => cancelAnimationFrame(frame)
	}, [])

	const visibleItems = useMemo(
		() =>
			(Array.isArray(items) ? items : []).filter(
				(item) => item?.visible && TAB_DEFS[item.id],
			),
		[items],
	)

	const routeId: TabBarItemId =
		pathname === '/'
			? 'search'
			: pathname.startsWith('/library')
				? 'library'
				: pathname === '/my'
					? 'my'
					: 'search'

	const rawIndex = visibleItems.findIndex((item) => item.id === routeId)
	const activeIndex = rawIndex >= 0 ? rawIndex : 0

	const libraryTab = /^\/library\/([^/]+)/.exec(pathname)?.[1] ?? '0'

	const itemWidth =
		barWidth > 16 ? (barWidth - 16) / Math.max(visibleItems.length, 1) : 0

	const itemWidthSV = useSharedValue(0)
	const pillX = useSharedValue(0)
	const targetX = useSharedValue(0)
	// 液态玻璃指示器：拖动状态、拖动速度、按压进度
	const dragging = useSharedValue(0)
	const dragVelocity = useSharedValue(0)
	const press = useSharedValue(0)
	const dragStartX = useSharedValue(0)
	const dragStartTouch = useSharedValue(0)

	useEffect(() => {
		itemWidthSV.value = itemWidth
	}, [itemWidth, itemWidthSV])

	// 首次拿到宽度时直接落位，避免从设置等二级页返回时指示器从第一个按钮滑过来
	const didInitPill = useRef(false)

	useEffect(() => {
		// 二级页（设置、全部统计等）不属于任何底栏 Tab，指示器保持原位，
		// 否则会先退回第一个按钮，返回时再滑到当前按钮。
		if (rawIndex < 0) return

		const next = activeIndex * itemWidth

		targetX.value = next

		if (!didInitPill.current && itemWidth > 0) {
			didInitPill.current = true
			pillX.value = next

			return
		}

		// 指示器用欠阻尼弹簧追目标，途中被拉长、到位再合拢
		pillX.value = withSpring(next, SPRING_TRAVEL)
	}, [activeIndex, itemWidth, pillX, rawIndex, targetX])

	const pillBaseRadius = (metrics.barHeight - 12) / 2

	const pillStyle = useAnimatedStyle(() => {
		const slot = itemWidthSV.value > 0 ? itemWidthSV.value : 1
		const distance = Math.abs(targetX.value - pillX.value)
		// 换页时位移越远，胶囊越像被拖着走；最大 18%，避免压到相邻项
		const travelStretch = Math.min(0.18, (distance / slot) * 0.4)
		// 拖动时按手指速度拉伸，松手回到普通状态
		const dragStretch = Math.min(0.16, Math.abs(dragVelocity.value) / 7000)
		const stretch = dragging.value === 1 ? dragStretch : travelStretch
		// 正数向右移动：右侧是前缘保持圆润，左侧拖尾收紧
		const direction =
			dragVelocity.value !== 0
				? Math.sign(dragVelocity.value)
				: Math.sign(targetX.value - pillX.value)
		const tail = Math.max(8, pillBaseRadius - stretch * 110)
		const radius =
			direction >= 0
				? {
						borderTopLeftRadius: tail,
						borderBottomLeftRadius: tail,
						borderTopRightRadius: pillBaseRadius,
						borderBottomRightRadius: pillBaseRadius,
					}
				: {
						borderTopLeftRadius: pillBaseRadius,
						borderBottomLeftRadius: pillBaseRadius,
						borderTopRightRadius: tail,
						borderBottomRightRadius: tail,
					}
		const pressScale = 1 + 0.06 * press.value

		return {
			opacity: itemWidthSV.value > 0 ? 1 : 0,
			...radius,
			transform: [
				{ translateX: pillX.value },
				{ scaleX: (1 + stretch * 0.9) * pressScale },
				{ scaleY: (1 - stretch * 0.35) * pressScale },
			],
		}
	})

	// 强度 0 时 dimezis 模糊半径非法，原生直接抛异常；这里降到「不渲染模糊」。
	const blurRadius = Math.max(0, Math.min(100, Math.round(blurIntensity)))
	const tintAlpha = Math.max(0.15, Math.min(0.9, tintOpacity))

	const isMono = tabBarStyle === 'floating'
	// 纯白主题也走玻璃层：底栏本身是灰色半透明玻璃，选中项才是白色玻璃胶囊
	const isGlass = tabBarStyle === 'glass' || isMono
	// 弹窗（Portal 上层独立窗口）打开时模糊目标被遮住，会糊出黑块，先关掉
	const modalOpen = useModalStore((state: { modals: unknown[] }) => state.modals.length > 0)
	// 定时关闭弹窗打开时连底栏一起隐藏，弹窗只和播放页背景打交道
	const sleepTimerOpen = useModalStore((state: { modals: { key: string }[] }) =>
		state.modals.some((m) => m.key === 'SleepTimer'),
	)
	const showBlur = isGlass && blurReady && blurRadius > 0 && !modalOpen

	const tokens = useMemo(() => {
		if (isMono) {
			return {
				// 白色页面上必须把底栏压深，否则白色玻璃按钮和底栏糊成一片
				background: dark
					? `rgba(32, 32, 36, ${showBlur ? 0.62 : 0.78})`
					: `rgba(120, 120, 128, ${showBlur ? 0.24 : 0.3})`,
				border: dark ? 'rgba(255, 255, 255, 0.18)' : 'rgba(0, 0, 0, 0.08)',
				shadowOpacity: 0.12,
				elevation: 8,
				icon: colors.onSurface,
				iconMuted: colors.onSurfaceVariant,
				pill: 'transparent',
				sheen: dark
					? (['rgba(255, 255, 255, 0.16)', 'rgba(255, 255, 255, 0.02)'] as [
							string,
							string,
						])
					: (['rgba(255, 255, 255, 0.22)', 'rgba(255, 255, 255, 0.02)'] as [
							string,
							string,
						]),
			}
		}

		return {
			background: isGlass
				? dark
					? `rgba(20, 20, 22, ${showBlur ? tintAlpha : Math.max(0.7, tintAlpha)})`
					: `rgba(255, 255, 255, ${showBlur ? tintAlpha : Math.max(0.7, tintAlpha)})`
				: colors.elevation.level2,
			border: dark ? 'rgba(255, 255, 255, 0.22)' : 'rgba(0, 0, 0, 0.06)',
			shadowOpacity: 0.18,
			elevation: 12,
			icon: colors.onSurface,
			iconMuted: colors.onSurfaceVariant,
			pill:
				tabBarStyle === 'glass'
					? dark
						? 'rgba(255, 255, 255, 0.16)'
						: 'rgba(255, 255, 255, 0.55)'
					: colors.secondaryContainer,
			sheen: dark
				? (['rgba(255, 255, 255, 0.18)', 'rgba(255, 255, 255, 0.03)'] as [
						string,
						string,
					])
				: (['rgba(255, 255, 255, 0.55)', 'rgba(255, 255, 255, 0.08)'] as [
						string,
						string,
					]),
		}
	}, [isMono, isGlass, showBlur, tintAlpha, dark, colors])

	const snapToIndex = (index: number) => {
		const item = visibleItems[index]

		if (!item) return

		go(item.id)
	}

	const maxPillX = Math.max(0, (visibleItems.length - 1) * itemWidth)

	const dragGesture = useMemo(
		() =>
			Gesture.Pan()
				// 只抢水平拖动，纵向留给页面滚动
				.activeOffsetX([-10, 10])
				.failOffsetY([-18, 18])
				.onBegin(() => {
					press.value = withSpring(1, SPRING_PRESS)
				})
				.onStart((event) => {
					dragging.value = 1
					dragVelocity.value = 0
					dragStartX.value = pillX.value
					dragStartTouch.value = event.x
				})
				.onUpdate((event) => {
					dragVelocity.value = event.velocityX
					const next = dragStartX.value + (event.x - dragStartTouch.value)
					pillX.value = Math.max(0, Math.min(maxPillX, next))
				})
				.onEnd(() => {
					const count = visibleItems.length
					const index = Math.max(
						0,
						Math.min(
							count - 1,
							Math.round(pillX.value / Math.max(itemWidth, 1)),
						),
					)
					const nextX = index * itemWidth
					targetX.value = nextX
					pillX.value = withSpring(nextX, SPRING_TRAVEL)
					dragging.value = 0
					dragVelocity.value = 0
					runOnJS(snapToIndex)(index)
				})
				.onFinalize(() => {
					press.value = withSpring(0, SPRING_RELEASE)
					dragging.value = 0
					dragVelocity.value = 0
				}),
		[
			dragStartTouch,
			dragStartX,
			dragVelocity,
			dragging,
			itemWidth,
			maxPillX,
			pillX,
			press,
			snapToIndex,
			targetX,
			visibleItems.length,
		],
	)

	function go(id: TabBarItemId) {
		try {
			if (router.canDismiss()) router.dismissAll()

			if (id === 'library') {
				router.navigate(`/library/${libraryTab}` as never)
				return
			}

			router.navigate((id === 'search' ? '/' : '/my') as never)
		} catch {
			// 导航状态异常时宁可不动，也不要让底栏点击把整个应用带崩。
		}
	}

	if (visibleItems.length === 0) return null
	if (sleepTimerOpen) return null

	return (
		<RNView
			pointerEvents='box-none'
			style={[
				styles.container,
				{
					left: metrics.margin,
					right: metrics.margin,
					bottom: insets.bottom + TAB_BAR_FLOAT_GAP,
				},
			]}
		>
			<RNView
				accessibilityRole='tablist'
				style={[
					styles.bar,
					{
						height: metrics.barHeight,
						borderRadius: metrics.radius,
						backgroundColor: tokens.background,
						shadowOpacity: tokens.shadowOpacity,
						elevation: tokens.elevation,
					},
				]}
			>
				{/* 模糊与高光层，单独裁剪，避免把描边和阴影一起裁掉 */}
				<RNView
					pointerEvents='none'
					style={[
						StyleSheet.absoluteFill,
						{ borderRadius: metrics.radius, overflow: 'hidden' },
					]}
				>
					{showBlur && (
						<BlurView
							blurTarget={blurTarget}
							// Android 12+ 走 RenderEffect，滚动时不必每帧截位图，更跟手。
							blurMethod='dimezisBlurViewSdk31Plus'
							intensity={blurRadius}
							tint={dark ? 'dark' : 'light'}
							style={StyleSheet.absoluteFill}
						/>
					)}
					{tokens.sheen && (
						<LinearGradient
							colors={tokens.sheen}
							start={{ x: 0, y: 0 }}
							end={{ x: 1, y: 1 }}
							style={StyleSheet.absoluteFill}
						/>
					)}
				</RNView>

				<GestureDetector gesture={dragGesture}>
					<RNView
						style={styles.row}
						onLayout={(event) => setBarWidth(event.nativeEvent.layout.width)}
					>
						{itemWidth > 0 && rawIndex >= 0 && (
							<Animated.View
								pointerEvents='none'
								style={[
									styles.pill,
									{
										width: itemWidth,
										backgroundColor: 'transparent',
										borderWidth: 1,
										borderColor: dark
											? 'rgba(255, 255, 255, 0.28)'
											: isMono
												? 'rgba(0, 0, 0, 0.12)'
												: 'rgba(60, 60, 67, 0.22)',
										shadowColor: '#000000',
										shadowOpacity: 0.1,
										shadowRadius: 5,
										shadowOffset: { width: 0, height: 2 },
										elevation: 3,
									},
									pillStyle,
								]}
							>
								{isGlass && (
									<>
										{/* 透镜层：直接对底栏上方的真实内容再模糊一次，形成玻璃厚度感 */}
										{showBlur && (
											<BlurView
												blurTarget={blurTarget}
												blurMethod='dimezisBlurViewSdk31Plus'
												intensity={Math.min(60, Math.max(16, blurRadius))}
												tint={dark ? 'dark' : 'light'}
												style={StyleSheet.absoluteFill}
											/>
										)}
										<RNView
											style={[
												StyleSheet.absoluteFill,
												{
													backgroundColor: dark
														? 'rgba(255, 255, 255, 0.08)'
														: isMono
															? 'rgba(255, 255, 255, 0.55)'
															: 'rgba(255, 255, 255, 0.16)',
												},
											]}
										/>
										<LinearGradient
											colors={
												dark
													? ([
															'rgba(255, 255, 255, 0.34)',
															'rgba(255, 255, 255, 0.02)',
														] as [string, string])
													: ([
															'rgba(255, 255, 255, 0.9)',
															'rgba(255, 255, 255, 0.04)',
														] as [string, string])
											}
											start={{ x: 0.1, y: 0 }}
											end={{ x: 0.65, y: 1 }}
											style={StyleSheet.absoluteFill}
										/>
										<LinearGradient
											colors={[
												'rgba(0, 0, 0, 0)',
												dark ? 'rgba(0, 0, 0, 0.18)' : 'rgba(0, 0, 0, 0.05)',
											]}
											start={{ x: 0.5, y: 0.55 }}
											end={{ x: 0.5, y: 1 }}
											style={StyleSheet.absoluteFill}
										/>
										<RNView style={styles.pillTopLight} />
									</>
								)}
							</Animated.View>
						)}

						{visibleItems.map((item) => {
							const def = TAB_DEFS[item.id]
							const skin = skinIcons?.[def.skinKey]

							return (
								<TabButton
									key={item.id}
									id={item.id}
									label={def.label}
									icon={def.icon}
									selected={item.id === routeId}
									skinIcon={skin}
									tint={tokens.icon}
									tintMuted={tokens.iconMuted}
									showLabel={showLabels}
									onPress={() => go(item.id)}
								/>
							)
						})}
					</RNView>
				</GestureDetector>

				<RNView
					pointerEvents='none'
					style={[
						StyleSheet.absoluteFill,
						{
							borderRadius: metrics.radius,
							borderWidth: StyleSheet.hairlineWidth,
							borderColor: tokens.border,
						},
					]}
				/>
			</RNView>
		</RNView>
	)
}

const TabButton = memo(function TabButton({
	icon,
	id,
	label,
	onPress,
	selected,
	showLabel,
	skinIcon,
	tint,
	tintMuted,
}: {
	icon: string
	id: TabBarItemId
	label: string
	onPress: () => void
	selected: boolean
	showLabel: boolean
	skinIcon?: { default: string | null; selected: string | null }
	tint: string
	tintMuted: string
}) {
	const scale = useSharedValue(1)

	const animatedStyle = useAnimatedStyle(() => ({
		transform: [{ scale: scale.value }],
	}))

	return (
		<Pressable
			accessibilityRole='tab'
			accessibilityState={{ selected }}
			accessibilityLabel={label}
			testID={`glass-tab-${id}`}
			style={styles.item}
			onPressIn={() => {
				scale.value = withSpring(PRESS_SCALE, SPRING_PRESS)
			}}
			onLongPress={() => {
				scale.value = withSpring(LONG_PRESS_SCALE, SPRING_LONG_PRESS)
			}}
			onPressOut={() => {
				scale.value = withSpring(1, SPRING_RELEASE)
			}}
			onPress={onPress}
		>
			<Animated.View style={[styles.itemInner, animatedStyle]}>
				{skinIcon?.default ? (
					<Image
						source={{
							uri: selected
								? (skinIcon.selected ?? skinIcon.default)
								: skinIcon.default,
						}}
						style={styles.skinIcon}
						contentFit='contain'
					/>
				) : (
					<Icon
						source={icon}
						size={24}
						color={selected ? tint : tintMuted}
					/>
				)}
				{showLabel && (
					<Text
						variant='labelSmall'
						numberOfLines={1}
						style={{
							color: selected ? tint : tintMuted,
							fontWeight: selected ? '600' : '400',
						}}
					>
						{label}
					</Text>
				)}
			</Animated.View>
		</Pressable>
	)
})

const styles = StyleSheet.create({
	container: {
		position: 'absolute',
		zIndex: 30,
	},
	bar: {
		shadowColor: '#000000',
		shadowRadius: 24,
		shadowOffset: { width: 0, height: 8 },
	},
	row: {
		flex: 1,
		flexDirection: 'row',
		alignItems: 'center',
		paddingHorizontal: 8,
	},
	item: {
		flex: 1,
		height: '100%',
		alignItems: 'center',
		justifyContent: 'center',
	},
	itemInner: {
		alignItems: 'center',
		justifyContent: 'center',
		gap: 2,
	},
	skinIcon: {
		width: 24,
		height: 24,
	},
	pill: {
		position: 'absolute',
		left: 8,
		top: 6,
		bottom: 6,
		borderRadius: 999,
		overflow: 'hidden',
	},
	pillTopLight: {
		position: 'absolute',
		top: 1,
		left: 16,
		right: 16,
		height: 1,
		borderRadius: 1,
		backgroundColor: 'rgba(255, 255, 255, 0.9)',
	},
})
