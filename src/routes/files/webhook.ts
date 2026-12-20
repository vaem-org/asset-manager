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

import { createHmac, timingSafeEqual } from 'node:crypto'
import { stat } from 'node:fs/promises'
import { isAbsolute, relative, resolve, sep } from 'node:path'
import type { Router } from 'express'
import { config } from '#~/config.js'
import { api } from '#~/lib/express-helpers.js'
import { HttpError } from '#~/lib/HttpError.js'
import { File } from '#~/model/File/index.js'

interface FileserverWebhookPayload {
  event: 'connect' | 'disconnect' | 'upload'
  protocol: 'ftp' | 'sftp'
  username: string
  ip: string
  path: string | null
  size: number | null
  timestamp: string
}

const VALID_EVENTS = new Set(['connect', 'disconnect', 'upload'])

function verifySignature(rawBody: Buffer | undefined, signature: string | undefined, secret: string): boolean {
  if (!rawBody || !signature || !signature.startsWith('sha256=')) {
    return false
  }

  const expected = `sha256=${createHmac('sha256', secret).update(rawBody).digest('hex')}`
  const signatureBuf = Buffer.from(signature, 'utf8')
  const expectedBuf = Buffer.from(expected, 'utf8')

  return signatureBuf.length === expectedBuf.length && timingSafeEqual(signatureBuf, expectedBuf)
}

export default (router: Router) => {
  router.post('', api(async (req) => {
    if (config.webhooks.secret) {
      const signature = req.header('x-webhook-signature')
      if (!verifySignature(req.rawBody, signature, config.webhooks.secret)) {
        throw new HttpError(401, 'Invalid webhook signature')
      }
    }

    const payload = req.body as Partial<FileserverWebhookPayload> | undefined
    if (!payload || typeof payload.event !== 'string' || !VALID_EVENTS.has(payload.event)) {
      throw new HttpError(400, 'Invalid webhook payload')
    }

    if (payload.event !== 'upload') {
      return { ok: true }
    }

    if (typeof payload.path !== 'string' || !payload.path) {
      throw new HttpError(400, 'Missing file path')
    }

    const resolved = resolve(config.paths.source, payload.path.replace(/^\/+/, ''))
    const name = relative(config.paths.source, resolved).split(sep).join('/')
    if (!name || name.startsWith('..') || isAbsolute(name)) {
      throw new HttpError(400, 'Invalid file path')
    }

    let size = typeof payload.size === 'number' && Number.isFinite(payload.size) && payload.size >= 0
      ? payload.size
      : 0

    try {
      size = (await stat(resolved)).size
    }
    catch (_e) {
      // Fall back to payload size if file is not yet accessible on local disk
    }

    const file = await File.findOne({ name }) ?? new File({ name })
    file.size = size
    file.uploadComplete = true
    await file.save()

    return file.toJSON()
  }))
}
