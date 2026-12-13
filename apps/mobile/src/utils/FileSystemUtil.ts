import { Directory, File, Paths } from 'expo-file-system'

const APP_FILES = {
  RuntimeLog: {
    dir: new Directory(Paths.document, 'logs/'),
    name: 'runtime.log',
  },
} as const

type AppFileName = keyof typeof APP_FILES

export class FileSystemUtil {
  static appFiles = APP_FILES

  private static get(key: AppFileName): File {
    const { dir, name } = APP_FILES[key]
    return new File(dir, name)
  }

  private static ensureDir(key: AppFileName) {
    APP_FILES[key].dir.create({ idempotent: true })
  }

  static async writeFile(key: AppFileName, content: string) {
    this.ensureDir(key)
    await this.get(key).write(content)
  }

  static async getFileContent(key: AppFileName): Promise<string | null> {
    const file = this.get(key)
    if (!file.exists) return null
    return file.text()
  }

  static async deleteFile(key: AppFileName) {
    this.get(key).delete()
  }
}
