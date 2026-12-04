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

import type { IncomingMessage, Server } from 'node:http'
import type { Socket } from 'node:net'
import type { Router } from 'express'
import type { RequestHandler } from 'http-proxy-middleware'
import { createProxyMiddleware, fixRequestBody } from 'http-proxy-middleware'
import { config } from '#~/config.js'

const downloadsUpgradePrefix = /^(?:\/signed\/[^/]+\/[^/]+\/[^/]+)?\/downloads(?=\/|$|\?)/

let proxy: RequestHandler | null = null

function getProxy(): RequestHandler {
  if (!proxy) {
    if (!config.downloadsApi) {
      throw new Error('DOWNLOADS_API is not configured')
    }

    proxy = createProxyMiddleware({
      target: config.downloadsApi,
      changeOrigin: true,
      xfwd: true,
      on: {
        proxyReq: fixRequestBody,
        proxyRes: (proxyRes) => {
          delete proxyRes.headers['access-control-allow-origin']
          delete proxyRes.headers['access-control-allow-credentials']
          delete proxyRes.headers['access-control-allow-methods']
          delete proxyRes.headers['access-control-allow-headers']
        },
        error: (err, _req, res) => {
          console.error('Downloads proxy error:', err)
          if ('headersSent' in res) {
            if (!res.headersSent) {
              res.writeHead(502, { 'Content-Type': 'application/json' })
            }
            if (!res.writableEnded) {
              res.end(JSON.stringify({ status: 502, message: 'Bad Gateway' }))
            }
          }
          else {
            res.destroy()
          }
        },
      },
    })
  }

  return proxy
}

export function attachDownloadsUpgrade(server: Server) {
  if (!config.downloadsApi) {
    return
  }

  const downloadsProxy = getProxy()

  server.on('upgrade', (req: IncomingMessage, socket, head) => {
    if (!req.url || !downloadsUpgradePrefix.test(req.url)) {
      return
    }

    const rewritten = req.url.replace(downloadsUpgradePrefix, '')
    req.url = rewritten.startsWith('/') ? rewritten : `/${rewritten}`
    downloadsProxy.upgrade(req, socket as Socket, head)
  })
}

export default (router: Router) => {
  if (!config.downloadsApi) {
    return
  }

  router.use(getProxy())
}
