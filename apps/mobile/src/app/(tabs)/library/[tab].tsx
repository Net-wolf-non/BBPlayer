import Icon from '@react-native-vector-icons/material-design-icons'
import { useLocalSearchParams, useRouter } from 'expo-router'
import { useEffect, useState, useTransition } from 'react'
import { StyleSheet, View } from 'react-native'
import { Text, useTheme } from 'react-native-paper'
import { useSafeAreaInsets } from 'react-native-safe-area-context'
import { SceneMap, TabBar, TabView } from 'react-native-tab-view'

import NativeTabPage from '@/components/NativeTabPage'
import SkinAppbarBackground from '@/components/navigation/SkinAppbarBackground'
import FavoriteFolderListComponent from '@/features/library/favorite/FavoriteFolderList'
import LocalPlaylistListComponent from '@/features/library/local/LocalPlaylistList'
import { YearInReviewBanner } from '@/features/yearInReview/YearInReviewBanner'
import useSkinForegroundColor from '@/hooks/theme/useSkinForegroundColor'
import { useResponsiveLayout } from '@/hooks/ui/useResponsiveLayout'
import { markPerfInteractive } from '@/lib/performance'

const renderScene = SceneMap({
	local: LocalPlaylistListComponent,
	download: () => null,
	favorite: FavoriteFolderListComponent,
})

const routes = [
	{ key: 'local', title: '播放列表', testID: 'library-tab-local' },
	{ key: 'download', title: '下载', testID: 'library-tab-download' },
	{ key: 'favorite', title: '收藏夹' },
]

export enum Tabs {
	Local = 0,
	Download = 1,
	Favorite = 2,
}

function LibraryContent() {
	const [index, setIndex] = useState(Tabs.Local)
	const router = useRouter()
	const [_, startTransition] = useTransition()
	const insets = useSafeAreaInsets()
	const { width, fontScale } = useResponsiveLayout()
	const tabWidth = Math.max(width / routes.length, 80 * fontScale)
	const colors = useTheme().colors
	const headerForegroundColor = useSkinForegroundColor()
	const { tab } = useLocalSearchParams<{ tab: string }>()

	useEffect(() => {
		void markPerfInteractive()
	}, [])

	// 仅在路由参数变化时定位分页，返回音乐库时保留用户当前选择。
	useEffect(() => {
		if (tab === undefined) return
		const numTab = Number(tab)

		if (!Number.isInteger(numTab) || numTab < 0 || numTab >= routes.length)
			return
		startTransition(() => {
			setIndex(numTab)
		})
	}, [tab, startTransition])

	return (
		<View style={[styles.container, { backgroundColor: colors.background }]}>
			<SkinAppbarBackground height={insets.top + 100} />
			<View
				style={{
					paddingBottom: 0,
					flex: 1,
					paddingTop: insets.top + 8,
				}}
			>
				<View style={[styles.header]}>
					<Text
						variant='headlineSmall'
						style={[styles.title, { color: headerForegroundColor }]}
					>
						音乐库
					</Text>
				</View>
				<View style={styles.banner}>
					<YearInReviewBanner screen='library' />
				</View>
				<TabView
					style={[styles.tabView, { backgroundColor: 'transparent' }]}
					navigationState={{ index, routes }}
					renderScene={renderScene}
					// 只渲染当前子页，其余子页首次切换过去时才渲染，避免首屏同时挂载 4 个列表
					lazy
					renderTabBar={(props) => (
						<TabBar
							scrollEnabled={tabWidth * routes.length > width}
							tabStyle={{ width: tabWidth, paddingHorizontal: 4 }}
							style={{
								backgroundColor: 'transparent',
								marginBottom: 8,
								marginTop: 8,
							}}
							indicatorStyle={{ backgroundColor: colors.onSecondaryContainer }}
							activeColor={colors.onSecondaryContainer}
							inactiveColor={colors.onSurface}
							{...props}
						/>
					)}
					swipeEnabled={false}
					onIndexChange={(i) => {
						// 「下载」在音乐库里只作为入口，点击后打开完整的下载管理页。
						if (i === Tabs.Download) {
							router.navigate('/downloaded')

							return
						}
						startTransition(() => {
							setIndex(i)
						})
					}}
					commonOptions={{
						label: ({ labelText, color, style }) => (
							<Text
								numberOfLines={1}
								style={[style, { color }]}
							>
								{labelText}
							</Text>
						),
					}}
					options={{
						favorite: {
							icon: ({ focused, color, size }) => (
								<Icon
									name={
										focused ? 'star-box-multiple' : 'star-box-multiple-outline'
									}
									size={size}
									color={color}
								/>
							),
						},
						download: {
							icon: ({ focused, color, size }) => (
								<Icon
									name={focused ? 'download-box' : 'download-box-outline'}
									size={size}
									color={color}
								/>
							),
						},
						local: {
							icon: ({ focused, color, size }) => (
								<Icon
									name={focused ? 'list-box' : 'list-box-outline'}
									size={size}
									color={color}
								/>
							),
						},
					}}
				/>
			</View>
		</View>
	)
}

const styles = StyleSheet.create({
	container: {
		flex: 1,
	},
	banner: {
		marginHorizontal: 16,
	},
	header: {
		flexDirection: 'row',
		alignItems: 'center',
		minHeight: 56,
		marginHorizontal: 16,
		justifyContent: 'space-between',
	},
	title: {
		fontWeight: 'bold',
	},
	tabView: {
		flex: 1,
	},
})

export default function Library() {
	return (
		<NativeTabPage name='(tabs)/library/[tab]'>
			<LibraryContent />
		</NativeTabPage>
	)
}
