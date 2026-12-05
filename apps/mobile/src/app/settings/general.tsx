import { useRouter } from 'expo-router'
import { useSyncExternalStore } from 'react'
import { ScrollView, StyleSheet, View } from 'react-native'
import { Appbar, Text, useTheme } from 'react-native-paper'
import { useSafeAreaInsets } from 'react-native-safe-area-context'

import { MenuView } from '@/components/common/FunctionalMenu'
import IconButton from '@/components/common/IconButton'
import SettingsSectionTitle from '@/components/common/SettingsSectionTitle'
import UniversalSwitch from '@/components/common/UniversalSwitch'
import { useSettingsSplit } from '@/components/layout/SettingsNavigation'
import useCurrentTrack from '@/hooks/player/useCurrentTrack'
import useAppStore from '@/hooks/stores/useAppStore'
import { useMenuActions } from '@/hooks/ui/useMenuActions'
import {
	getStartupScreen,
	setStartupScreen as persistStartupScreen,
	subscribeStartupScreen,
} from '@/utils/startup-screen'

function setStartupScreen(screen: 'home' | 'library') {
	persistStartupScreen(screen)
}

export default function GeneralSettingsPage() {
	const router = useRouter()
	const split = useSettingsSplit()
	const colors = useTheme().colors
	const insets = useSafeAreaInsets()
	const haveTrack = useCurrentTrack()

	const expandMultiPageOnSync = useAppStore(
		(state) => state.settings.expandMultiPageOnSync,
	)

	const startupScreen = useSyncExternalStore(
		subscribeStartupScreen,
		getStartupScreen,
	)

	const menuActions = useMenuActions([
		{
			title: '搜索',
			state: startupScreen === 'home' ? 'on' : 'off',
			onPress: () => setStartupScreen('home'),
		},
		{
			title: '音乐库',
			state: startupScreen === 'library' ? 'on' : 'off',
			onPress: () => setStartupScreen('library'),
		},
	])

	return (
		<View style={[styles.container, { backgroundColor: colors.background }]}>
			<Appbar.Header>
				{!split && <Appbar.BackAction onPress={() => router.back()} />}
				<Appbar.Content title='通用设置' />
			</Appbar.Header>
			<ScrollView
				style={styles.scrollView}
				contentContainerStyle={[
					styles.scrollContent,
					{ paddingBottom: insets.bottom + (haveTrack ? 70 + 20 : 20) },
				]}
			>
				<SettingsSectionTitle
					title='启动'
					first
				/>
				<View style={styles.settingRow}>
					<Text>启动时进入</Text>
					<MenuView {...menuActions}>
						<IconButton
							icon='chevron-down'
							size={20}
						/>
					</MenuView>
				</View>

				<SettingsSectionTitle title='歌单同步' />
				<View style={styles.settingRow}>
					<View style={styles.settingTextContainer}>
						<Text>同步时展开分 P 视频</Text>
						<Text
							variant='bodySmall'
							style={{ color: colors.onSurfaceVariant }}
						>
							同步 Bilibili 收藏夹 / 合集时，把分 P 视频展开为独立曲目
						</Text>
					</View>
					<UniversalSwitch
						value={expandMultiPageOnSync ?? false}
						onValueChange={(value) =>
							// 使用 setSettings 方法会跳转到「2025-08-05 播放」的页面？but why？只能先使用 setState
							useAppStore.setState((state) => {
								state.settings.expandMultiPageOnSync = value

								return state
							})
						}
					/>
				</View>
			</ScrollView>
		</View>
	)
}

const styles = StyleSheet.create({
	container: {
		flex: 1,
	},
	scrollView: {
		flex: 1,
	},
	scrollContent: {
		paddingHorizontal: 16,
		paddingTop: 8,
	},
	settingRow: {
		minHeight: 56,
		flexDirection: 'row',
		alignItems: 'center',
		justifyContent: 'space-between',
	},
	settingTextContainer: {
		flex: 1,
		gap: 2,
	},
})
