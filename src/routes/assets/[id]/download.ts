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

import type { Router } from 'express'
import { getDocument, wrapper } from '#~/lib/express-helpers.js'
import { spawn } from 'node:child_process'
import { Asset } from '#~/model/Asset/index.js'
import { ffmpegPath } from '#~/lib/ffmpeg.js'

export default (router: Router) => {
  router.get('/download', wrapper(async (req, res) => {
    const { params: { id } } = req
    const asset = await getDocument(Asset, id)

    const child = spawn(ffmpegPath, [
      '-v', 'error',
      '-i', asset.getUrl(asset.highestVariant),
      '-c', 'copy',
      '-f', 'mp4',
      '-bsf:a', 'aac_adtstoasc',
      '-movflags', 'frag_keyframe+delay_moov+default_base_moof',
      '-',
    ], {
      stdio: ['ignore', 'pipe', 'inherit'],
    })

    const filename = `${asset.title}.mp4`
    const asciiFilename = filename.replace(/[^\x20-\x7E]/g, '_').replace(/["\\]/g, '_')
    res.setHeader('content-type', 'video/mp4')
    res.setHeader(
      'content-disposition',
      `attachment; filename="${asciiFilename}"; filename*=UTF-8''${encodeURIComponent(filename)}`,
    )

    child.stdout.pipe(res)

    child.on('error', (err) => {
      console.error(err)
      if (!res.headersSent) {
        res.status(500).end()
      }
      else {
        res.end()
      }
    })

    res.on('close', () => {
      if (!res.writableEnded) {
        child.kill()
      }
    })
  }))
}
