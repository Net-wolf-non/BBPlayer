import { Image } from 'expo-image'
import { useRouter } from 'expo-router'
import { useEffect } from 'react'
import { ScrollView, StyleSheet, View } from 'react-native'
import { Touchable } from 'react-native-gesture-handler'
import { Icon, Text, useTheme } from 'react-native-paper'
import { useSafeAreaInsets } from 'react-native-safe-area-context'

import IconButton from '@/components/common/IconButton'
import NativeTabPage from '@/components/NativeTabPage'
import SkinAppbarBackground from '@/components/navigation/SkinAppbarBackground'
import ListeningRecordSection from '@/features/profile/ListeningRecordSection'
import useCurrentTrack from '@/hooks/player/useCurrentTrack'
import { usePersonalInformation } from '@/hooks/queries/bilibili/user'
import useAppStore from '@/hooks/stores/useAppStore'
import { useModalStore } from '@/hooks/stores/useModalStore'
import useSkinStore from '@/hooks/stores/useSkinStore'
import useActiveSkin from '@/hooks/theme/useActiveSkin'
import useSkinForegroundColor from '@/hooks/theme/useSkinForegroundColor'
import { useResponsiveLayout } from '@/hooks/ui/useResponsiveLayout'
import { markPerfInteractive } from '@/lib/performance'

function MyPageContent() {
	const { colors } = useTheme()
	const insets = useSafeAreaInsets()
	const { isTwoPane, isCompact: compact } = useResponsiveLayout()
	const router = useRouter()
	const haveTrack = useCurrentTrack()
	const hideStarPrompt = useAppStore((state) => state.settings.hideStarPrompt)
	const openModal = useModalStore((state) => state.open)

	const headerForegroundColor = useSkinForegroundColor()
	const hasCookie = useAppStore((state) => state.hasBilibiliCookie())
	const cachedProfile = useAppStore((state) => state.bilibiliUserInfo)
	const { data: personalInfo } = usePersonalInformation()
	const profile = hasCookie ? (personalInfo ?? cachedProfile) : undefined
	const activeSkin = useActiveSkin()
	const avatarFrameIndex = useSkinStore((state) => state.activeAvatarFrameIndex)
	const avatarFrame = activeSkin?.avatarFrames[avatarFrameIndex]
	useEffect(() => {
		void markPerfInteractive()
	}, [])

	const chevron = () => (
		<Icon
			source='chevron-right'
			size={24}
			color={colors.onSurfaceVariant}
		/>
	)

	return (
		<View style={[styles.container, { backgroundColor: colors.background }]}>
			<SkinAppbarBackground height={insets.top + 100} />
			<View
				style={[
					styles.header,
					compact && { paddingBottom: 4 },
					{
						paddingTop: insets.top + 8,
						// 标题行固定 56dp，与其他 Tab 页标题位置一致。
						minHeight: insets.top + 8 + 56 + (compact ? 4 : 12),
					},
				]}
			>
				<View style={styles.headerActions}>
					{!hideStarPrompt && (
						<IconButton
							icon='star-outline'
							accessibilityLabel='去 GitHub 点个 Star'
							iconColor={headerForegroundColor}
							onPress={() => openModal('StarPrompt', undefined)}
						/>
					)}
					<IconButton
						icon='cog-outline'
						accessibilityLabel='设置'
						testID='profile-settings'
						iconColor={headerForegroundColor}
						onPress={() => router.navigate('/settings')}
					/>
				</View>
			</View>
			<ScrollView
				contentContainerStyle={[
					styles.content,
					{ paddingBottom: haveTrack ? 86 : 24 },
				]}
				showsVerticalScrollIndicator={false}
			>
				<View
					style={{
						flexDirection: isTwoPane ? 'row' : 'column',
						gap: isTwoPane ? 32 : 0,
					}}
				>
					<View style={isTwoPane ? { width: 300 } : undefined}>
						<View style={styles.accounts}>
							<Touchable
								testID='my-bilibili-account'
								accessibilityRole='button'
								accessibilityLabel={
									hasCookie ? '管理 Bilibili 账号' : '登录 Bilibili 账号'
								}
								style={[styles.profile, compact && styles.compactProfile]}
								onPress={() => router.navigate('/settings/bilibili-account')}
							>
								<View
									style={[
										styles.avatarWrapper,
										compact && { width: 48, height: 48 },
									]}
								>
									<Image
										style={[
											styles.avatar,
											compact && { width: 48, height: 48, borderRadius: 24 },
										]}
										source={
											profile?.face
												? { uri: profile.face }
												: require('../../../assets/images/bilibili-default-avatar.jpg')
										}
										cachePolicy='disk'
									/>
									{avatarFrame && (
										<Image
											source={avatarFrame}
											style={[
												styles.avatarFrame,
												compact && { width: 64, height: 64 },
											]}
											contentFit='contain'
											cachePolicy='memory-disk'
										/>
									)}
								</View>
								<View style={[styles.profileText, compact && { gap: 2 }]}>
									<Text
										variant={compact ? 'titleMedium' : 'titleLarge'}
										style={styles.bold}
										numberOfLines={1}
									>
										{hasCookie
											? (profile?.name ?? 'Bilibili 用户')
											: '登录 Bilibili'}
									</Text>
									<Text
										variant='bodyMedium'
										style={{ color: colors.onSurfaceVariant }}
									>
										{hasCookie
											? 'Bilibili 账号'
											: '登录后使用收藏夹、关注与稍后再看'}
									</Text>
								</View>
								{chevron()}
							</Touchable>
						</View>

						{!isTwoPane && <ListeningRecordSection compact={compact} />}
					</View>
					{isTwoPane && (
						<View style={{ flex: 1, minWidth: 0 }}>
							<ListeningRecordSection compact={compact} />
						</View>
					)}
				</View>
			</ScrollView>
		</View>
	)
}

const styles = StyleSheet.create({
	container: { flex: 1 },
	header: {
		paddingHorizontal: 16,
		paddingBottom: 12,
		flexDirection: 'row',
		alignItems: 'center',
		justifyContent: 'space-between',
	},
	headerActions: { flexDirection: 'row', alignItems: 'center', marginLeft: 'auto' },
	content: { paddingHorizontal: 16 },
	bold: { fontWeight: 'bold' },
	accounts: { paddingBottom: 8 },
	accountBar: {
		minHeight: 48,
		paddingHorizontal: 12,
		paddingVertical: 8,
		borderRadius: 12,
		flexDirection: 'row',
		alignItems: 'center',
		gap: 8,
	},
	accountStatus: { flex: 1, textAlign: 'right' },
	compactProfile: { minHeight: 72, paddingVertical: 8, gap: 12 },
	profile: {
		paddingVertical: 16,
		flexDirection: 'row',
		alignItems: 'center',
		gap: 16,
		minHeight: 104,
	},
	profileText: { flex: 1, gap: 6 },
	avatarWrapper: {
		width: 64,
		height: 64,
		alignItems: 'center',
		justifyContent: 'center',
	},
	avatar: { width: 64, height: 64, borderRadius: 32 },
	avatarFrame: { position: 'absolute', width: 86, height: 86 },
})

export default function MyPage() {
	return (
		<NativeTabPage name='(tabs)/my'>
			<MyPageContent />
		</NativeTabPage>
	)
}
