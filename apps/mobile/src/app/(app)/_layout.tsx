import { NativeTabs } from 'expo-router/native-tabs'
import { useTranslation } from 'react-i18next'
import { useCSSVariable } from 'uniwind'

export default function AppLayout() {
  const { t } = useTranslation()
  const accentColor = useCSSVariable('--accent')
  const backgroundColor = useCSSVariable('--background')
  const mutedColor = useCSSVariable('--muted')

  // const [isToggled, setIsToggled] = useState(false)

  return (
    <NativeTabs
      iconColor={{
        default: String(mutedColor),
        selected: String(accentColor),
      }}
      tintColor={String(accentColor)}
      backgroundColor={String(backgroundColor)}
    >
      <NativeTabs.Trigger name='index'>
        <NativeTabs.Trigger.Label>{t('Home')}</NativeTabs.Trigger.Label>
        <NativeTabs.Trigger.Icon sf='house.fill' />
      </NativeTabs.Trigger>
      <NativeTabs.Trigger name='effects'>
        <NativeTabs.Trigger.Icon sf='sparkles' />
        <NativeTabs.Trigger.Label>{t('Effects')}</NativeTabs.Trigger.Label>
      </NativeTabs.Trigger>
      <NativeTabs.Trigger name='profile'>
        <NativeTabs.Trigger.Icon sf='person.fill' />
        <NativeTabs.Trigger.Label>{t('Profile')}</NativeTabs.Trigger.Label>
      </NativeTabs.Trigger>

      {/* TODO: not stable */}
      {/* <NativeTabs.BottomAccessory>
          <AccessoryContent onPress={() => setIsToggled(!isToggled)} isToggled={isToggled} />
        </NativeTabs.BottomAccessory> */}
    </NativeTabs>
  )
}

// function AccessoryContent({
//   isToggled,
//   onPress,
// }: Omit<PressableProps, 'children'> & { isToggled: boolean }) {
//   const placement = NativeTabs.BottomAccessory.usePlacement()

//   return (
//     <Pressable onPress={onPress} className='size-full'>
//       {placement === 'inline' ? (
//         <UiLucideIcon
//           as={isToggled ? EyeClosedIcon : StarIcon}
//           className='text-foreground m-auto'
//         />
//       ) : (
//         <UiText className='m-auto'>Make apps happen!</UiText>
//       )}
//     </Pressable>
//   )
// }
