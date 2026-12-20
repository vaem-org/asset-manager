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
import { dirname } from 'node:path'
import { fileURLToPath, URL } from 'node:url'
import type { UploadQueue } from '#~/lib/UploadQueue.js'
import { createStorage } from '#~/lib/Storage/factory.js'
import { createCDN } from '#~/lib/CDN/factory.js'

const root = dirname(dirname(fileURLToPath(import.meta.url)))

if (!process.env.SECRET) {
  throw new Error('Environment variable SECRET not found.')
}

const port = parseInt(process.env.PORT ?? '5000')

let auth = null
const authUrl = process.env.AUTH_URL ? new URL(process.env.AUTH_URL) : undefined
if (authUrl?.protocol === 'google:') {
  auth = {
    provider: 'google',
    clientId: authUrl.username,
    clientSecret: authUrl.password,
    hd: authUrl.hostname,
  }
}

const storageUrl = process.env.STORAGE_URL ?? `file://${root}/var/output`
const cdnUrl = process.env.CDN_URL
export const config = {
  port,
  root,
  auth,

  base: process.env.BASE ?? `http://localhost:${port}`,
  mongoUrl: process.env.MONGO_URL ?? 'mongodb://localhost:33206/app',
  storageUrl,
  cdnUrl,
  secret: process.env.SECRET,
  skipAuth: process.env.SKIP_AUTH === '1',
  apiTokens: (process.env.API_TOKENS ?? '')
    .split(',')
    .filter(Boolean),

  webhooks: {
    finished: process.env.WEBHOOK_FINISHED,
    saved: process.env.WEBHOOK_SAVED,
    secret: process.env.WEBHOOK_SECRET,
  },

  bunny: {
    apiKey: process.env.BUNNY_APIKEY,
    hostname: process.env.BUNNY_HOSTNAME,
  },

  subtitleEditApiUrl: process.env.SUBTITLEEDIT_API_URL ?? 'http://vaem@localhost:26525',

  storage: createStorage(new URL(storageUrl)),

  cdn: cdnUrl ? createCDN(new URL(cdnUrl)) : null,

  uploadQueue: null as UploadQueue | null,
  downloadsApi: process.env.DOWNLOADS_API,
  paths: {
    source: process.env.SOURCE_PATH ?? `${root}/var/files`,
    archive: process.env.ARCHIVE_PATH ?? `${root}/var/archive`,
  },
}
