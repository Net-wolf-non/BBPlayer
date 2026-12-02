import { Host, Switch as NativeSwitch } from '@expo/ui'
import { memo } from 'react'
import { Switch as PaperSwitch, useTheme } from 'react-native-paper'

import useAppStore from '@/hooks/stores/useAppStore'

type UniversalSwitchProps = {
	value: boolean
	onValueChange: (value: boolean) => void
	disabled?: boolean
	testID?: string
}

const UniversalSwitch = memo(function UniversalSwitch({
	disabled,
	onValueChange,
	testID,
	value,
}: UniversalSwitchProps) {
	const pureWhiteBackground = useAppStore(
		(state) => state.settings.pureWhiteBackground,
	)
	const { colors } = useTheme()

	// 白底黑字模式下原生 Switch 的强调色来自 Android 主题（通常是蓝/紫），
	// 不受 Paper 色板控制，会破坏纯灰阶观感，所以换成可配色的 Paper Switch。
	if (pureWhiteBackground) {
		return (
			<PaperSwitch
				disabled={disabled}
				onValueChange={onValueChange}
				testID={testID}
				value={value}
				color={colors.primary}
			/>
		)
	}

	return (
		<Host
			matchContents
			colorScheme={undefined}
		>
			<NativeSwitch
				disabled={disabled}
				onValueChange={onValueChange}
				testID={testID}
				value={value}
			/>
		</Host>
	)
})

export default UniversalSwitch
