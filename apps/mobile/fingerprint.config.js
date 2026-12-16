/**
 * The fingerprint is the runtime version an OTA update must match, so only
 * native inputs may change it.
 *
 * These are the defaults of the `balanced` preset plus `ExpoConfigExtraSection`:
 * `extra` carries JS-only config (API URLs, the release tag) that an update
 * ships on its own. Without the skip every release would need a new build.
 *
 * Setting `sourceSkips` replaces the preset's list, so keep the defaults here.
 *
 * @type {import('expo/fingerprint').Config}
 */
module.exports = {
  sourceSkips: [
    'PackageJsonAndroidAndIosScriptsIfNotContainRun',
    'ExpoConfigVersions',
    'ExpoConfigRuntimeVersionIfString',
    'EasJson',
    'Easignore',
    'AutolinkingConfigPaths',
    'ExpoConfigExtraSection',
  ],
}
