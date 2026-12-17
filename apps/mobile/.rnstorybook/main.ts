import type { StorybookConfig } from '@storybook/react-native'

const main: StorybookConfig = {
  // Titles come from the file paths: a page's stories sit beside it, as `index.stories.tsx`.
  stories: [{ directory: '../src/app-screens', files: '**/*.stories.?(ts|tsx)' }],
}

export default main
