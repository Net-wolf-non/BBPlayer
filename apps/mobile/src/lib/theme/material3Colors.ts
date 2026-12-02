import { Color } from 'expo-router'
import type { ColorSchemeName } from 'react-native'
import { MD3DarkTheme, MD3LightTheme } from 'react-native-paper'
import type { MD3Colors } from 'react-native-paper/lib/typescript/types'

/**
 * 白底黑字（墨水屏）配色。
 *
 * 与旧版「纯白背景」的区别：旧版只把 4 个背景字段刷白，正文仍是 #1D1B20、
 * 强调色仍是紫色，实际观感是「白底灰字 + 彩色控件」。这里补全整套灰阶：
 *
 * - 正文纯黑、次要信息 #3D3D3D，白底对比度分别为 21:1 与 10.8:1
 * - 强调色（选中态、进度条、开关）统一为纯黑
 * - 灰阶承担层次：surfaceVariant / primaryContainer / secondaryContainer
 * - 语义色按常规保留（错误仍是红），避免删除类操作失去警示
 */
export function buildPureWhitePaperColors(): MD3Colors {
	return {
		...MD3LightTheme.colors,

		// 底色
		background: '#FFFFFF',
		surface: '#FFFFFF',
		surfaceVariant: '#F5F5F5',
		surfaceDisabled: '#EDEDED',
		onSurfaceDisabled: '#9E9E9E',

		// 文字
		onBackground: '#000000',
		onSurface: '#000000',
		onSurfaceVariant: '#3D3D3D',

		// 强调
		primary: '#000000',
		onPrimary: '#FFFFFF',
		primaryContainer: '#E8E8E8',
		onPrimaryContainer: '#000000',
		secondary: '#000000',
		onSecondary: '#FFFFFF',
		secondaryContainer: '#E0E0E0',
		onSecondaryContainer: '#000000',
		tertiary: '#000000',
		onTertiary: '#FFFFFF',
		tertiaryContainer: '#EFEFEF',
		onTertiaryContainer: '#000000',

		// 描边
		outline: '#000000',
		outlineVariant: '#D6D6D6',

		// 反色（Toast / Snackbar）
		inverseSurface: '#000000',
		inverseOnSurface: '#FFFFFF',
		inversePrimary: '#FFFFFF',

		// 语义色：保留常规红，仅调淡容器避免白底刺眼
		error: '#B3261E',
		onError: '#FFFFFF',
		errorContainer: '#F2DEDC',
		onErrorContainer: '#410E0B',

		shadow: '#000000',
		scrim: '#000000',
		backdrop: 'rgba(0, 0, 0, 0.4)',

<<<<<<< HEAD
		// 层次全部交给描边与灰阶，elevation 不再加白
=======
		// 层次交给描边与极浅灰阶：背景保持纯白，容器用 2~3 级灰差拉开。
>>>>>>> 9cdd9d2 (feat(mobile): 悬浮液态玻璃底栏 + 底栏设置页)
		elevation: {
			level0: 'transparent',
			level1: '#FBFBFB',
			level2: '#F6F6F6',
			level3: '#F1F1F1',
			level4: '#EDEDED',
			level5: '#E9E9E9',
		},
	}
}

/**
 * Build a React Native Paper MD3Colors object from Expo Router's dynamic Material 3 colors.
 */
export function buildMaterial3PaperColors(
	colorScheme: ColorSchemeName,
): MD3Colors {
	const d = Color.android.dynamic

	const fallback =
		colorScheme === 'dark' ? MD3DarkTheme.colors : MD3LightTheme.colors

	return {
		primary: (d.primary as string) ?? fallback.primary,
		primaryContainer:
			(d.primaryContainer as string) ?? fallback.primaryContainer,
		secondary: (d.secondary as string) ?? fallback.secondary,
		secondaryContainer:
			(d.secondaryContainer as string) ?? fallback.secondaryContainer,
		tertiary: (d.tertiary as string) ?? fallback.tertiary,
		tertiaryContainer:
			(d.tertiaryContainer as string) ?? fallback.tertiaryContainer,
		surface: (d.surface as string) ?? fallback.surface,
		surfaceVariant: (d.surfaceVariant as string) ?? fallback.surfaceVariant,
		background: (d.background as string) ?? fallback.background,
		error: (d.error as string) ?? fallback.error,
		errorContainer: (d.errorContainer as string) ?? fallback.errorContainer,
		onPrimary: (d.onPrimary as string) ?? fallback.onPrimary,
		onPrimaryContainer:
			(d.onPrimaryContainer as string) ?? fallback.onPrimaryContainer,
		onSecondary: (d.onSecondary as string) ?? fallback.onSecondary,
		onSecondaryContainer:
			(d.onSecondaryContainer as string) ?? fallback.onSecondaryContainer,
		onTertiary: (d.onTertiary as string) ?? fallback.onTertiary,
		onTertiaryContainer:
			(d.onTertiaryContainer as string) ?? fallback.onTertiaryContainer,
		onSurface: (d.onSurface as string) ?? fallback.onSurface,
		onSurfaceVariant:
			(d.onSurfaceVariant as string) ?? fallback.onSurfaceVariant,
		onError: (d.onError as string) ?? fallback.onError,
		onErrorContainer:
			(d.onErrorContainer as string) ?? fallback.onErrorContainer,
		onBackground: (d.onBackground as string) ?? fallback.onBackground,
		outline: (d.outline as string) ?? fallback.outline,
		outlineVariant: (d.outlineVariant as string) ?? fallback.outlineVariant,
		// Renamed in Expo Router: surfaceInverse → inverseSurface
		inverseSurface: (d.surfaceInverse as string) ?? fallback.inverseSurface,
		inverseOnSurface:
			(d.onSurfaceInverse as string) ?? fallback.inverseOnSurface,
		inversePrimary: (d.primaryInverse as string) ?? fallback.inversePrimary,
		shadow: fallback.shadow,
		scrim: fallback.scrim,
		// Not available from Expo Router dynamic colors — use Paper defaults
		surfaceDisabled: fallback.surfaceDisabled,
		onSurfaceDisabled: fallback.onSurfaceDisabled,
		backdrop: fallback.backdrop,
		elevation: fallback.elevation,
	}
}
