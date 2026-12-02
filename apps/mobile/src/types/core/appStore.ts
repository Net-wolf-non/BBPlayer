import type { Result } from 'neverthrow'

export type TabBarItemId = 'search' | 'library' | 'my'

export interface TabBarItemSetting {
	id: TabBarItemId
	visible: boolean
}

export type TabBarStyle = 'glass' | 'floating' | 'native'

interface Settings {
	defaultPlayerMode: 'music' | 'podcast'
	podcastSubtitleLanguage?: string
	sendPlayHistory: boolean
	enableDebugLog: boolean
	enableOldSchoolStyleLyric: boolean
	playerBackgroundStyle: 'gradient' | 'fluid'
	pureWhiteBackground: boolean
	nowPlayingBarStyle: 'float' | 'bottom'
	/** 底部导航样式：液态玻璃 / 悬浮纯色 / 系统原生 */
	tabBarStyle: TabBarStyle
	/** 玻璃模糊强度 0–100 */
	tabBarBlurIntensity: number
	/** 玻璃底色不透明度 0.2–0.9 */
	tabBarTintOpacity: number
	/** 圆角 20–32 */
	tabBarCornerRadius: number
	/** 左右悬浮间距 8–24 */
	tabBarMargin: number
	/** 是否显示文字标签 */
	tabBarShowLabels: boolean
	/** 底栏项目顺序与显隐（顺序即显示顺序） */
	tabBarItems: TabBarItemSetting[]
	lyricSource: 'auto' | 'netease' | 'qqmusic' | 'kugou'
	enableVerbatimLyrics: boolean
	enableAppleStyleLyrics: boolean // 实验性，仅 Android
	enableDataCollection: boolean
	downloadMaxParallelTasks: number
	enableMinimalistMode: boolean
	allowSimultaneousPlayback: boolean
	expandMultiPageOnSync: boolean | null // null = 用户尚未选择过（首次同步时询问）
	hideStarPrompt: boolean // 用户是否点击过「不再显示」Star 提示
}

interface BilibiliUserSummary {
	mid?: number
	name?: string
	face?: string
	cachedAt?: number
}

interface BBPlayerAccount {
	id: string
	username: string
	name: string
	face?: string | null
}

interface AppState {
	bilibiliCookie: Record<string, string> | null
	bilibiliUserInfo: BilibiliUserSummary | null
	bbplayerToken: string | null
	bbplayerAccount: BBPlayerAccount | null
	settings: Settings

	// Cookies
	hasBilibiliCookie: () => boolean
	setBilibiliCookie: (cookieString: string) => Result<void, Error>
	updateBilibiliCookie: (updates: Record<string, string>) => Result<void, Error>
	clearBilibiliCookie: () => void
	setBilibiliUserInfo: (info: BilibiliUserSummary | null) => void

	// Auth
	setBbplayerToken: (token: string) => void
	setBBPlayerAccount: (account: BBPlayerAccount | null) => void
	clearBbplayerToken: () => void
	clearBBPlayerAccount: () => void

	// Settings
	setSettings: (updates: Partial<Settings>) => void

	setEnableDebugLog: (value: boolean) => void
	setEnableDataCollection: (value: boolean) => void
}

export type { AppState, BBPlayerAccount, BilibiliUserSummary, Settings }