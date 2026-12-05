import { BlurView } from 'expo-blur'
import * as Haptics from 'expo-haptics'
import { Image } from 'expo-image'
import { LinearGradient } from 'expo-linear-gradient'
import { usePathname, useRouter, useSegments } from 'expo-router'
import { memo, useEffect, useMemo, useState } from 'react'
import type { ComponentRef, RefObject } from 'react'
import { Pressable, StyleSheet, View as RNView, type View } from 'react-native'
import { Icon, Text, useTheme } from 'react-native-paper'
import Animated, {
	useAnimatedStyle,
	useSharedValue,
	withSpring,
} from 'react-native-reanimated'
import { useSafeAreaInsets } from 'react-native-safe-area-context'

import useAppStore from '@/hooks/stores/useAppStore'
import { shouldHideNowPlayingBar } from '@/hooks/stores/nowPlayingBarStore'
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

/** 按下放大到 1.2 倍，长按再涨到 1.28 倍 */
const PRESS_SCALE = 1.2
const LONG_PRESS_SCALE = 1.28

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
	const pureWhiteBackground = useAppStore(
		(state) => state.settings.pureWhiteBackground,
	)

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

	useEffect(() => {
		itemWidthSV.value = itemWidth
	}, [itemWidth, itemWidthSV])

	useEffect(() => {
		const next = activeIndex * itemWidth

		targetX.value = next
		// 指示器用欠阻尼弹簧追目标，途中被拉长、到位再合拢
		pillX.value = withSpring(next, SPRING_TRAVEL)
	}, [activeIndex, itemWidth, pillX, targetX])

	const pillStyle = useAnimatedStyle(() => {
		const slot = itemWidthSV.value > 0 ? itemWidthSV.value : 1
		const distance = Math.abs(targetX.value - pillX.value)
		// 位移越远，胶囊越像被拖着走；最大 18%，避免压到相邻项
		const stretch = Math.min(0.18, (distance / slot) * 0.4)

		return {
			opacity: itemWidthSV.value > 0 ? 1 : 0,
			transform: [{ translateX: pillX.value }, { scaleX: 1 + stretch }],
		}
	})

	// 强度 0 时 dimezis 模糊半径非法，原生直接抛异常；这里降到「不渲染模糊」。
	const blurRadius = Math.max(0, Math.min(100, Math.round(blurIntensity)))
	const tintAlpha = Math.max(0.15, Math.min(0.9, tintOpacity))

	const isMono = pureWhiteBackground
	const isGlass = tabBarStyle === 'glass' && !isMono
	const showBlur = isGlass && blurReady && blurRadius > 0

	const tokens = useMemo(() => {
		if (isMono) {
			return {
				background: '#FFFFFF',
				border: '#000000',
				shadowOpacity: 0,
				elevation: 0,
				icon: colors.onSurface,
				iconMuted: colors.onSurfaceVariant,
				pill: 'rgba(0, 0, 0, 0.06)',
				sheen: null as null | [string, string],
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

	const go = (id: TabBarItemId) => {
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
									backgroundColor: tokens.pill,
								},
								pillStyle,
							]}
						/>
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
				void Haptics.selectionAsync().catch(() => undefined)
			}}
			onLongPress={() => {
				scale.value = withSpring(LONG_PRESS_SCALE, SPRING_LONG_PRESS)
				void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light).catch(
					() => undefined,
				)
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
	},
})
