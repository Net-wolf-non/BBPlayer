import type { PropsWithChildren } from 'react'
import { createContext, useContext, useMemo } from 'react'
import { useSafeAreaInsets } from 'react-native-safe-area-context'

import useAppStore from '@/hooks/stores/useAppStore'
import { NativeTabRailWidthContext } from '@/hooks/ui/useResponsiveLayout'

/** 悬浮底栏离屏幕底边的固定间距 */
export const TAB_BAR_FLOAT_GAP = 10
/** 显示文字 / 仅图标两种高度 */
export const TAB_BAR_HEIGHT = { labels: 64, icons: 56 } as const

export interface CustomTabBarMetrics {
	/** 当前是否由自绘底栏接管导航 */
	enabled: boolean
	/** 从屏幕底边算起，底栏占用的总高度（含安全区） */
	occupiedHeight: number
	barHeight: number
	margin: number
	radius: number
}

const EMPTY_METRICS: CustomTabBarMetrics = {
	enabled: false,
	occupiedHeight: 0,
	barHeight: 0,
	margin: 0,
	radius: 0,
}

export const CustomTabBarContext = createContext<CustomTabBarMetrics>(
	EMPTY_METRICS,
)

export function useCustomTabBarMetrics() {
	return useContext(CustomTabBarContext)
}

/**
 * 计算自绘底栏的尺寸并广播。
 *
 * 原生底栏被 `NativeTabs hidden` 隐藏后，NativeTabPage 里 `measureInWindow`
 * 量到的高度会变成 0，迷你播放条会压到底栏上。所以这里把「占用高度」直接
 * 提供给页面，替换掉原生测量结果。
 */
export function CustomTabBarProvider({ children }: PropsWithChildren) {
	const insets = useSafeAreaInsets()
	const railWidth = useContext(NativeTabRailWidthContext)

	const tabBarStyle = useAppStore((state) => state.settings.tabBarStyle)
	const showLabels = useAppStore((state) => state.settings.tabBarShowLabels)
	const margin = useAppStore((state) => state.settings.tabBarMargin)
	const radius = useAppStore((state) => state.settings.tabBarCornerRadius)

	const value = useMemo<CustomTabBarMetrics>(() => {
		// 宽屏用左侧 NavigationRail，不启用底部悬浮栏
		const enabled = tabBarStyle !== 'native' && railWidth === 0
		const barHeight = showLabels
			? TAB_BAR_HEIGHT.labels
			: TAB_BAR_HEIGHT.icons

		return {
			enabled,
			occupiedHeight: enabled
				? insets.bottom + TAB_BAR_FLOAT_GAP + barHeight
				: 0,
			barHeight,
			margin,
			radius,
		}
	}, [tabBarStyle, showLabels, margin, radius, railWidth, insets.bottom])

	return (
		<CustomTabBarContext.Provider value={value}>
			{children}
		</CustomTabBarContext.Provider>
	)
}
