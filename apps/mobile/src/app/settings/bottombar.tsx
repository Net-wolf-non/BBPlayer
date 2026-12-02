import { SegmentedControl } from '@expo/ui/community/segmented-control'
import { Slider } from '@expo/ui/community/slider'
import { useRouter } from 'expo-router'
import { ScrollView, StyleSheet, View } from 'react-native'
import {
	Appbar,
	Button,
	Icon,
	IconButton,
	Text,
	useTheme,
} from 'react-native-paper'
import { useSafeAreaInsets } from 'react-native-safe-area-context'

import SettingsSectionTitle from '@/components/common/SettingsSectionTitle'
import UniversalSwitch from '@/components/common/UniversalSwitch'
import { useSettingsSplit } from '@/components/layout/SettingsNavigation'
import { TAB_BAR_HEIGHT } from '@/components/navigation/CustomTabBarContext'
import useAppStore from '@/hooks/stores/useAppStore'
import { useResponsiveLayout } from '@/hooks/ui/useResponsiveLayout'
import type { TabBarItemId, TabBarStyle } from '@/types/core/appStore'

const STYLE_OPTIONS: TabBarStyle[] = ['glass', 'floating', 'native']
const STYLE_LABELS = ['液态玻璃', '悬浮纯色', '系统原生']

const ITEM_LABELS: Record<TabBarItemId, string> = {
	search: '搜索',
	library: '音乐库',
	my: '我的',
}

const ITEM_ICONS: Record<TabBarItemId, string> = {
	search: 'magnify',
	library: 'bookshelf',
	my: 'account',
}

const DEFAULTS = {
	tabBarStyle: 'glass' as TabBarStyle,
	tabBarBlurIntensity: 70,
	tabBarTintOpacity: 0.35,
	tabBarCornerRadius: 32,
	tabBarMargin: 16,
	tabBarShowLabels: true,
}

export default function BottomBarSettingsPage() {
	const router = useRouter()
	const split = useSettingsSplit()
	const colors = useTheme().colors
	const insets = useSafeAreaInsets()
	const { isTablet } = useResponsiveLayout()

	const settings = useAppStore((state) => state.settings)
	const setSettings = useAppStore((state) => state.setSettings)

	const isGlass = settings.tabBarStyle === 'glass'
	const isMono = settings.pureWhiteBackground

	const setStyle = (index: number) => {
		const next = STYLE_OPTIONS[index] ?? 'glass'
		setSettings({ tabBarStyle: next })
	}

	const moveItem = (index: number, direction: -1 | 1) => {
		const next = [...settings.tabBarItems]
		const target = index + direction

		if (target < 0 || target >= next.length) return

		const [moved] = next.splice(index, 1)

		next.splice(target, 0, moved)
		setSettings({ tabBarItems: next })
	}

	const toggleItem = (id: TabBarItemId, visible: boolean) => {
		const next = settings.tabBarItems.map((item) =>
			item.id === id ? { ...item, visible } : item,
		)

		// 至少保留两个入口，否则底栏失去意义
		if (next.filter((item) => item.visible).length < 2) return

		setSettings({ tabBarItems: next })
	}

	const reset = () => {
		setSettings({
			...DEFAULTS,
			tabBarItems: [
				{ id: 'search', visible: true },
				{ id: 'library', visible: true },
				{ id: 'my', visible: true },
			],
		})
	}

	return (
		<View style={[styles.container, { backgroundColor: colors.background }]}>
			<Appbar.Header>
				{!split && <Appbar.BackAction onPress={() => router.back()} />}
				<Appbar.Content title='底栏' />
			</Appbar.Header>

			<ScrollView
				style={styles.scrollView}
				contentContainerStyle={[
					styles.scrollContent,
					{ paddingBottom: insets.bottom + 24 },
				]}
			>
				{isTablet && (
					<Text
						variant='bodySmall'
						style={[styles.hint, { color: colors.onSurfaceVariant }]}
					>
						当前为宽屏，使用左侧导航栏，底栏设置暂不生效。
					</Text>
				)}

				<SettingsSectionTitle title='预览' first />
				<View
					style={[
						styles.previewStage,
						{
							backgroundColor: colors.surfaceVariant,
							borderColor: colors.outlineVariant,
						},
					]}
				>
					<View
						style={[
							styles.previewBar,
							{
								height: TAB_BAR_HEIGHT.labels,
								borderRadius: Math.min(
									settings.tabBarCornerRadius,
									TAB_BAR_HEIGHT.labels / 2,
								),
								marginHorizontal: settings.tabBarMargin / 2,
								backgroundColor: isMono
									? '#FFFFFF'
									: isGlass
										? colors.elevation.level3
										: colors.surface,
								borderColor: isMono ? '#000000' : colors.outlineVariant,
								borderWidth: StyleSheet.hairlineWidth,
							},
						]}
					>
						{settings.tabBarItems
							.filter((item) => item.visible)
							.map((item, index) => (
								<View
									key={item.id}
									style={styles.previewItem}
								>
									<Icon
										source={ITEM_ICONS[item.id]}
										size={22}
										color={
											index === 0
												? colors.onSurface
												: colors.onSurfaceVariant
										}
									/>
									{settings.tabBarShowLabels && (
										<Text
											variant='labelSmall'
											style={{
												color:
													index === 0
														? colors.onSurface
														: colors.onSurfaceVariant,
											}}
										>
											{ITEM_LABELS[item.id]}
										</Text>
									)}
								</View>
							))}
					</View>
				</View>

				<SettingsSectionTitle title='样式' />
				<View style={styles.block}>
					<SegmentedControl
						selectedIndex={Math.max(
							0,
							STYLE_OPTIONS.indexOf(settings.tabBarStyle),
						)}
						onChange={(event) => {
							setStyle(event.nativeEvent.selectedSegmentIndex)
						}}
						values={STYLE_LABELS}
					/>
				</View>

				{isGlass && !isMono && (
					<>
						<SettingsSectionTitle title='玻璃参数' />
						<SliderRow
							label='模糊强度'
							value={settings.tabBarBlurIntensity}
							minimumValue={0}
							maximumValue={100}
							onValueChange={(value) =>
								setSettings({ tabBarBlurIntensity: Math.round(value) })
							}
						/>
						<SliderRow
							label='底色不透明度'
							value={Math.round(settings.tabBarTintOpacity * 100)}
							minimumValue={20}
							maximumValue={90}
							onValueChange={(value) =>
								setSettings({ tabBarTintOpacity: Math.round(value) / 100 })
							}
						/>
					</>
				)}

				{(isGlass || settings.tabBarStyle === 'floating') && !isMono && (
					<>
						<SliderRow
							label='圆角'
							value={settings.tabBarCornerRadius}
							minimumValue={20}
							maximumValue={32}
							onValueChange={(value) =>
								setSettings({ tabBarCornerRadius: Math.round(value) })
							}
						/>
						<SliderRow
							label='悬浮间距'
							value={settings.tabBarMargin}
							minimumValue={8}
							maximumValue={24}
							onValueChange={(value) =>
								setSettings({ tabBarMargin: Math.round(value) })
							}
						/>
					</>
				)}

				<SettingsSectionTitle title='显示' />
				<View style={styles.settingRow}>
					<View style={styles.settingTextContainer}>
						<Text>显示文字标签</Text>
						<Text
							variant='bodySmall'
							style={{ color: colors.onSurfaceVariant }}
						>
							关闭后底栏更矮，只保留图标
						</Text>
					</View>
					<UniversalSwitch
						value={settings.tabBarShowLabels}
						onValueChange={(value) =>
							setSettings({ tabBarShowLabels: value })
						}
					/>
				</View>

				<SettingsSectionTitle title='项目' />
				{settings.tabBarItems.map((item, index) => (
					<View
						key={item.id}
						style={styles.itemRow}
					>
						<Icon
							source={ITEM_ICONS[item.id]}
							size={22}
							color={colors.onSurfaceVariant}
						/>
						<Text style={styles.itemLabel}>{ITEM_LABELS[item.id]}</Text>
						<IconButton
							icon='chevron-up'
							size={20}
							disabled={index === 0}
							onPress={() => moveItem(index, -1)}
						/>
						<IconButton
							icon='chevron-down'
							size={20}
							disabled={index === settings.tabBarItems.length - 1}
							onPress={() => moveItem(index, 1)}
						/>
						<UniversalSwitch
							value={item.visible}
							onValueChange={(value) => toggleItem(item.id, value)}
						/>
					</View>
				))}

				{isMono && (
					<Text
						variant='bodySmall'
						style={[styles.hint, { color: colors.onSurfaceVariant }]}
					>
						白底黑字模式下已关闭模糊、透明度与阴影，底栏固定为纯白实底 + 黑色描边。
					</Text>
				)}

				<Button
					mode='outlined'
					style={styles.resetButton}
					onPress={reset}
				>
					恢复默认
				</Button>
			</ScrollView>
		</View>
	)
}

function SliderRow({
	label,
	maximumValue,
	minimumValue,
	onValueChange,
	value,
}: {
	label: string
	maximumValue: number
	minimumValue: number
	onValueChange: (value: number) => void
	value: number
}) {
	const colors = useTheme().colors

	return (
		<View style={styles.sliderBlock}>
			<View style={styles.sliderHeader}>
				<Text variant='bodyMedium'>{label}</Text>
				<Text
					variant='bodySmall'
					style={{ color: colors.onSurfaceVariant }}
				>
					{value}
				</Text>
			</View>
			<Slider
				style={styles.slider}
				minimumValue={minimumValue}
				maximumValue={maximumValue}
				step={1}
				value={value}
				onValueChange={onValueChange}
			/>
		</View>
	)
}

const styles = StyleSheet.create({
	container: { flex: 1 },
	scrollView: { flex: 1 },
	scrollContent: { paddingHorizontal: 25 },
	hint: { marginTop: 12, lineHeight: 18 },
	block: { marginTop: 12 },
	previewStage: {
		marginTop: 12,
		paddingVertical: 18,
		borderRadius: 16,
		borderWidth: StyleSheet.hairlineWidth,
		justifyContent: 'flex-end',
	},
	previewBar: {
		flexDirection: 'row',
		alignItems: 'center',
		paddingHorizontal: 8,
	},
	previewItem: {
		flex: 1,
		alignItems: 'center',
		justifyContent: 'center',
		gap: 2,
	},
	sliderBlock: { marginTop: 16 },
	sliderHeader: {
		flexDirection: 'row',
		justifyContent: 'space-between',
		alignItems: 'center',
	},
	slider: { marginTop: 4 },
	settingRow: {
		flexDirection: 'row',
		alignItems: 'center',
		justifyContent: 'space-between',
		marginTop: 16,
	},
	settingTextContainer: { flex: 1, marginRight: 16 },
	itemRow: {
		flexDirection: 'row',
		alignItems: 'center',
		marginTop: 8,
	},
	itemLabel: { flex: 1, marginLeft: 12 },
	resetButton: { marginTop: 28 },
})
