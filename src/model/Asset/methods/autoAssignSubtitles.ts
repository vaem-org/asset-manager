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

import type { AssetSchema } from '#~/model/Asset/index.js'
import { guessSubtitleFiles } from '#~/lib/automation.js'

export default (schema: AssetSchema) => {
  schema.methods.autoAssignSubtitles = async function () {
    const subtitles = await guessSubtitleFiles(this.file)
    for (const subtitle of subtitles) {
      if (subtitle.language) {
        await this.setSubtitle(subtitle.language, subtitle.file.path)
      }
    }
  }
}
