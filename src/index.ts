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

import cors from 'cors'
import express, { json, Router } from 'express'
import { config } from '#~/config.js'
import { initialise } from '#~/lib/encoders.socket.io.js'
import type { CustomRequest } from '#~/lib/express-helpers.js'
import { initialisation } from '#~/lib/initialisation.js'
import { security } from '#~/lib/security.js'
import { File } from '#~/model/File/index.js'

import { attachDownloadsUpgrade } from './routes/downloads.js'
import index from './routes/index.js'

const app = express()

await initialisation({
  createUploadQueue: true,
})

await File.synchronise()

app.use(cors({
  origin: true,
  credentials: true,
}))

app.set('trust proxy', true)

app.get('/_alive', (req, res) => res.end('alive'))

app.use(json({
  verify: (req, _res, buf) => {
    (req as CustomRequest).rawBody = buf
  },
}))

const main = Router({
  mergeParams: true,
})

index(main)

app.use('/signed/:timestamp/:n/:signature', security(), main)
app.use('/', security(), main)

const server = initialise(app)
// Attach after initialise(app) so socket.io sees the original /downloads prefix and ignores it
attachDownloadsUpgrade(server)
server.listen(config.port, () => {
  console.log(`Server listening on http://localhost:${config.port}`)
})
