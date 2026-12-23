/*
 * VAEM - Asset manager
 * Copyright (C) 2026  Wouter van de Molengraft
 *
 * This program is free software: you can redistribute it and/or modify
 * it under the terms of the GNU General Public License as published by
 * the Free Software Foundation, either version 3 of the License, or
 * (at your option) any later version.
 *
 * This program is distributed in the hope that it will be useful,
 * but WITHOUT ANY WARRANTY; without even the implied warranty of
 * MERCHANTABILITY or FITNESS FOR A PARTICULAR PURPOSE.  See the
 * GNU General Public License for more details.
 *
 * You should have received a copy of the GNU General Public License
 * along with this program.  If not, see <https://www.gnu.org/licenses/>.
 */

import { mkdir, open, rename } from 'node:fs/promises'
import { dirname } from 'node:path'

import type { FileSchema } from '#~/model/File/index.js'

export default (schema: FileSchema) => {
  schema.methods.archive = async function () {
    const archivePath = this.archivePath
    const archiveDir = dirname(archivePath)
    await mkdir(archiveDir, { recursive: true })
    await rename(this.path, archivePath)
    const now = new Date()
    const fileHandle = await open(archivePath, 'a')
    try {
      await fileHandle.utimes(now, now)
    }
    finally {
      await fileHandle.close()
    }
    await this.deleteOne({
      middleware: false,
    })
  }
}
