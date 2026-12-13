import { type ConfigPlugin, withProjectBuildGradle } from 'expo/config-plugins'

// Modify the root project build.gradle to add flatDir repositories for local modules.
const withCustomRootBuildGradle: ConfigPlugin = config => {
  return withProjectBuildGradle(config, config => {
    const buildGradle = config.modResults.contents
    // Add flatDir for multiple local modules
    const flatDirSnippet = `
    allprojects {
        repositories {
            flatDir {
                dirs project(':rapidsnark-wrp').projectDir.absolutePath + '/libs'
                dirs project(':noir').projectDir.absolutePath + '/libs'
                dirs project(':witnesscalculator').projectDir.absolutePath + '/libs'
            }
        }
    }
    `

    if (!buildGradle.includes(flatDirSnippet)) {
      config.modResults.contents = buildGradle + flatDirSnippet
    }
    return config
  })
}

const withLocalAar: ConfigPlugin = config => withCustomRootBuildGradle(config)

export default withLocalAar
